using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;
using Object = UnityEngine.Object;

// One continuous ground surface, plus spatial batches for the vegetation.
// Coordinates and heights are baked by tools/unity-groves.mjs from the web maps.
sealed class CircuitGroves
{
    [Serializable] sealed class Site
    {
        public int x0, z0, step, cols, rows;
        public int[] elevation, plants;
        public Vector3 Point(int i, int j) =>
            new Vector3(x0+i*step, elevation[j*cols+i]*.01f, z0-j*step);

        // The mesh splits each cell on its north-west to south-east diagonal.
        public Vector3 Root(float x, float z)
        {
            float u=(x-x0)/step, v=(z0-z)/step;
            int i=Mathf.Clamp(Mathf.FloorToInt(u),0,cols-2), j=Mathf.Clamp(Mathf.FloorToInt(v),0,rows-2);
            u-=i; v-=j;
            int a=j*cols+i;
            float h=elevation[a]*(1-Mathf.Max(u,v))+elevation[a+cols+1]*Mathf.Min(u,v)
                   +elevation[a+(u>v?1:cols)]*Mathf.Abs(u-v);
            return new Vector3(x,h*.01f-.13f,z);
        }
    }

    sealed class Batch
    {
        public readonly List<Vector3> points = new List<Vector3>();
        public readonly List<Color32> colors = new List<Color32>();
        public readonly List<Vector2> uv = new List<Vector2>();
        public readonly List<int> indices = new List<int>();

        public void Face(int a, int b, int c, int d)
        {
            indices.Add(a); indices.Add(b); indices.Add(c);
            indices.Add(a); indices.Add(c); indices.Add(d);
        }

        void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, Color color)
        {
            int n=points.Count;
            points.Add(a); points.Add(b); points.Add(c); points.Add(d);
            for(int k=0;k<4;k++) colors.Add(color);
            Face(n,n+1,n+2,n+3);
        }

        public void Tree(Vector3 p, float height, float width, int type, float phase)
        {
            bool hedge=type==8;
            float u=(hedge?6:type)/8f, v=hedge?.36f:.001f;
            var top=p+Vector3.up*height;
            for(int k=0;k<2;k++)
            {
                float angle=phase+k*Mathf.PI*.5f;
                var side=new Vector3(Mathf.Cos(angle),0,Mathf.Sin(angle))*width;
                float t=.92f+.08f*Mathf.Cos(phase*7);
                Quad(p-side,p+side,top+side,top-side,new Color(t,.98f,t));
                uv.Add(new Vector2(u+.001f,v)); uv.Add(new Vector2(u+.124f,v));
                uv.Add(new Vector2(u+.124f,.999f)); uv.Add(new Vector2(u+.001f,.999f));
            }
        }

        public void Palm(Vector3 p, float height, float width, float phase)
        {
            var top=p+Vector3.up*(height-.55f);
            Vector3 Ray(float a) => new Vector3(Mathf.Cos(a),0,Mathf.Sin(a));
            for(int k=0;k<5;k++)
            {
                var a=Ray(k*Mathf.PI*.4f); var b=Ray((k+1)*Mathf.PI*.4f);
                Quad(p+a*.22f,p+b*.22f,top+b*.13f,top+a*.13f,new Color(.5f,.35f,.2f));
            }
            for(int k=0;k<10;k++)
            {
                var forward=Ray(phase+k*2.4f);
                var side=Vector3.Cross(Vector3.up,forward)*.5f;
                var mid=top+forward*(width*.52f)+Vector3.up*.63f;
                var tip=top+forward*width-Vector3.up*(.35f+.48f*(k%3));
                int n=points.Count;
                Quad(top,mid-side,tip,mid+side,new Color(.26f,.4f+.04f*(k%3),.13f));
                Face(n+3,n+2,n+1,n);
            }
        }
    }

    readonly List<MeshFilter> patches = new List<MeshFilter>();
    readonly Material solid, leaves;
    public CircuitGroves(Material ground)
    {
        solid=ground;
        leaves=new Material(Resources.Load<Shader>("CircuitGrove"));
        leaves.mainTexture=Resources.Load<Texture2D>("Forest");
    }

    void Add(Batch b, Material material, string label)
    {
        var mesh=new Mesh { name=label, indexFormat=b.points.Count>65535?IndexFormat.UInt32:IndexFormat.UInt16 };
        mesh.SetVertices(b.points); mesh.SetColors(b.colors); mesh.SetTriangles(b.indices,0);
        if(b.uv.Count>0) mesh.SetUVs(0,b.uv);
        else mesh.RecalculateNormals();
        mesh.UploadMeshData(true);
        var filter=new GameObject(label).AddComponent<MeshFilter>();
        filter.sharedMesh=mesh;
        var renderer=filter.gameObject.AddComponent<MeshRenderer>();
        renderer.sharedMaterial=material;
        renderer.shadowCastingMode=ShadowCastingMode.Off;
        patches.Add(filter);
    }

    public void Clear()
    {
        foreach(var patch in patches)
        {
            Object.Destroy(patch.sharedMesh);
            Object.Destroy(patch.gameObject);
        }
        patches.Clear();
    }

    public void Dispose() { Clear(); Object.Destroy(leaves); }

    public void Load(string track)
    {
        var site=JsonUtility.FromJson<Site>(Resources.Load<TextAsset>(track+"-groves").text);
        Clear();
        var ground=new Batch();
        Color baseTint = track=="yas"?new Color(.72f,.64f,.48f):track=="monaco"?
            new Color(.48f,.47f,.43f):new Color(.25f,.4f,.16f);
        for(int j=0;j<site.rows;j++) for(int i=0;i<site.cols;i++)
        {
            int n=ground.points.Count;
            ground.points.Add(site.Point(i,j));
            ground.colors.Add(baseTint*(.95f+.05f*Mathf.Sin(i*.4f+j*.6f)));
            if(i>0&&j>0) ground.Face(n-site.cols-1,n-site.cols,n,n-1);
        }
        Add(ground,solid,"Landscape");
        var tiles=new Dictionary<(int x,int z,bool palms),Batch>();
        int[] data=site.plants;
        for(int i=0;i<data.Length;i+=5)
        {
            var p=site.Root(data[i]*.1f,data[i+1]*.1f);
            float h=data[i+2]*.1f, w=data[i+3]*.1f, angle=p.x*.37f+p.z*.21f;
            int type=data[i+4];
            var key=(Mathf.FloorToInt(p.x/240),Mathf.FloorToInt(p.z/240),type==9);
            if(!tiles.TryGetValue(key,out var batch)) tiles.Add(key,batch=new Batch());
            if(type==9) batch.Palm(p,h,Mathf.Min(w,.55f*h),angle);
            else batch.Tree(p,h,w,type,angle);
        }
        foreach(var tile in tiles)
            Add(tile.Value,tile.Key.palms?solid:leaves,tile.Key.palms?"Palms":"Grove");
    }
}
