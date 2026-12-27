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
                col += _Sun.rgb * (smoothstep(.99985, .99995, s) + .22 * pow(s, 90));
                return fixed4(col, 1);
            }
            ENDCG
        }
    }
}
