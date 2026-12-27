Shader "TripleAmeat/CircuitGrove" {
    Properties { _MainTex ("Tree atlas", 2D) = "white" {} }
    SubShader {
        Tags { "Queue"="AlphaTest" "RenderType"="TransparentCutout" }
        Cull Off
        Pass {
            Tags { "LightMode"="ForwardBase" }
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #pragma multi_compile_fog
            #include "UnityCG.cginc"
            #include "Lighting.cginc"
            sampler2D _MainTex;
            struct v2f {
                float4 pos : SV_POSITION;
                float2 uv : TEXCOORD0;
                half3 tint : COLOR0;
                UNITY_FOG_COORDS(1)
            };
            v2f vert(appdata_full v) {
                v2f o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.uv = v.texcoord.xy;
                half3 light = unity_AmbientSky.rgb * .79 + _LightColor0.rgb * .55;
                o.tint = v.color.rgb * light * (.74 + .3 * o.uv.y);
                UNITY_TRANSFER_FOG(o,o.pos);
                return o;
            }
            fixed4 frag(v2f i) : SV_Target {
                fixed4 tree = tex2D(_MainTex,i.uv);
                clip(tree.a - .42);
                fixed4 col = fixed4(tree.rgb*i.tint,1);
                UNITY_APPLY_FOG(i.fogCoord,col);
                return col;
            }
            ENDCG
        }
    }
}
