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

    // One point on the clock. The two sunsets share the sun's position.
    sealed class Moment
    {
        public string name;
        public Vector3 sun;
        public float light;
        public Color sunlight, ember, glow, veil, zenith, far, ambient, ground;
    }
    static Color C(float r, float g, float b) => new Color(r,g,b);
    static readonly Moment[] moments =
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
    Transform vehicle;
    MeshFilter strip;
    CircuitGroves groves;
    Light sun;
    Material sky;
    GUIStyle figures, units, notes;
    int index, moment;
    bool finished, onboard, readouts = true;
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
        strip = new GameObject("Ribbon").AddComponent<MeshFilter>();
        var ground = new Material(shader);
        ground.SetFloat("_Metal",0);
        strip.gameObject.AddComponent<MeshRenderer>().sharedMaterial = ground;
        groves = new CircuitGroves(ground);
        Load(0);
    }

    void OnDestroy() { groves?.Dispose(); }

    void SetMoment(int n)
    {
        moment = n;
        Moment m = moments[n];
        Vector3 toSun = m.sun.normalized;
        sun.transform.rotation = Quaternion.LookRotation(-toSun);
        sun.color = m.sunlight;
        sun.intensity = m.light;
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
        strip.sharedMesh = Road();
        groves.Load(tracks[n]);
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
        finished = false;
        Pose(0);
    }

    void Update()
    {
        for(int i=0;i<tracks.Length;i++)
            if(Input.GetKeyDown((KeyCode)((int)KeyCode.Alpha1+i))) Load(i);
        if(Input.GetKeyDown(KeyCode.R)) ResetRun();
        if(Input.GetKeyDown(KeyCode.C)) onboard = !onboard;
        if(Input.GetKeyDown(KeyCode.H)) readouts = !readouts;
        bool randomTime=Input.GetKeyDown(KeyCode.Y);
        if(randomTime||Input.GetKeyDown(KeyCode.T))
        {
            int next=randomTime?UnityEngine.Random.Range(1,moments.Length):1;
            SetMoment((moment+next)%moments.Length);
            PlayerPrefs.SetInt("moment",moment);
        }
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

    static string Clock(float t) => t<60 ? $"{t:0.000}" : $"{(int)t/60}:{t%60:00.000}";

    void Shadowed(Rect box, string text, GUIStyle style)
    {
        GUI.color = new Color(0,0,0,.6f);
        GUI.Label(new Rect(box.x+1,box.y+2,box.width,box.height),text,style);
        GUI.color = Color.white;
        GUI.Label(box,text,style);
    }

    // The road ahead, drawn heading up beside the lap and the clock.
    void Map(Rect box)
    {
        float scale = box.height/520;
        Vector3 origin = route.At(s), ahead = route.Along(s), right = route.Right(s);
        Vector2 car = new Vector2(box.center.x,box.yMax-box.height*.12f);
        Vector2 Point(float metres)
        {
            Vector3 d = route.At(s+metres)-origin;
            return car+new Vector2(Vector3.Dot(d,right),-Vector3.Dot(d,ahead))*scale;
        }
        Matrix4x4 before = GUI.matrix;
        for(int m=-40;m<440;m+=12)
        {
            Vector2 a = Point(m), b = Point(m+12), d = b-a;
            if(!box.Contains(a)||!box.Contains(b)) continue;
            GUI.color = new Color(1,1,1,m<0?.4f:.95f);
            GUIUtility.RotateAroundPivot(Mathf.Atan2(d.y,d.x)*Mathf.Rad2Deg,a);
            GUI.DrawTexture(new Rect(a.x,a.y-1.5f,d.magnitude+1,3),Texture2D.whiteTexture);
            GUI.matrix = before;
        }
        GUI.color = new Color(1,.72f,.2f);
        GUI.DrawTexture(new Rect(car.x-4,car.y-4,8,8),Texture2D.whiteTexture);
        GUI.color = Color.white;
    }

    void OnGUI()
    {
        if(route==null||Event.current.type!=EventType.Repaint) return;
        float w = Screen.width, h = Screen.height, unit = Mathf.Clamp(Mathf.Min(h*.041f,w*.0235f),13,40);
        figures ??= new GUIStyle(GUI.skin.label) { alignment=TextAnchor.MiddleRight, wordWrap=false, clipping=TextClipping.Overflow };
        units ??= new GUIStyle(figures) { fontStyle=FontStyle.Italic, alignment=TextAnchor.MiddleLeft };
        notes ??= new GUIStyle(figures) { alignment=TextAnchor.MiddleCenter };
        figures.fontSize = Mathf.RoundToInt(unit*1.1f);
        units.fontSize = Mathf.RoundToInt(unit*.72f);
        notes.fontSize = Mathf.RoundToInt(unit*.6f);
        if(readouts)
        {
            float top = h*.054f, line = unit*1.35f;
            Shadowed(new Rect(w*.28f-unit*3.2f,top,unit*2,line),"lap",units);
            Shadowed(new Rect(w*.28f-unit*2,top,unit*2,line),"1",figures);
            Shadowed(new Rect(w*.28f-unit*7,top+line*.95f,unit*7,line),Clock(elapsed),figures);
            Map(new Rect(w*.28f+unit*.4f,top,unit*3.8f,unit*4.4f));
            Shadowed(new Rect(w*.71f-unit*4,top,unit*4,line),$"{speed*3.6f:0}",figures);
            Shadowed(new Rect(w*.71f+unit*.3f,top,unit*3,line),"km/h",units);
        }
        if(elapsed==0||finished)
        {
            string head = finished ? $"완주   {Clock(elapsed)}" : tracks[index].ToUpperInvariant();
            string record = best>0 ? $"최고 기록   {Clock(best)}" : "기록 없음";
            Shadowed(new Rect(0,h*.30f,w,unit*1.6f),$"{head}     {record}     {moments[moment].name}",notes);
            Shadowed(new Rect(0,h-unit*1.9f,w,unit*1.6f),"1–5 코스    WASD 운전    C 시점    T 시간    Y 무작위    H 정보 표시    R 다시 시작",notes);
        }
    }
}
