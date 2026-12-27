Shader "TripleAmeat/CircuitSurface" {
    Properties {
        _Tree("Tree",Float)=0
        _Boards("Partners",2D)="white" {}
        _Signs("Pit wall",2D)="white" {}
    }
    SubShader {
        Tags { "RenderType"="Opaque" }
        Cull Off
        Pass {
            Tags { "LightMode"="ForwardBase" }
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma target 3.5
            #pragma multi_compile_instancing
            #pragma multi_compile_fwdbase nolightmap nodynlightmap nodirlightmap novertexlight
            #include "UnityCG.cginc"
            #include "Lighting.cginc"
            #include "AutoLight.cginc"
            sampler2D _Boards, _Signs;
            float _Tree;
            float _Evening;
            struct Vertex {
                float4 vertex:POSITION; float3 normal:NORMAL; float4 color:COLOR; float2 uv:TEXCOORD0;
                UNITY_VERTEX_INPUT_INSTANCE_ID
            };
            struct Result {
                float4 pos:SV_POSITION; float3 p:TEXCOORD0; float3 normal:TEXCOORD1;
                float4 color:COLOR; float2 uv:TEXCOORD2;
                SHADOW_COORDS(3)
            };
            Result vert(Vertex v){
                UNITY_SETUP_INSTANCE_ID(v);
                Result o;
                float3 p=mul(unity_ObjectToWorld,v.vertex).xyz;
                o.normal=UnityObjectToWorldNormal(v.normal);
                o.color=v.color;
                o.uv=v.uv;
                bool tree=_Tree>.5;
                if(tree||abs(v.color.a*255.-34.)<.4){
                    float3 root=mul(unity_ObjectToWorld,float4(0,0,0,1)).xyz;
                    // Blender FBX keeps the centimetre conversion on the root transform.
                    float h=tree?saturate(v.vertex.z*100.):fmod(v.uv.y,2.);
                    float wave=dot(p.xz,float2(.044,.031))-_Time.y*1.41;
                    float gust=.12+.13*sin(wave)+.051*sin(2.9*wave+p.y);
                    p.xz+=float2(.88,.47)*h*h*gust;
                    o.color.a=34./255.;
                    if(tree)o.color.rgb*=.95+.13*sin(root.x+root.z);
                }
                o.p=p;
                o.pos=UnityWorldToClipPos(p);
                TRANSFER_SHADOW(o);
                return o;
            }
            float hash(float2 p){
                float3 a=frac(float3(p.xyx)*.1031);
                a+=dot(a,a.yzx+33.33);
                return frac((a.x+a.y)*a.z);
            }
            float4 frag(Result i,float facing:VFACE):SV_Target{
                int id=int(i.color.a*255.+.5);
                float3 base=i.color.rgb, n=normalize(i.normal)*(facing<0?-1:1);
                float3 view=_WorldSpaceCameraPos-i.p;
                float d=length(view); view/=max(.0001,d);
                float2 u=i.uv;
                float shine=0, glow=0;
                float grain=(hash(floor(i.p.xz*58.))-.5)*(1.-smoothstep(9.,46.,d));
                if(id==1){
                    float rubber=1.-smoothstep(.28,.74,abs(abs(u.x)-1.02));
                    base*=float3(.38,.39,.405)*(.99+.14*grain-.09*rubber);
                    shine=.025;
                }else if(id==2)base*=float3(.41,.535,.34)*(.92+.25*grain);
                else if(id==3)base*=float3(.82,.72,.59)*(.94+.43*grain);
                else if(id==4){
                    float2 v=abs(frac(float2(u.x+u.y,u.x-u.y)*3.4)-.5);
                    clip(.031-min(v.x,v.y));
                    clip(125.-d);
                }else if(id==8||id==15||id==19){
                    float2 frame=abs(frac(u)-.5);
                    bool glass=id!=15?max(frame.x,frame.y)<.465:frame.x<.32&&frame.y<.345;
                    if(glass){
                        float3 sky=lerp(float3(.25,.44,.58),float3(.61,.42,.56),_Evening);
                        base=lerp(base*.34,sky,.46+.38*saturate(-reflect(-view,n).y+.25));
                        shine=.38;
                        if(id==19)base=lerp(base,float3(.45,.25,.92),.64*_Evening);
                        if(id==15&&hash(floor(u))>.7)base=lerp(base,float3(1,.78,.48),.8*_Evening);
                    }
                }else if(id==33){
                    float guard=clamp(.52*max(fwidth(u.x)*8.,fwidth(u.y)),.013,.24);
                    float row=floor(u.y);
                    float2 panel=float2(u.x,1.-(row+1.-clamp(frac(u.y),guard,1.-guard))*.125);
                    base=tex2D(_Boards,panel).rgb;
                }else if(id==13)base=tex2D(_Boards,u).rgb;
                else if(id==6)base=tex2D(_Signs,u).rgb;
                else if(id==26){
                    base=float3(.06,.12,.17);
                }else if(id==7)base*=.8+.19*cos(i.p.y*26.);
                else if(id==14||id==16||id==35)glow=.75*_Evening;
                else if(id==40){
                    float wave=sin(i.p.x*2.+_Time.y)+cos(i.p.z*3.25-_Time.y*.84);
                    n=normalize(float3(wave*.08,1.,.13*cos(i.p.x+i.p.z+_Time.y)));
                    base=lerp(base,unity_FogColor.rgb,.23+.1*wave);shine=.8;
                }
                float diff=saturate(dot(n,_WorldSpaceLightPos0.xyz));
                float shadow=SHADOW_ATTENUATION(i);
                float3 halfDir=normalize(view+_WorldSpaceLightPos0.xyz);
                float spec=pow(saturate(dot(n,halfDir)),46.)*shine;
                float3 ambient=lerp(float3(.435,.46,.53),float3(.45,.345,.44),_Evening);
                float3 col=base*(ambient+.13*n.y+glow)+_LightColor0.rgb*shadow*(.54*diff*base+spec);
                float fog=1.-exp(-d*d*.0000042);
                return float4(lerp(col,unity_FogColor.rgb,fog),1.);
            }
            ENDCG
        }
        Pass {
            Tags { "LightMode"="ShadowCaster" }
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_shadowcaster
            #include "UnityCG.cginc"
            struct caster { V2F_SHADOW_CASTER; float layer:TEXCOORD1; };
            caster vert(appdata_full v){
                caster o;
                o.layer=v.color.a*255.;
                TRANSFER_SHADOW_CASTER_NORMALOFFSET(o)
                return o;
            }
            float4 frag(caster i):SV_Target{
                // Wire mesh and water should not cast opaque sheets of shade.
                clip(min(abs(i.layer-4.),abs(i.layer-40.))-.4);
                SHADOW_CASTER_FRAGMENT(i)
            }
            ENDCG
        }
    }
}
