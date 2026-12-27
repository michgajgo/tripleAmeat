using UnityEngine;
using UnityEngine.UI;

// A fixed canvas keeps the timer, road preview and driving hints off the apex.
sealed class TrialHud
{
    readonly Canvas canvas;
    readonly Font font = Resources.Load<Font>("Pretendard-SemiBold");
    readonly Text time, course, velocity, guide, best;
    readonly RectTransform[] line = new RectTransform[45];
    static readonly Color ink = new Color(.018f,.028f,.063f,.84f);
    static readonly Color amber = new Color(1,.73f,.25f);

    RectTransform Box(string name, Vector2 anchor, float x, float y, float w, float h)
    {
        var rect = new GameObject(name, typeof(RectTransform)).GetComponent<RectTransform>();
        rect.SetParent(canvas.transform,false);
        rect.anchorMin = rect.anchorMax = anchor;
        rect.anchoredPosition = new Vector2(x,y);
        rect.sizeDelta = new Vector2(w,h);
        return rect;
    }

    RectTransform Bar(Vector2 anchor,float x,float y,float w,float h,Color tint)
    {
        var rect=Box("Band",anchor,x,y,w,h);
        var graphic=rect.gameObject.AddComponent<Image>();
        graphic.color=tint;
        graphic.raycastTarget=false;
        return rect;
    }

    Text Label(string name,Vector2 anchor,float x,float y,float w,int size,Color tint)
    {
        var text=Box(name,anchor,x,y,w,size+15).gameObject.AddComponent<Text>();
        text.alignment=TextAnchor.MiddleCenter;
        text.font=font;
        text.fontSize=size;
        text.color=tint;
        text.raycastTarget=false;
        text.horizontalOverflow=HorizontalWrapMode.Overflow;
        return text;
    }

    public TrialHud()
    {
        canvas=new GameObject("Chrono",typeof(Canvas)).GetComponent<Canvas>();
        canvas.renderMode=RenderMode.ScreenSpaceOverlay;
        var scaler=canvas.gameObject.AddComponent<CanvasScaler>();
        scaler.uiScaleMode=CanvasScaler.ScaleMode.ScaleWithScreenSize;
        scaler.referenceResolution=new Vector2(1280,720);
        scaler.matchWidthOrHeight=.5f;
        var left=Vector2.up;
        var right=Vector2.one;
        var bottom=new Vector2(.5f,0);
        Bar(left,116,-69,180,86,ink);
        Bar(left,27,-69,4,86,amber);
        course=Label("Circuit",left,116,-49,170,17,amber);
        time=Label("Timing",left,116,-82,170,34,Color.white);
        Bar(right,-111,-67,170,82,ink);
        velocity=Label("Speed",right,-111,-51,160,29,Color.white);
        best=Label("Best",right,-111,-85,160,15,amber);
        Bar(bottom,0,39,754,40,ink);
        guide=Label("Controls",bottom,0,39,750,17,Color.white);
        for(int i=0;i<line.Length;i++)
            line[i]=Bar(left,0,0,0,3,new Color(.91f,.96f,1,.88f));
        Bar(left,278,-147,9,9,amber);
    }

    public void Draw(bool show,string name,int sector,string clock,string record,int speed,
        string controls,float s,System.Func<float,Vector3> sample,Vector3 right,Vector3 forward)
    {
        canvas.enabled=show;
        if(!show)return;
        course.text=name+"   /   S"+sector;
        time.text=clock;
        best.text=record;
        velocity.text=speed+"  km/h";
        guide.text=controls;
        var origin=sample(s);
        Vector2 Point(float m)
        {
            Vector3 d=sample(s+m)-origin;
            return new Vector2(278,-147)+new Vector2(Vector3.Dot(d,right),Vector3.Dot(d,forward))*.32f;
        }
        var a=Point(-40);
        for(int i=0;i<line.Length;i++)
        {
            var b=Point(-30+i*10);
            var diff=b-a;
            var rect=line[i];
            rect.anchoredPosition=(a+b)*.5f;
            rect.sizeDelta=new Vector2(Mathf.Abs(b.x-278)<64 && b.y>-180 ? diff.magnitude+1 : 0,3);
            rect.localRotation=Quaternion.Euler(0,0,Mathf.Atan2(diff.y,diff.x)*Mathf.Rad2Deg);
            a=b;
        }
    }
}
