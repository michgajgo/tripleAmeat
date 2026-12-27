using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using UnityEngine;
using UnityEngine.Rendering;

// Mesh layout is shared with tools/unity-mesh.mjs. Positions are already in
// Unity metres, including the signed lateral offsets on each side of the road.
public sealed class CircuitWorld : MonoBehaviour
{
    readonly List<Mesh> owned = new List<Mesh>();
    readonly Dictionary<Vector3Int,List<Matrix4x4>> groves = new Dictionary<Vector3Int,List<Matrix4x4>>();
    readonly Mesh[] trees = new Mesh[3];
    readonly Matrix4x4[] frames = new Matrix4x4[3];
    Material track, foliage;
    Camera eye;
    const int Cell = 65;

    void AddSection(string label, Vector3[] vertices, Color32[] colors, Vector2[] uv)
    {
        int[] triangles = new int[vertices.Length / 4 * 6];
        for(int i=0,j=0; i<vertices.Length; i+=4)
        {
            triangles[j++]=i; triangles[j++]=i+1; triangles[j++]=i+2;
            triangles[j++]=i; triangles[j++]=i+2; triangles[j++]=i+3;
        }
        var mesh = new Mesh { name=label, indexFormat=IndexFormat.UInt32 };
        mesh.vertices=vertices; mesh.colors32=colors; mesh.uv=uv; mesh.triangles=triangles;
        mesh.RecalculateNormals();
        mesh.UploadMeshData(true);
        owned.Add(mesh);
        var part = new GameObject(label);
        part.transform.SetParent(transform,false);
        part.AddComponent<MeshFilter>().sharedMesh=mesh;
        var renderer=part.AddComponent<MeshRenderer>();
        renderer.sharedMaterial=track;
        renderer.shadowCastingMode=ShadowCastingMode.TwoSided;
    }

    public void Load(string course, Camera camera)
    {
        eye=camera;
        track=new Material(Resources.Load<Shader>("CircuitSurface"));
        track.SetTexture("_Boards",Resources.Load<Texture2D>(course+"Boards"));
        track.SetTexture("_Signs",Resources.Load<Texture2D>(course+"Signs"));
        foliage=new Material(track) { enableInstancing=true };
        foliage.SetFloat("_Tree",1);
        var source=Resources.Load<TextAsset>(course+"World");
        using var zipped = new GZipStream(new MemoryStream(source.bytes),CompressionMode.Decompress);
        using var bytes = new MemoryStream();
        zipped.CopyTo(bytes);
        bytes.Position=0;
        using var input=new BinaryReader(bytes);
        if(input.ReadInt32()!=1)throw new InvalidDataException("Regenerate scenery with tools/export-unity.mjs");
        int sections=input.ReadInt32();
        Vector3 Point()=>new Vector3(input.ReadSingle(),input.ReadSingle(),input.ReadSingle());
        for(int n=0;n<sections;n++){
            int count=input.ReadInt32()*4;
            var v=new Vector3[count]; var colors=new Color32[count]; var uv=new Vector2[count];
            for(int i=0;i<count;i+=4){
                for(int k=0;k<4;k++)v[i+k]=Point();
                float x=input.ReadSingle(),y=input.ReadSingle(),X=input.ReadSingle(),Y=input.ReadSingle();
                uv[i]=new Vector2(x,y); uv[i+1]=new Vector2(X,y);
                uv[i+2]=new Vector2(X,Y); uv[i+3]=new Vector2(x,Y);
                var tint=new Color32(input.ReadByte(),input.ReadByte(),input.ReadByte(),input.ReadByte());
                for(int k=0;k<4;k++)colors[i+k]=tint;
            }
            AddSection(n==0?"District":"Track "+(n-1)*200,v,colors,uv);
        }
        if(course=="monaco"||course=="yas") Marina(course=="yas");
        int instances=input.ReadInt32();
        string[] names={"Fir","Broadleaf","Cherry"};
        for(int i=0;i<names.Length;i++){
            var filter=Resources.Load<GameObject>(names[i]).GetComponentInChildren<MeshFilter>();
            trees[i]=filter.sharedMesh;
            frames[i]=filter.transform.localToWorldMatrix;
        }
        for(int i=0;i<instances;i++){
            Vector3 p=Point();
            float w=input.ReadSingle(),h=input.ReadSingle();
            int kind=(int)input.ReadSingle();
            var key=new Vector3Int(Mathf.FloorToInt(p.x/Cell),kind,Mathf.FloorToInt(p.z/Cell));
            if(!groves.TryGetValue(key,out var batch))groves[key]=batch=new List<Matrix4x4>();
            batch.Add(Matrix4x4.TRS(p,Quaternion.Euler(0,i*137.5f,0),new Vector3(w,h,w))*frames[kind]);
        }
        Resources.UnloadAsset(source);
    }

    void Marina(bool yas)
    {
        // Leave room for the below-grade pit exit at Yas.
        float[] x={-1020,541,682,1780}, z={-1400,-26,6,1400};
        for(int i=0;i<3;i++)for(int j=0;j<3;j++){
            if(yas&&i==1&&j==1)continue;
            Vector3 V(int a,int b)=>new Vector3(x[a],yas?.5f:2.48f,z[b]);
            var c=new Color32(19,101,124,40);
            AddSection("Water",new[]{V(i,j),V(i,j+1),V(i+1,j+1),V(i+1,j)},new[]{c,c,c,c},new Vector2[4]);
        }
    }

    void LateUpdate()
    {
        if(!eye)return;
        Vector3 p=eye.transform.position;
        var rp=new RenderParams(foliage){camera=eye,shadowCastingMode=ShadowCastingMode.Off};
        foreach(var pair in groves){
            var key=pair.Key;
            float x=(key.x+.5f)*Cell-p.x,z=(key.z+.5f)*Cell-p.z;
            if(x*x+z*z>380*380)continue;
            var group=pair.Value;
            for(int k=0;k<group.Count;k+=511)
                Graphics.RenderMeshInstanced(rp,trees[key.y],0,group,Math.Min(511,group.Count-k),k);
        }
    }

    void OnDestroy()
    {
        foreach(var mesh in owned) Destroy(mesh);
        Destroy(track); Destroy(foliage);
    }
}
