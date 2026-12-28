using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using UnityEngine;
using UnityEngine.Rendering;

// Each draw section uses the same four-corner road, wall and landmark faces
// as the web game. The file stores metres with Z already in Unity coordinates.
public sealed class CircuitWorld
{
    readonly GameObject root = new GameObject("Circuit");
    readonly Material surface;
    readonly Camera mirror;
    readonly RenderTexture water;
    const int Pavement = 8;

    public CircuitWorld(string track, TextAsset world, float halfWidth)
    {
        surface = new Material(Resources.Load<Shader>("Principality"));
        foreach(string key in new[] {"Paving","Trees","Signs","Supporters"})
            surface.SetTexture("_"+key,Resources.Load<Texture2D>(key));
        surface.SetTexture("_Asphalt",Resources.Load<Texture2D>("aerial_asphalt_01"));
        surface.SetTexture("_Lawn",Resources.Load<Texture2D>("grass_ground"));
        surface.SetTexture("_Gravel",Resources.Load<Texture2D>("gravelly_sand"));
        surface.SetTexture("_Plaster",Resources.Load<Texture2D>("concrete_wall_004"));
        surface.SetTexture("_PitLane",Resources.Load<Texture2D>("asphalt_pit_lane"));
        surface.SetFloat("_HalfWidth",halfWidth);
        surface.SetFloat("_Monaco",track=="monaco"?1:0);
        var data = world.bytes;
        using(var raw = new MemoryStream(data))
        using(var stream = new GZipStream(raw, CompressionMode.Decompress))
        using(var r = new BinaryReader(new BufferedStream(stream)))
        {
            int blocks=r.ReadInt32();
            for(int i=0;i<blocks;i++) ReadBlock(r,i);
        }

        // Port Hercule lies below the quays. Keep water out of the reflection pass.
        if(track=="monaco"||track=="yas"){
        float h=track=="monaco"?2.48f:.5f;
        var sea = new Mesh();
        sea.vertices = new[] { new Vector3(-600,h,-2200), new Vector3(-600,h,800),
                               new Vector3(2400,h,800), new Vector3(2400,h,-2200) };
        sea.triangles = new[] {0,1,2,0,2,3};
        var meta = new Vector3(0,0,50);
        sea.SetUVs(0,new[]{meta,meta,meta,meta});
        Attach(sea,"Marina",true);
        }
        mirror = new GameObject("Road reflections").AddComponent<Camera>();
        mirror.transform.SetParent(root.transform);
        mirror.enabled = false;
        mirror.depth = -10;
        mirror.nearClipPlane=.07f;
        mirror.farClipPlane=140;
        mirror.cullingMask = ~(1<<Pavement);
        mirror.allowMSAA = mirror.allowHDR = false;
        water = new RenderTexture(480,270,16,RenderTextureFormat.ARGB32);
        mirror.targetTexture = water;
        surface.SetTexture("_WetScene",water);
    }

    static Color32 ReadColor(BinaryReader reader) =>
        new Color32(reader.ReadByte(), reader.ReadByte(), reader.ReadByte(), 255);

    void ReadBlock(BinaryReader r,int number)
    {
        int n=r.ReadInt32();
        var scenery=new Batch();
        var ground=new Batch();
        for(int i=0;i<n;i++)
        {
            int layer = r.ReadByte();
            var b = layer==1||layer==10||layer==9 ? ground : scenery;
            int v=b.points.Count;
            for(int j=0;j<4;j++)
                b.points.Add(new Vector3(r.ReadSingle(),r.ReadSingle(),r.ReadSingle()));
            float u=r.ReadSingle(), t=r.ReadSingle(), U=r.ReadSingle(), T=r.ReadSingle();
            b.uv.Add(new Vector3(u,t,layer)); b.uv.Add(new Vector3(U,t,layer));
            b.uv.Add(new Vector3(U,T,layer)); b.uv.Add(new Vector3(u,T,layer));
            var a=ReadColor(r); var c=ReadColor(r);
            b.colors.Add(a); b.colors.Add(a); b.colors.Add(c); b.colors.Add(c);
            b.indices.Add(v); b.indices.Add(v+1); b.indices.Add(v+2);
            b.indices.Add(v); b.indices.Add(v+2); b.indices.Add(v+3);
        }
        if(scenery.points.Count>0) Attach(scenery.Build(),"City "+number,false);
        if(ground.points.Count>0) Attach(ground.Build(),"Street "+number,true);
    }

    sealed class Batch
    {
        public readonly List<Vector3> points=new List<Vector3>(),uv=new List<Vector3>();
        public readonly List<Color32> colors=new List<Color32>();
        public readonly List<int> indices=new List<int>();
        public Mesh Build()
        {
            var mesh=new Mesh { indexFormat=IndexFormat.UInt32 };
            mesh.SetVertices(points); mesh.SetUVs(0,uv); mesh.SetColors(colors);
            mesh.SetTriangles(indices,0);
            return mesh;
        }
    }

    void Attach(Mesh mesh,string name,bool road)
    {
        mesh.UploadMeshData(true);
        var obj=new GameObject(name);
        obj.transform.SetParent(root.transform);
        if(road)obj.layer=Pavement;
        obj.AddComponent<MeshFilter>().sharedMesh=mesh;
        var renderer=obj.AddComponent<MeshRenderer>();
        renderer.shadowCastingMode=ShadowCastingMode.Off;
        renderer.sharedMaterial=surface;
    }

    public void Dispose()
    {
        // Scene shutdown may already have destroyed the track before the controller.
        if(root) root.SetActive(false);
        if(mirror) mirror.targetTexture=null;
        if(water) water.Release();
        Object.Destroy(water);
        Object.Destroy(surface);
        if(root) foreach(var mesh in root.GetComponentsInChildren<MeshFilter>(true)) Object.Destroy(mesh.sharedMesh);
        Object.Destroy(root);
    }

    // A low-resolution camera draws before the main camera, aligned to this
    // frame's road plane. No readback, delayed snapshots or recursive reflections.
    public void Reflect(Camera eye,Vector3 point,Vector3 forward,bool wet,Transform car)
    {
        surface.SetVector("_Car",car.position);
        surface.SetVector("_Heading",car.forward);
        mirror.enabled=wet;
        surface.SetFloat("_Wet",wet?1:0);
        if(!wet)return;
        Vector3 normal=Vector3.Cross(forward,Vector3.Cross(Vector3.up,forward)).normalized;
        Transform view=eye.transform;
        var position=point+Vector3.Reflect(view.position-point,normal);
        var rotation=Quaternion.LookRotation(Vector3.Reflect(view.forward,normal),Vector3.Reflect(view.up,normal));
        mirror.transform.SetPositionAndRotation(position,rotation);
        mirror.fieldOfView=eye.fieldOfView;
        mirror.aspect=eye.aspect;
        var projection=GL.GetGPUProjectionMatrix(mirror.projectionMatrix,true);
        surface.SetMatrix("_WetVP",projection*mirror.worldToCameraMatrix);
    }
}
