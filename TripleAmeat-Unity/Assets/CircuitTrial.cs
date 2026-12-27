using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

// Offline native time trial. The route is parameterised by distance so a
// position at Suzuka's bridge cannot snap to the road on the other level.
public sealed partial class CircuitTrial : MonoBehaviour
{
    [Serializable] sealed class Route
    {
        public Vector3[] path;
        public float length, roadHalf;
        public Vector3 At(float metres)
        {
            float u = Mathf.Repeat(metres, length) * path.Length / length;
            int i = Mathf.FloorToInt(u);
            return Vector3.Lerp(path[i % path.Length], path[(i+1) % path.Length], u-i);
        }
        public Vector3 Along(float s) => (At(s+2)-At(s-2)).normalized;
        public Vector3 Right(float s) => Vector3.Cross(Vector3.up, Along(s)).normalized;
    }

    readonly string[] tracks = { "spa", "monaco", "yas", "suzuka", "silverstone" };
    readonly List<Transform> wheels = new List<Transform>();
    Route route;
    Camera eye;
    Transform vehicle;
    CircuitWorld world;
    float lookIntoTurn;
    Material sky;
    Light sun;
    int index;
    bool finished, onboard;
    float s, speed, lateral, yaw, steering, elapsed, best;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot()
    {
        if (!FindAnyObjectByType<CircuitTrial>())
            new GameObject("TRIPLE A").AddComponent<CircuitTrial>();
    }

    void Start()
    {
        eye = Camera.main;
        if (!eye) eye = new GameObject("Track camera").AddComponent<Camera>();
        eye.nearClipPlane = .035f;
        eye.farClipPlane = 1600;
        eye.allowHDR=false;
        eye.allowMSAA=true;
        QualitySettings.antiAliasing=Application.isMobilePlatform?2:4;
        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.ExponentialSquared;
        RenderSettings.fogColor = new Color(.7f, .8f, .89f);
        RenderSettings.fogDensity = .0028f;
        RenderSettings.ambientMode = AmbientMode.Trilight;
        RenderSettings.ambientSkyColor = new Color(.76f,.85f,1);
        RenderSettings.ambientEquatorColor = new Color(.58f,.63f,.7f);
        RenderSettings.ambientGroundColor = new Color(.31f,.32f,.31f);
        sun=FindAnyObjectByType<Light>();
        if(!sun)sun=new GameObject("Sun").AddComponent<Light>();
        sun.type=LightType.Directional;
        sun.shadows=LightShadows.Soft;
        sun.shadowBias=.025f;
        sun.shadowNormalBias=.19f;
        RenderSettings.sun=sun;
        QualitySettings.shadowDistance=95;
        sky=new Material(Resources.Load<Shader>("CircuitSky"));
        RenderSettings.skybox=sky;
        eye.clearFlags=CameraClearFlags.Skybox;
        InitControls();
        Lighting();
        var shader = Resources.Load<Shader>("CircuitPaint");
        vehicle = new GameObject("Car").transform;
        Transform model = Instantiate(Resources.Load<GameObject>("Formula"), vehicle).transform;
        float nose = 0, rear = 0;
        foreach (var mesh in model.GetComponentsInChildren<MeshRenderer>())
        {
            var material = new Material(shader);
            mesh.sharedMaterial = material;
            if (mesh.name == "FrontWing") nose = mesh.bounds.center.z;
            if (mesh.name == "RearWing") rear = mesh.bounds.center.z;
            if (mesh.name.StartsWith("Hub")) wheels.Add(mesh.transform);
            if (mesh.name == "Paint")
            {
                material.SetColor("_Tint", new Color(.91f,.16f,.045f));
                material.SetFloat("_Metal", .36f);
                material.SetFloat("_Shine", .82f);
            }
            if (mesh.name == "RainLight") material.SetColor("_Tint", Color.red);
        }
        if (nose < rear) model.localRotation = Quaternion.Euler(0,180,0);
        var contact=new GameObject("Floor shadow");
        contact.transform.SetParent(vehicle,false);
        var shade=new Mesh { name="Undertray" };
        shade.vertices=new[]{new Vector3(-1.28f,.022f,-2.7f),new Vector3(1.28f,.022f,-2.7f),
            new Vector3(1.28f,.022f,2.7f),new Vector3(-1.28f,.022f,2.7f)};
        shade.triangles=new[]{0,2,1,0,3,2};
        contact.AddComponent<MeshFilter>().sharedMesh=shade;
        contact.AddComponent<MeshRenderer>().sharedMaterial=new Material(Resources.Load<Shader>("Contact"));
        Load(Mathf.Clamp(PlayerPrefs.GetInt("trial.course",0),0,tracks.Length-1));
    }

    void Load(int n)
    {
        index=n;
        route=JsonUtility.FromJson<Route>(Resources.Load<TextAsset>(tracks[n]).text);
        if(world){world.gameObject.SetActive(false);Destroy(world.gameObject);}
        world=new GameObject(tracks[n]).AddComponent<CircuitWorld>();
        world.Load(tracks[n],eye);
        PlayerPrefs.SetInt("trial.course",index);
        best=PlayerPrefs.GetFloat("trial."+tracks[n],0);
        ResetRun();
    }

    void ResetRun()
    {
        s = speed = elapsed = steering = lateral = yaw = lookIntoTurn = 0;
        finished = false;
        Pose(0);
    }

    void Update()
    {
        ReadControls();
        if(paused)return;
        if(mood==0){clock=(clock+Time.deltaTime)%240;Lighting();}
        for(int i=0;i<tracks.Length;i++)
            if(Input.GetKeyDown((KeyCode)((int)KeyCode.Alpha1+i))) Load(i);
        if(Input.GetKeyDown(KeyCode.R)) ResetRun();
        if(Input.GetKeyDown(KeyCode.C)) SwitchCamera();
    }

    void FixedUpdate()
    {
        if(finished||paused) return;
        float dt = Time.fixedDeltaTime;
        bool gas = touchGas||Input.GetKey(KeyCode.UpArrow)||Input.GetKey(KeyCode.W);
        bool brake = touchBrake||Input.GetKey(KeyCode.DownArrow)||Input.GetKey(KeyCode.S);
        float steer = ((Input.GetKey(KeyCode.RightArrow)||Input.GetKey(KeyCode.D))?1:0)
                    - ((Input.GetKey(KeyCode.LeftArrow)||Input.GetKey(KeyCode.A))?1:0);
        if(touchSteer!=0)steer=touchSteer;
        steering = Mathf.MoveTowards(steering,steer,dt*4.5f);
        if(!gas && elapsed==0) return;
        elapsed += dt;
        speed = Mathf.Clamp(speed + dt*((brake?-29:gas?14:-1.4f)-.00155f*speed*speed),0,97);
        float step = dt*speed;
        float turn = Vector3.SignedAngle(route.Along(s),route.Along(s+step),Vector3.up);
        float previousYaw=yaw;
        yaw = Mathf.Clamp(yaw*Mathf.Exp(-dt*1.7f)+step*steering*32/(speed+13)-turn*.68f,-38,38);
        float rotation=turn+yaw-previousYaw;
        float target=onboard&&steering*rotation>0 && speed>5 ?
            Mathf.Clamp(rotation/dt*.044f,-1.8f,1.8f)*Mathf.Abs(steering):0;
        lookIntoTurn=Mathf.Lerp(lookIntoTurn,target,1-Mathf.Exp(-9*dt));
        lateral += step*Mathf.Sin(yaw*Mathf.Deg2Rad);
        float limit = route.roadHalf-.9f;
        if(Mathf.Abs(lateral)>limit)
        {
            lateral = Mathf.Clamp(lateral,-limit,limit);
            speed *= .82f;
            yaw *= -.25f;
        }
        s += step*Mathf.Cos(yaw*Mathf.Deg2Rad);
        foreach(var wheel in wheels) wheel.Rotate(Vector3.right,step/.364f*Mathf.Rad2Deg,Space.Self);
        if(s<route.length) return;
        lookIntoTurn=0;
        finished = true;
        speed = 0;
        if(best==0||elapsed<best)
        {
            best=elapsed;
            PlayerPrefs.SetFloat("trial."+tracks[index], best);
            PlayerPrefs.Save();
        }
    }

    void Pose(float dt)
    {
        vehicle.SetPositionAndRotation(route.At(s)+route.Right(s)*lateral,
            Quaternion.LookRotation(route.Along(s))*Quaternion.Euler(0,yaw,0));
        Vector3 pos = vehicle.TransformPoint(onboard ? new Vector3(0,1.2f,-.26f) : new Vector3(0,2.04f,-6.8f));
        Quaternion look = vehicle.rotation*Quaternion.Euler(onboard?4:7,onboard?lookIntoTurn:0,0);
        float mix=dt==0||onboard?1:1-Mathf.Exp(-16*dt);
        eye.transform.SetPositionAndRotation(pos, Quaternion.Slerp(eye.transform.rotation,look,mix));
        eye.fieldOfView = (onboard?59:51)+speed*.06f;
    }

    void LateUpdate() { if(!paused&&route!=null) Pose(Time.deltaTime); }
}
