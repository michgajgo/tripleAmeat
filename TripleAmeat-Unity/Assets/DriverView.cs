using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using UnityEngine;
using UnityEngine.Rendering;

// The same wheel, tub, glove and arm geometry as the browser build. Pose
// samples are in cockpit space, so the fingers never lag behind the wheel.
public sealed class DriverView
{
    readonly List<Object> owned = new List<Object>();
    readonly Transform[] links;
    readonly Vector3[,] positions;
    readonly Quaternion[,] turns;
    readonly GameObject cabin;
    readonly Renderer[] body;
    Material display;
    public DriverView(Transform vehicle,Transform model)
    {
        body=model.GetComponentsInChildren<Renderer>();
        cabin=new GameObject("Cockpit");
        cabin.transform.SetParent(vehicle,false);
        var shader=Resources.Load<Shader>("DriverView");
        var data=Resources.Load<TextAsset>("Driver");
        using(var reader=new BinaryReader(new BufferedStream(new GZipStream(new MemoryStream(data.bytes),CompressionMode.Decompress))))
        {
            int n=reader.ReadInt32();
            links=new Transform[n];
            positions=new Vector3[17,n];
            turns=new Quaternion[17,n];
            for(int i=0;i<n;i++){
                links[i]=new GameObject(i==0?"Tub":i==1?"Wheel":"Sleeve "+i).transform;
                links[i].SetParent(cabin.transform,false);
            }
            for(int s=0;s<17;s++)for(int i=0;i<n;i++){
                positions[s,i]=ReadPoint(reader);
                turns[s,i]=new Quaternion(reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle(),reader.ReadSingle());
            }
            var textures=new Texture2D[reader.ReadInt32()];
            for(int i=0;i<textures.Length;i++){
                var map=new Texture2D(2,2,TextureFormat.RGBA32,true);
                map.LoadImage(reader.ReadBytes(reader.ReadInt32()),true);
                // Small switch labels are read nearly head-on. Trilinear
                // filtering avoids singular rim footprints on GL drivers.
                map.anisoLevel=map.height<=72 ? 1 : 4;
                map.filterMode=FilterMode.Trilinear;
                textures[i]=map;owned.Add(map);
            }
            int parts=reader.ReadInt32();
            for(int i=0;i<parts;i++){
                int joint=reader.ReadInt32(),tex=reader.ReadInt32(),lcd=reader.ReadInt32();
                Vector3 tint=ReadPoint(reader);
                var mat=new Material(shader);
                owned.Add(mat);
                mat.SetVector("_Dye",new Vector4(tint.x,tint.y,tint.z,reader.ReadSingle()));
                mat.SetVector("_Tiling",new Vector4(reader.ReadSingle(),reader.ReadSingle(),0,0));
                if(tex>=0)mat.SetTexture("_Cloth",textures[tex]);
                if(lcd!=0){display=mat;display.SetFloat("_Panel",1);}
                int vertices=reader.ReadInt32(),indices=reader.ReadInt32();
                var points=new Vector3[vertices];
                var normals=new Vector3[vertices];
                var uv=new Vector2[vertices];
                for(int j=0;j<vertices;j++){
                    points[j]=ReadPoint(reader);normals[j]=ReadPoint(reader);
                    uv[j]=new Vector2(reader.ReadSingle(),reader.ReadSingle());
                }
                var triangles=new int[indices];
                for(int j=0;j<indices;j++)triangles[j]=reader.ReadInt32();
                var mesh=new Mesh{indexFormat=IndexFormat.UInt32};
                mesh.vertices=points;mesh.normals=normals;mesh.uv=uv;mesh.triangles=triangles;
                mesh.UploadMeshData(true);
                owned.Add(mesh);
                var part=new GameObject(lcd!=0?"Instruments":"Trim "+i);
                part.transform.SetParent(links[joint],false);
                part.AddComponent<MeshFilter>().sharedMesh=mesh;
                var renderer=part.AddComponent<MeshRenderer>();
                renderer.sharedMaterial=mat;
                renderer.shadowCastingMode=ShadowCastingMode.Off;
            }
        }
        Resources.UnloadAsset(data);
        cabin.SetActive(false);
    }
    static Vector3 ReadPoint(BinaryReader r)=>new Vector3(r.ReadSingle(),r.ReadSingle(),r.ReadSingle());

    public void Show(bool enabled)
    {
        cabin.SetActive(enabled);
        foreach(var panel in body)
            panel.enabled=!enabled||panel.name=="Hub0"||panel.name=="Hub1";
    }
    public void Update(float steer,float speed,float elapsed,bool wet,float energy,bool drs,bool boost)
    {
        float k=Mathf.Clamp(steer*8+8,0,16);
        int j=Mathf.Min(15,(int)k);
        for(int i=0;i<links.Length;i++)
            links[i].SetLocalPositionAndRotation(Vector3.Lerp(positions[j,i],positions[j+1,i],k-j),
                Quaternion.Slerp(turns[j,i],turns[j+1,i],k-j));
        float kmh=speed*3.6f;
        int gear=kmh<1?0:Mathf.Clamp(1+Mathf.FloorToInt((kmh-58)/38),1,8);
        float load=gear==0?0:Mathf.Clamp01((kmh-(gear==1?0:58+38*(gear-1)))/(gear==1?96:38));
        display.SetVector("_Data",new Vector4(Mathf.Round(kmh),gear,load,wet?1:0));
        display.SetFloat("_Lap",elapsed);
        display.SetVector("_Power",new Vector4(energy,drs?1:0,boost?1:0,0));
    }
    public void Dispose(){
        if(cabin)Object.Destroy(cabin);
        foreach(var part in owned)Object.Destroy(part);
    }
}
