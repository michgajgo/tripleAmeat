using UnityEngine;

public sealed partial class CircuitTrial
{
    readonly string[] modes={"AUTO","NOON","GOLDEN HOUR","ROSE SKY"};
    readonly string[] names={"SPA-FRANCORCHAMPS","MONACO","YAS MARINA","SUZUKA","SILVERSTONE"};
    readonly Color ink=new Color(.025f,.044f,.084f,.92f),accent=new Color(1,.57f,.16f);
    bool paused, hud, touchGas, touchBrake, sound;
    int mood, touchSteer;
    float clock;
    GUIStyle label;
    AudioSource engine;

    void InitControls()
    {
        hud=PlayerPrefs.GetInt("trial.hud",1)!=0;
        sound=PlayerPrefs.GetInt("trial.sound",1)!=0;
        mood=Mathf.Clamp(PlayerPrefs.GetInt("trial.sky",0),0,3);
        onboard=PlayerPrefs.GetInt("trial.onboard",0)!=0;
        if(!FindAnyObjectByType<AudioListener>())eye.gameObject.AddComponent<AudioListener>();
        engine=gameObject.AddComponent<AudioSource>();
        engine.clip=Resources.Load<AudioClip>("Onboard");
        engine.loop=true;
        engine.volume=0;
        engine.Play();
    }

    void Lighting()
    {
        // Auto slowly passes through both sunsets and returns to daylight.
        float phase=mood==0?1-Mathf.Cos(clock*Mathf.PI/120):mood-1;
        float warm=Mathf.SmoothStep(0,1,phase),rose=Mathf.SmoothStep(0,1,phase-1);
        Color Gradient(Color day,Color gold,Color pink)=>Color.Lerp(Color.Lerp(day,gold,warm),pink,rose);
        Color horizon=Gradient(new Color(.78f,.87f,.97f),new Color(1,.68f,.4f),new Color(1,.6f,.72f));
        sky.SetColor("_Horizon",horizon);
        sky.SetColor("_Zenith",Gradient(new Color(.19f,.4f,.71f),new Color(.31f,.38f,.63f),new Color(.26f,.19f,.5f)));
        sky.SetColor("_CloudTint",Gradient(new Color(.97f,.97f,.99f),new Color(1,.78f,.61f),new Color(1,.58f,.74f)));
        Shader.SetGlobalFloat("_Evening",.54f*warm+.46f*rose);
        sun.transform.rotation=Quaternion.Euler(Mathf.Lerp(Mathf.Lerp(48,10,warm),3,rose),-46-19*phase,0);
        sky.SetVector("_SunDirection",-sun.transform.forward);
        sun.color=Gradient(new Color(1,.97f,.93f),new Color(1,.73f,.47f),new Color(1,.59f,.67f));
        sun.intensity=1.16f-.36f*rose;
        RenderSettings.fogColor=horizon;
        RenderSettings.ambientSkyColor=Color.Lerp(new Color(.76f,.85f,1),horizon,.65f*warm);
    }
    void ToggleHud(){hud=!hud;PlayerPrefs.SetInt("trial.hud",hud?1:0);}
    void SwitchCamera(){
        onboard=!onboard;
        PlayerPrefs.SetInt("trial.onboard",onboard?1:0);
        lookIntoTurn=0;Pose(0);
    }
    void NextSky(){mood=(mood+1)%modes.Length;PlayerPrefs.SetInt("trial.sky",mood);Lighting();}
    Rect Safe {
        get {var a=Screen.safeArea;return new Rect(a.x,Screen.height-a.yMax,a.width,a.height);}
    }
    Rect Pedal(int n){
        var a=Safe;
        float w=Mathf.Min(a.width*.155f,a.height*.23f);
        float x=n<2?a.x+w*(.15f+n*1.09f):a.xMax-w*(1.15f+(3-n)*1.09f);
        return new Rect(x,a.yMax-w*1.2f,w,w);
    }
    void ReadControls()
    {
        if(Input.GetKeyDown(KeyCode.Escape))paused=!paused;
        if(Input.GetKeyDown(KeyCode.H))ToggleHud();
        if(Input.GetKeyDown(KeyCode.T))NextSky();
        touchGas=touchBrake=false;touchSteer=0;
        if(!paused&&!finished){
            for(int i=0;i<Input.touchCount;i++){
                var t=Input.GetTouch(i);
                if(t.phase==TouchPhase.Ended||t.phase==TouchPhase.Canceled)continue;
                var v=new Vector2(t.position.x,Screen.height-t.position.y);
                if(Pedal(0).Contains(v))touchSteer=-1;
                if(Pedal(1).Contains(v))touchSteer=1;
                if(Pedal(2).Contains(v))touchBrake=true;
                if(Pedal(3).Contains(v))touchGas=true;
            }
        }
        bool power=touchGas||Input.GetKey(KeyCode.W)||Input.GetKey(KeyCode.UpArrow);
        float rev=speed<18?speed/18:.62f+.38f*Mathf.Repeat((speed-18)/14,1);
        engine.pitch=Mathf.MoveTowards(engine.pitch,.42f+.68f*rev,Time.deltaTime*2.6f);
        float level=paused||finished||!sound?0:power?.32f:speed>1?.11f:.035f;
        engine.volume=Mathf.MoveTowards(engine.volume,level,Time.deltaTime*3);
    }
    static string LapTime(float sec){
        int ms=Mathf.RoundToInt(sec*1000);
        return $"{ms/60000}:{ms/1000%60:00}.{ms%1000:000}";
    }
    void Fill(Rect r,Color col){GUI.color=col;GUI.DrawTexture(r,Texture2D.whiteTexture);GUI.color=Color.white;}
    void Text(Rect r,string text,int size,bool italic=false)
    {
        label.fontSize=size;label.fontStyle=italic?FontStyle.BoldAndItalic:FontStyle.Bold;
        label.normal.textColor=ink;
        GUI.Label(new Rect(r.x+1,r.y+1.5f,r.width,r.height),text,label);
        label.normal.textColor=Color.white;
        GUI.Label(r,text,label);
    }
    bool Button(Rect r,string text,int size,bool hot=false)
    {
        bool clicked=GUI.Button(r,GUIContent.none,GUIStyle.none);
        Fill(r,hot?new Color(.8f,.24f,.045f):new Color(.065f,.11f,.17f,.86f));
        Text(r,text,size);
        return clicked;
    }
    void Map(Vector2 centre,float u)
    {
        if(Event.current.type!=EventType.Repaint)return;
        Vector3 origin=route.At(s),forward=route.Along(s),right=route.Right(s);
        Vector2 Project(float step){
            Vector3 delta=route.At(s+step)-origin;
            return centre+new Vector2(Vector3.Dot(delta,right),-Vector3.Dot(delta,forward))*(u*.016f);
        }
        var prev=Project(-60);
        for(int j=-50;j<=330;j+=10){
            var next=Project(j);var diff=next-prev;
            var original=GUI.matrix;
            GUIUtility.RotateAroundPivot(Mathf.Atan2(diff.y,diff.x)*Mathf.Rad2Deg,prev);
            float alpha=.74f*Mathf.Clamp01(Mathf.Min((330-j)/105f,(j+60)/60f));
            Fill(new Rect(prev.x,prev.y-u*.08f,diff.magnitude+1,u*.16f),new Color(1,1,1,alpha));
            GUI.matrix=original;prev=next;
        }
        Fill(new Rect(centre.x-.19f*u,centre.y-.19f*u,.38f*u,.38f*u),accent);
    }
    void OnGUI()
    {
        if(route==null)return;
        label??=new GUIStyle(GUI.skin.label){alignment=TextAnchor.MiddleCenter,padding=new RectOffset()};
        Rect a=Safe;
        int u=Mathf.RoundToInt(Mathf.Clamp(Mathf.Min(a.height*.031f,a.width*.032f),12,36));
        float top=a.y+.08f*a.height, left=a.x+.255f*a.width, right=a.x+.745f*a.width;
        if(hud&&!paused&&!finished){
            Map(new Vector2(left,top+u*4.1f),u);
            Text(new Rect(left-u*4,top,u*8,u*1.45f),"lap  1",u,true);
            Text(new Rect(left-u*4,top+u*1.25f,u*8,u*1.38f),LapTime(elapsed),u,true);
            Text(new Rect(right-u*4,top,u*8,u*1.9f),$"{speed*3.6f:0}  km/h",u,true);
        }
        if(!paused&&!finished){
            float b=Mathf.Max(43,2.15f*u);
            if(Button(new Rect(a.x+10,a.y+10,b,b),"II",u))paused=true;
            if(Application.isMobilePlatform||Input.touchCount>0){
                string[] actions={"<",">","BRAKE","GO"};
                for(int i=0;i<4;i++){
                    Rect r=Pedal(i);
                    Fill(r,new Color(.03f,.06f,.1f,.64f));
                    Text(r,actions[i],i<2?2*u:u);
                }
            }else if(elapsed==0&&hud)
                Text(new Rect(a.x,a.yMax-3*u,a.width,2*u),"WASD  Drive     C  Camera     R  Restart     Esc  Settings",Mathf.RoundToInt(u*.73f));
            return;
        }
        Fill(a,new Color(.018f,.033f,.065f,.56f));
        float w=Mathf.Min(a.width*.92f,490),h=Mathf.Min(a.height*.94f,446),x=a.center.x-w/2,y=a.center.y-h/2,line=h/9;
        int font=Mathf.RoundToInt(Mathf.Clamp(line*.36f,12,21));
        Rect Row(float j)=>new Rect(x+15,y+j*line,w-30,line*.88f);
        Fill(new Rect(x,y,w,h),ink);
        Fill(new Rect(x,y,w,3),accent);
        Text(Row(.35f),finished?"FINISH    "+LapTime(elapsed):"TRIPLE A    /    TIME TRIAL",font+3,true);
        Text(Row(1.22f),names[index]+"    •    BEST  "+(best>0?LapTime(best):"–:––.–––"),font-1);
        if(Button(Row(2.35f),finished?"NEW LAP":"RESUME",font,true)){
            if(finished)ResetRun();paused=false;
        }
        if(Button(Row(3.35f),"HUD    /    "+(hud?"ON":"OFF"),font))ToggleHud();
        if(Button(Row(4.35f),"SKY    /    "+modes[mood],font))NextSky();
        if(Button(Row(5.35f),"CAMERA    /    "+(onboard?"ONBOARD":"CHASE"),font))SwitchCamera();
        if(Button(Row(6.35f),"ENGINE SOUND    /    "+(sound?"ON":"OFF"),font)){
            sound=!sound;PlayerPrefs.SetInt("trial.sound",sound?1:0);
        }
        if(Button(Row(7.55f),"NEXT    /    "+names[(index+1)%tracks.Length],font)){
            Load((index+1)%tracks.Length);paused=false;
        }
    }
}
