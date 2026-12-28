Shader "TripleAmeat/CircuitSky" {
    Properties {
        _Ember ("Horizon", Color) = (.77,.85,.93,1)
        _Glow ("Low sky", Color) = (.62,.77,.93,1)
        _Veil ("Middle sky", Color) = (.42,.63,.89,1)
        _Zenith ("Zenith", Color) = (.17,.38,.74,1)
        _Far ("Horizon away from the sun", Color) = (.72,.82,.92,1)
        _Sun ("Sun colour", Color) = (1,.95,.9,1)
        _SunDir ("Sun direction", Vector) = (0,1,0,0)
    }
    SubShader {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off
        ZWrite Off
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            fixed4 _Ember, _Glow, _Veil, _Zenith, _Far, _Sun;
            float4 _SunDir;
            struct v2f { float4 pos : SV_POSITION; float3 dir : TEXCOORD0; };
            v2f vert(appdata_base v) {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.dir = v.vertex.xyz;
                return o;
            }
            float cell(float2 p){
                float3 w=frac(p.xyx*.1031);
                w+=dot(w,w.yzx+33.33);
                return frac((w.x+w.y)*w.z);
            }
            float density(float2 p){
                float2 i=floor(p),f=frac(p);
                f=f*f*(3.-2.*f);
                return lerp(lerp(cell(i),cell(i+float2(1,0)),f.x),
                    lerp(cell(i+float2(0,1)),cell(i+1.),f.x),f.y);
            }
            float billows(float2 p){
                float sum=0,weight=.55;
                [unroll] for(int stepIndex=0;stepIndex<4;stepIndex++){
                    sum+=weight*density(p);
                    p=mul(float2x2(.82,.57,-.57,.82),p)*2.17+3.5;
                    weight*=.5;
                }
                return sum;
            }
            fixed4 frag(v2f i) : SV_Target {
                float3 dir = normalize(i.dir);
                float h = dir.y;
                float toward = max(0, dot(normalize(dir.xz + 1e-5), normalize(_SunDir.xz + 1e-5)));
                float side = toward * toward;
                float3 low = lerp(_Ember.rgb, _Glow.rgb, smoothstep(0, .115, h));
                float3 col = lerp(_Far.rgb, low, .12 + .88 * side);
                col = lerp(col, _Veil.rgb, smoothstep(.05, lerp(.24, .40, side), h));
                col = lerp(col, _Zenith.rgb, smoothstep(.16, .72, h));
                float s = max(0, dot(dir, _SunDir.xyz));
                col += _Sun.rgb * (smoothstep(.99985,.99995,s)+.34*pow(s,90)+.14*pow(s,8));
                if(h>.006){
                    float2 p=dir.xz/(h+.11)+_WorldSpaceCameraPos.xz/520.-_Time.y*float2(.007,.002);
                    float field=billows(p*1.45);
                    float wisps=density(p*float2(3.4,19.7)+field*3.);
                    float cover=smoothstep(.51,.75,field+.12*(wisps-.5))*smoothstep(.014,.15,h);
                    float incident=density(p*1.45+_SunDir.xz*.15);
                    float relief=saturate(.56+(field-incident)*.93+.24*wisps-.46*cover);
                    float3 bank=lerp(_Veil.rgb*.63,_Ember.rgb+.18*_Sun.rgb,relief);
                    bank+=_Sun.rgb*(1.-cover)*pow(s,7.)*.64;
                    col=lerp(col,bank,cover);
                }
                return fixed4(col, 1);
            }
            ENDCG
        }
    }
}
