Shader "TripleAmeat/CircuitPaint" {
    Properties {
        _Tint ("Tint", Color) = (1,1,1,1)
        _Shine ("Smoothness", Range(0,1)) = .24
        _Metal ("Metallic", Range(0,1)) = .1
    }
    SubShader {
        Tags { "RenderType"="Opaque" }
        CGPROGRAM
        #pragma surface surf Standard fullforwardshadows
        #pragma target 3.0
        struct Input { float4 color : COLOR; };
        fixed4 _Tint;
        half _Shine, _Metal;
        void surf(Input IN, inout SurfaceOutputStandard o) {
            o.Albedo = IN.color.rgb * _Tint.rgb;
            o.Smoothness = _Shine;
            o.Metallic = _Metal;
            o.Alpha = 1;
        }
        ENDCG
    }
    FallBack "Diffuse"
}
