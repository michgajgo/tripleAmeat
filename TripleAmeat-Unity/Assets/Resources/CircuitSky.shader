Shader "TripleAmeat/CircuitSky" {
    SubShader {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            float3 _SunDirection, _Zenith, _Horizon, _CloudTint;
            float _Evening;
            struct sky { float4 pos:SV_POSITION; float3 ray:TEXCOORD0; };
            sky vert(float4 v:POSITION){
                sky o;o.pos=UnityObjectToClipPos(v); o.ray=v.xyz; return o;
            }
            float random2(float2 p){
                float3 a=frac(p.xyx*.1031);
                a+=dot(a,a.yzx+33.33);
                return frac((a.x+a.y)*a.z);
            }
            float noise(float2 p){
                float2 k=floor(p), f=frac(p);
                f=f*f*(3.-2.*f);
                return lerp(lerp(random2(k),random2(k+float2(1,0)),f.x),
                    lerp(random2(k+float2(0,1)),random2(k+1.),f.x),f.y);
            }
            float4 frag(sky i):SV_Target {
                float3 d=normalize(i.ray);
                float mu=saturate(dot(d,_SunDirection));
                float3 c=lerp(_Horizon,_Zenith,pow(saturate(d.y*1.65),.67));
                c+=float3(.92,.45,.18)*(.2*pow(mu,17.)+.45*pow(mu,367.)+smoothstep(.99987,.99996,mu));
                float2 p=d.xz/(max(0.,d.y)+.095)*2.18+float2(_Time.y*.014,0.);
                float f=.54*noise(p)+.27*noise(p*2.16)+.13*noise(p*4.1)+.06*noise(p*9.);
                float clouds=smoothstep(.49,.767,f)*smoothstep(.015,.145,d.y);
                float3 tint=_CloudTint+(.62-f)*.55+_Evening*.13*pow(mu,4.);
                return float4(lerp(c,tint,clouds*.83),1.);
            }
            ENDCG
        }
    }
}
