using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

// Offline native time trial. The route is parameterised by distance so a
// position at Suzuka's bridge cannot snap to the road on the other level.
public sealed class CircuitTrial : MonoBehaviour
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
    MeshFilter strip;
    int index;
    bool finished, onboard;
    float s, speed, lateral, yaw, steering, elapsed, best;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    static void Boot()
    {
        if (!FindFirstObjectByType<CircuitTrial>())
            new GameObject("TRIPLE A").AddComponent<CircuitTrial>();
    }

    void Start()
    {
        eye = Camera.main;
        if (!eye) eye = new GameObject("Track camera").AddComponent<Camera>();
        eye.nearClipPlane = .035f;
        eye.farClipPlane = 1600;
        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.ExponentialSquared;
        RenderSettings.fogColor = new Color(.7f, .8f, .89f);
        RenderSettings.fogDensity = .0028f;
        RenderSettings.ambientMode = AmbientMode.Trilight;
        RenderSettings.ambientSkyColor = new Color(.76f,.85f,1);
        RenderSettings.ambientEquatorColor = new Color(.58f,.63f,.7f);
        RenderSettings.ambientGroundColor = new Color(.31f,.32f,.31f);
        if (!FindFirstObjectByType<Light>())
        {
            var sun = new GameObject("Sun").AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.transform.rotation = Quaternion.Euler(37,-45,0);
            sun.shadows = LightShadows.Soft;
            sun.intensity = 1.25f;
            RenderSettings.sun = sun;
        }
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
        strip = new GameObject("Ribbon").AddComponent<MeshFilter>();
        strip.gameObject.AddComponent<MeshRenderer>().sharedMaterial = new Material(shader);
        Load(0);
    }

    void Load(int n)
    {
        index = n;
        route = JsonUtility.FromJson<Route>(Resources.Load<TextAsset>(tracks[n]).text);
        if (strip.sharedMesh) Destroy(strip.sharedMesh);
        strip.sharedMesh = Road();
        best = PlayerPrefs.GetFloat("trial."+tracks[n], 0);
        ResetRun();
    }

    Mesh Road()
    {
        var v = new List<Vector3>();
        var colors = new List<Color>();
        var triangles = new List<int>();
        void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color color)
        {
            int k = v.Count;
            v.Add(a); v.Add(b); v.Add(c); v.Add(d);
            for(int j=0;j<4;j++) colors.Add(color);
            triangles.Add(k); triangles.Add(k+1); triangles.Add(k+2);
            triangles.Add(k); triangles.Add(k+2); triangles.Add(k+3);
        }
        float w = route.roadHalf;
        int m = route.path.Length;
        for (int i=0; i<m; i++)
        {
            float a = i*route.length/m, b = (i+1)*route.length/m;
            Vector3 x = route.At(a), y = route.At(b);
            Vector3 r = route.Right(a), t = route.Right(b);
            void Band(float l, float h, Color color, float height=0)
            {
                var lift = height*Vector3.up;
                Quad(x+l*r+lift, y+l*t+lift, y+h*t+lift, x+h*r+lift, color);
            }
            Band(-w,w,new Color(.25f,.265f,.28f));
            Color kerb = (i%2==0) ? Color.white : new Color(.8f,.06f,.03f);
            Band(-w,-w+.16f,Color.white,.015f);
            Band(w-.16f,w,Color.white,.015f);
            Band(-w-.64f,-w,kerb,.04f);
            Band(w,w+.64f,kerb,.04f);
            Band(-w-5,-w-.64f,new Color(.24f,.43f,.12f));
            Band(w+.64f,w+5,new Color(.27f,.44f,.14f));
            for (int k=-1;k<=1;k+=2)
            {
                Vector3 p=x+r*(w+5)*k, q=y+t*(w+5)*k;
                if(k<0) (p,q)=(q,p);
                Quad(p,q,q+Vector3.up,p+Vector3.up,new Color(.64f,.68f,.7f));
            }
        }
        var mesh = new Mesh { indexFormat=IndexFormat.UInt32 };
        mesh.SetVertices(v); mesh.SetColors(colors); mesh.SetTriangles(triangles,0);
        mesh.RecalculateNormals(); mesh.RecalculateBounds();
        return mesh;
    }

    void ResetRun()
    {
        s = speed = elapsed = steering = lateral = yaw = 0;
        finished = false;
        Pose(0);
    }

    void Update()
    {
        for(int i=0;i<tracks.Length;i++)
            if(Input.GetKeyDown((KeyCode)((int)KeyCode.Alpha1+i))) Load(i);
        if(Input.GetKeyDown(KeyCode.R)) ResetRun();
        if(Input.GetKeyDown(KeyCode.C)) onboard = !onboard;
    }

    void FixedUpdate()
    {
        if(finished) return;
        float dt = Time.fixedDeltaTime;
        bool gas = Input.GetKey(KeyCode.UpArrow)||Input.GetKey(KeyCode.W);
        bool brake = Input.GetKey(KeyCode.DownArrow)||Input.GetKey(KeyCode.S);
        float steer = ((Input.GetKey(KeyCode.RightArrow)||Input.GetKey(KeyCode.D))?1:0)
                    - ((Input.GetKey(KeyCode.LeftArrow)||Input.GetKey(KeyCode.A))?1:0);
        steering = Mathf.MoveTowards(steering,steer,dt*4.5f);
        if(!gas && elapsed==0) return;
        elapsed += dt;
        speed = Mathf.Clamp(speed + dt*((brake?-29:gas?14:-1.4f)-.00155f*speed*speed),0,97);
        float step = dt*speed;
        float turn = Vector3.SignedAngle(route.Along(s),route.Along(s+step),Vector3.up);
        yaw = Mathf.Clamp(yaw*Mathf.Exp(-dt*1.7f)+step*steering*32/(speed+13)-turn*.68f,-38,38);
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
        Quaternion look = vehicle.rotation*Quaternion.Euler(onboard?6:9,steering*1.7f,steering*-.8f);
        float mix=dt==0||onboard?1:1-Mathf.Exp(-16*dt);
        eye.transform.SetPositionAndRotation(pos, Quaternion.Slerp(eye.transform.rotation,look,mix));
        eye.fieldOfView = (onboard?59:51)+speed*.06f;
    }

    void LateUpdate() { if(route!=null) Pose(Time.deltaTime); }
    void OnGUI()
    {
        if(route==null)return;
        GUI.Box(new Rect(14,14,345,55),$"TRIPLE A    {tracks[index].ToUpperInvariant()}     {speed*3.6f:0} km/h\nLAP   {elapsed:0.000} s       BEST   {best:0.000} s");
        GUI.Box(new Rect(14,Screen.height-41,405,28),"1-5  Track     WASD  Drive     C  Camera     R  Restart");
        if(finished)GUI.Box(new Rect(Screen.width/2-115,Screen.height/2-24,230,48),$"FINISH   {elapsed:0.000} s\nR   New lap");
    }
}
