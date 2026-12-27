Shader "TripleAmeat/Contact" {
    SubShader {
        Tags {"Queue"="Transparent" "RenderType"="Transparent"}
        Blend SrcAlpha OneMinusSrcAlpha
        ZWrite Off
        Offset -1,-1
        Pass {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            struct Result {float4 pos:SV_POSITION; float2 local:TEXCOORD0;};
            Result vert(float4 v:POSITION){
                Result o;o.pos=UnityObjectToClipPos(v);o.local=v.xz;return o;
            }
            float4 frag(Result i):SV_Target{
                float2 p=abs(i.local);
                float body=1.-smoothstep(.1,.78,length(max(p-float2(.38,1.47),0.)));
                float tyre=1.-smoothstep(.065,.43,length(p-float2(.825,1.79)));
                return float4(.025,.027,.04,.58*max(body,tyre));
            }
            ENDCG
        }
    }
}
