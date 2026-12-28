using System;
using UnityEngine.InputSystem;
using UnityEngine.Rendering.Universal;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

// Offline native time trial. The route is parameterised by distance so a
// position at Suzuka's bridge cannot snap to the road on the other level.
public sealed class CircuitTrial : MonoBehaviour
{
    [Serializable] sealed class DrsZone { public float start, end; }
    [Serializable] sealed class Route
    {
        public Vector3[] path;
        public float length, roadHalf, split1, split2, timingLine;
        public DrsZone[] drsZones;
        public bool InZone(float metres)
        {
            // The native route starts at the timing line, the web zones
            // use absolute track stations, including the wrap at zero.
            float station = Mathf.Repeat(metres + timingLine, length);
            foreach(var zone in drsZones)
                if(zone.start<zone.end ? station>=zone.start && station<zone.end
                    : station>=zone.start || station<zone.end) return true;
            return false;
        }
        public Vector3 At(float metres)
        {
            float u = Mathf.Repeat(metres, length) * path.Length / length;
            int i = Mathf.FloorToInt(u);
            return Vector3.Lerp(path[i % path.Length], path[(i+1) % path.Length], u-i);
        }
        public Vector3 Along(float s) => (At(s+2)-At(s-2)).normalized;
        public Vector3 Right(float s) => Vector3.Cross(Vector3.up, Along(s)).normalized;
    }

    // One point on the clock. The two sunsets share the sun's position.
    sealed class Moment
    {
        public string name;
        public Vector3 sun;
        public float light;
        public Color sunlight, ember, glow, veil, zenith, far, ambient, ground;
    }
    static Color C(float r, float g, float b) => new Color(r,g,b);
    readonly Moment[] moments =
    {
        new Moment { name="아침", sun=new Vector3(.82f,.42f,.38f), light=1.1f, sunlight=C(1,.90f,.79f), ember=C(.93f,.88f,.80f), glow=C(.76f,.83f,.90f),
            veil=C(.48f,.66f,.88f), zenith=C(.20f,.41f,.74f), far=C(.72f,.81f,.90f), ambient=C(.70f,.79f,.94f), ground=C(.31f,.32f,.31f) },
        new Moment { name="낮", sun=new Vector3(.45f,.82f,-.35f), light=1.25f, sunlight=C(1,.95f,.895f), ember=C(.77f,.85f,.93f), glow=C(.62f,.77f,.93f),
            veil=C(.42f,.63f,.89f), zenith=C(.17f,.38f,.74f), far=C(.74f,.83f,.92f), ambient=C(.76f,.85f,1), ground=C(.31f,.32f,.31f) },
        new Moment { name="노을", sun=new Vector3(-.95f,.075f,.30f), light=.86f, sunlight=C(1,.535f,.24f), ember=C(1,.735f,.33f), glow=C(.985f,.475f,.185f),
            veil=C(.665f,.375f,.42f), zenith=C(.135f,.205f,.43f), far=C(.60f,.43f,.51f), ambient=C(.62f,.52f,.58f), ground=C(.27f,.24f,.23f) },
        new Moment { name="핑크 노을", sun=new Vector3(-.95f,.075f,.30f), light=.86f, sunlight=C(1,.52f,.43f), ember=C(1,.735f,.62f), glow=C(.985f,.51f,.555f),
            veil=C(.715f,.45f,.655f), zenith=C(.27f,.255f,.55f), far=C(.68f,.48f,.63f), ambient=C(.66f,.52f,.68f), ground=C(.27f,.24f,.27f) },
        new Moment { name="밤", sun=new Vector3(.35f,.70f,.40f), light=.24f, sunlight=C(.62f,.72f,1), ember=C(.085f,.11f,.18f), glow=C(.06f,.085f,.155f),
            veil=C(.035f,.052f,.11f), zenith=C(.014f,.022f,.058f), far=C(.075f,.10f,.17f), ambient=C(.25f,.31f,.47f), ground=C(.12f,.13f,.16f) },
    };

    readonly string[] tracks = { "spa", "monaco", "yas", "suzuka", "silverstone" };
    readonly List<Transform> wheels = new List<Transform>();
    Route route;
    Camera eye;
    DriverView cockpit;
    bool inside;
    Transform vehicle;
    MeshFilter strip;
    CircuitGroves groves;
    Light sun;
    Material sky;
    TrialHud hud;
    CircuitWorld world;
    bool wet;
    Func<float, Vector3> sample;
    readonly string[] names = { "스파", "모나코", "야스 마리나", "스즈카", "실버스톤" };
    int index, moment;
    bool finished, onboard, readouts = true;
    float s, speed, lateral, yaw, steering, elapsed, best;
    float lastSpeed, headRoll, bankSpeed, push, dive, viewSpread, roadPhase;
    bool mountChanged, drs, deploying;
    const float Capacity = 3000000f;
    float charge;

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
        RenderSettings.fog = true;
        RenderSettings.fogMode = FogMode.ExponentialSquared;
        RenderSettings.fogDensity = .0028f;
        RenderSettings.ambientMode = AmbientMode.Trilight;
        sun = FindAnyObjectByType<Light>();
        if (!sun) sun = new GameObject("Sun").AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.shadows = LightShadows.Soft;
        RenderSettings.sun = sun;
        sky = new Material(Resources.Load<Shader>("CircuitSky"));
        RenderSettings.skybox = sky;
        eye.clearFlags = CameraClearFlags.Skybox;
        SetMoment(Mathf.Clamp(PlayerPrefs.GetInt("moment",1),0,moments.Length-1));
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
        cockpit = new DriverView(vehicle,model);
        strip = new GameObject("Ribbon").AddComponent<MeshFilter>();
        var ground = new Material(shader);
        ground.SetFloat("_Metal",0);
        strip.gameObject.AddComponent<MeshRenderer>().sharedMaterial = ground;
        groves = new CircuitGroves(ground);
        var view=eye.GetUniversalAdditionalCameraData();
        view.renderPostProcessing=true;
        view.antialiasing=AntialiasingMode.FastApproximateAntialiasing;
        Application.targetFrameRate=60;
        hud = new TrialHud();
        Load(1);
    }

    void OnDestroy() { cockpit?.Dispose(); groves?.Dispose(); world?.Dispose(); }

    void SetMoment(int n)
    {
        moment = n;
        Moment m = moments[n];
        Vector3 toSun = m.sun.normalized;
        sun.transform.rotation = Quaternion.LookRotation(-toSun);
        sun.color = m.sunlight;
        sun.intensity = m.light;
        Shader.SetGlobalVector("_CircuitSun",toSun);
        Shader.SetGlobalColor("_CircuitDay",Color.Lerp(m.ambient,m.sunlight,.5f)*m.light);
        sky.SetColor("_Ember",m.ember);
        sky.SetColor("_Glow",m.glow);
        sky.SetColor("_Veil",m.veil);
        sky.SetColor("_Zenith",m.zenith);
        sky.SetColor("_Far",m.far);
        sky.SetColor("_Sun",m.sunlight);
        sky.SetVector("_SunDir",toSun);
        RenderSettings.fogColor = Color.Lerp(m.far,m.ember,.35f);
        RenderSettings.ambientSkyColor = m.ambient;
        RenderSettings.ambientEquatorColor = Color.Lerp(m.ambient,m.ground,.45f);
        RenderSettings.ambientGroundColor = m.ground;
    }

    void Load(int n)
    {
        index = n;
        route = JsonUtility.FromJson<Route>(Resources.Load<TextAsset>(tracks[n]).text);
        if (strip.sharedMesh) Destroy(strip.sharedMesh);
        world?.Dispose();
        world=null;
        sample=route.At;
        var scenery=Resources.Load<TextAsset>(tracks[n]+"-world");
        strip.gameObject.SetActive(!scenery);
        if(scenery){
            groves.Clear();
            world=new CircuitWorld(tracks[n],scenery,route.roadHalf);
            Resources.UnloadAsset(scenery);
        }else{
            strip.sharedMesh = Road();
            groves.Load(tracks[n]);
        }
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
        float w = route.roadHalf, edge = w+(tracks[index]=="monaco"?3:5);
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
            Band(-edge,-w-.64f,new Color(.24f,.43f,.12f));
            Band(w+.64f,edge,new Color(.27f,.44f,.14f));
            for (int k=-1;k<=1;k+=2)
            {
                Vector3 p=x+r*edge*k, q=y+t*edge*k;
                if(k<0) (p,q)=(q,p);
                Quad(p,q,q+Vector3.up,p+Vector3.up,new Color(.64f,.68f,.7f));
                Quad(p,q,q+Vector3.down*.55f,p+Vector3.down*.55f,new Color(.37f,.39f,.4f));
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
        lastSpeed = headRoll = bankSpeed = push = dive = viewSpread = roadPhase = 0;
        mountChanged = true;
        charge = Capacity;
        drs = deploying = false;
        finished = false;
        Pose(0);
    }

    void Update()
    {
        var kb = Keyboard.current;
        if(kb==null)return;
        for(int i=0;i<tracks.Length;i++)
            if(kb[(Key)((int)Key.Digit1+i)].wasPressedThisFrame) Load(i);
        if(kb.escapeKey.wasPressedThisFrame) Application.Quit();
        if(kb.rKey.wasPressedThisFrame) ResetRun();
        if(kb.cKey.wasPressedThisFrame) {
            inside = onboard&&!inside;
            onboard = !onboard||inside;
            cockpit.Show(inside);
            mountChanged = true;
        }
        if(kb.hKey.wasPressedThisFrame) readouts = !readouts;
        if(kb.vKey.wasPressedThisFrame && world!=null) wet = !wet;
        bool randomTime=kb.yKey.wasPressedThisFrame;
        if(randomTime||kb.tKey.wasPressedThisFrame)
        {
            int next=randomTime?UnityEngine.Random.Range(1,moments.Length):1;
            SetMoment((moment+next)%moments.Length);
            PlayerPrefs.SetInt("moment",moment);
        }
        bool gas = kb.upArrowKey.isPressed||kb.wKey.isPressed;
        bool brake = kb.downArrowKey.isPressed||kb.sKey.isPressed;
        float steer = ((kb.rightArrowKey.isPressed||kb.dKey.isPressed)?1:0)
                    - ((kb.leftArrowKey.isPressed||kb.aKey.isPressed)?1:0);
        float dt = Time.deltaTime;
        int steps = Mathf.Max(1,Mathf.CeilToInt(dt*120));
        for(int j=0;j<steps&&!finished;j++) Drive(dt/steps,gas,brake,steer,kb.eKey.isPressed,kb.leftShiftKey.isPressed);
    }

    void Drive(float dt,bool gas,bool brake,float steer,bool wing,bool boost)
    {
        steering = Mathf.MoveTowards(steering,steer,dt*5.4f);
        if(!gas && elapsed==0) return;
        elapsed += dt;
        float grip = wet && world!=null ? .76f : 1f;
        float curve = Vector3.Angle(route.Along(s+speed*.48f),route.Along(s+speed*.48f+14))*Mathf.Deg2Rad/14;
        float target = Mathf.Sqrt(37*grip/Mathf.Max(.0019f,curve-.0048f*grip));
        drs = wing && !brake && grip==1 && route.InZone(s);
        deploying = boost && charge>0 && gas && !brake && speed<=target;
        float power = deploying ? Mathf.Min(charge/Mathf.Max(.00001f,dt),Mathf.Min(350000,5200*Mathf.Max(7,speed))) : 0;
        charge = Mathf.Max(0,charge-power*dt);
        float cap = (drs ? (deploying ? 388 : 384) : 378)/3.6f;
        float thrust = brake ? -29*grip : gas ? Mathf.Min(12*grip+.081f*speed,2000/Mathf.Max(25,speed))
            +(drs?9.5f*Mathf.Clamp01((speed-20)/22):0)+power/(800*Mathf.Max(7,speed)) : -1.4f;
        if(speed>target)thrust=Mathf.Min(thrust,Mathf.Max(-31,(target-speed)*4));
        speed = Mathf.Clamp(speed + dt*(thrust-(drs?.000875f:.001025f)*speed*speed-.43f),0,cap);
        float step = dt*speed;
        float turn = Vector3.SignedAngle(route.Along(s),route.Along(s+step),Vector3.up);
        yaw = Mathf.Clamp(yaw*Mathf.Exp(-dt*3.4f)+step*steering*43*grip/(speed+13)-turn*.22f,-38,38);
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
        vehicle.SetPositionAndRotation(route.At(s)+route.Right(s)*lateral+Vector3.up*.035f,
            Quaternion.LookRotation(route.Along(s))*Quaternion.Euler(0,yaw,0));
        float acceleration = dt>0 ? (speed-lastSpeed)/dt : 0;
        lastSpeed = speed;
        float motion = Mathf.Clamp01(speed/15);
        float accel = Mathf.Clamp01(acceleration/12)*motion;
        float braking = Mathf.Clamp01(-acceleration/32)*motion;
        push = Mathf.Lerp(push,accel,1-Mathf.Exp(-dt*(accel>push?6:3.8f)));
        dive = Mathf.Lerp(dive,braking,1-Mathf.Exp(-dt*(braking>dive?13:5)));
        float target = Mathf.Pow(Mathf.Clamp01(speed/105),1.32f);
        viewSpread = Mathf.Lerp(viewSpread,target,1-Mathf.Exp(-dt*(target>viewSpread?2.63f:3.125f)));
        roadPhase = Mathf.Repeat(roadPhase+dt*(28+.42f*speed),Mathf.PI*200);
        float vibration = motion*(.67f*Mathf.Sin(roadPhase)+.27f*Mathf.Sin(roadPhase*.67f)
            +.21f*Mathf.Sin(roadPhase*.37f))*(.00065f+.0011f*viewSpread);
        float bend = Vector3.SignedAngle(route.Along(s-2),route.Along(s+2),Vector3.up)*speed/4;
        float turn = Mathf.Clamp((bend+steering*motion*24)/62,-1,1)*motion;
        if(mountChanged) headRoll = bankSpeed = 0;
        headRoll = Mathf.SmoothDamp(headRoll,turn,ref bankSpeed,.145f,100,dt);
        if(inside){
            float vfov=2*Mathf.Atan(Mathf.Clamp(1.24f/eye.aspect,.555f,1.44f))*Mathf.Rad2Deg;
            cockpit.Update(steering*Mathf.Lerp(1,.43f,viewSpread),speed,elapsed,wet,charge/Capacity,drs,deploying);
            eye.transform.SetPositionAndRotation(
                vehicle.TransformPoint(-headRoll*.028f,.927f+vibration-push*.009f,-.156f-.042f*push+.019f*dive),
                vehicle.rotation*Quaternion.Euler(4.47f+.96f*dive+vibration*29,headRoll*7.1f,-headRoll*10));
            eye.fieldOfView=vfov+4.18f*viewSpread+3.2f*push-1.55f*dive;
            mountChanged=false;
            return;
        }
        Vector3 pos = vehicle.TransformPoint(onboard ?
            new Vector3(-headRoll*.014f,1.205f+vibration,-.29f-.036f*push+.016f*dive) :
            new Vector3(0,2.055f+vibration,-6.8f-.56f*viewSpread-.27f*push));
        Quaternion look = vehicle.rotation*Quaternion.Euler(
            (onboard?6:9)+dive*.74f-push*.25f+vibration*29,
            headRoll*(onboard?2.1f:.9f),-headRoll*(onboard?2.25f:.72f));
        float mix = dt==0||mountChanged||onboard ? 1 : 1-Mathf.Exp(-16*dt);
        eye.transform.SetPositionAndRotation(pos, Quaternion.Slerp(eye.transform.rotation,look,mix));
        eye.fieldOfView = (onboard?57.2f:51)+viewSpread*(onboard?4:6)+push*1.2f-dive*1.25f;
        mountChanged = false;
    }

    void LateUpdate()
    {
        if(route==null)return;
        Pose(Time.deltaTime);
        world?.Reflect(eye,route.At(s),route.Along(s),wet,vehicle);
        int sector = s<route.split1 ? 1 : s<route.split2 ? 2 : 3;
        string info = finished ? "완주    R 다시 시작" :
            elapsed==0 ? "1–5 코스   WASD 운전   E DRS   Shift ERS   C 시점   V 노면   T 시간   H 정보   R 재시작   Esc 종료" :
            names[index]+"    /    "+moments[moment].name+"     "+(world!=null?(wet?"젖은 노면":"마른 노면")+"   V 전환":"")
            +(drs?"     DRS ON":!wet&&route.InZone(s)?"     E DRS":"")+"     ERS "+Mathf.CeilToInt(charge*100/Capacity)+"%";
        hud.Draw(readouts,names[index],sector,Clock(elapsed),best>0?"최고   "+Clock(best):"첫 기록 도전",
            Mathf.RoundToInt(speed*3.6f),info,s,sample,route.Right(s),route.Along(s));
    }
    static string Clock(float t) => $"{(int)t/60}:{t%60:00.000}";
}
