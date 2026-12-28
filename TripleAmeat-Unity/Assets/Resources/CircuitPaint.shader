Shader "TripleAmeat/CircuitPaint" {
 Properties {
    _Tint ("Tint", Color)=(1,1,1,1)
    _Shine ("Smoothness", Range(0,1))=.24
    _Metal ("Metallic", Range(0,1))=.1
 }
 SubShader {
  Tags {"RenderPipeline"="UniversalPipeline" "RenderType"="Opaque"}
  Pass {
   HLSLPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
   float4 _Tint;
   float _Shine,_Metal;
   float3 _CircuitSun,_CircuitDay;
   struct Data {float4 pos:SV_POSITION; float3 eye:TEXCOORD0; float3 normal:TEXCOORD1; float3 col:COLOR;};
   Data vert(float3 pos:POSITION,float3 normal:NORMAL,float4 color:COLOR){
     Data o; o.pos=TransformObjectToHClip(pos);
     o.eye=TransformObjectToWorld(pos)-_WorldSpaceCameraPos;
     o.normal=TransformObjectToWorldNormal(normal); o.col=color.rgb*_Tint.rgb;
     return o;
   }
   half4 frag(Data i):SV_Target{
     float3 n=normalize(i.normal),dir=normalize(i.eye),r=reflect(dir,n);
     float3 sun=normalize(_CircuitSun);
     float edge=pow(1.-saturate(-dot(dir,n)),4.);
     float3 sky=lerp(float3(.12,.10,.11),float3(.68,.82,1.),smoothstep(-.12,.4,r.y));
     float3 c=i.col*(.5+.6*saturate(dot(n,sun)));
     float spec=saturate(dot(r,sun));
     float rim=1.-smoothstep(.01,.075,abs(r.y-.045));
     c+=(sky*(_Metal+.47*edge)+(.13+.27*edge)*rim+
         pow(spec,120.)*1.48+pow(spec,21.)*.18)*_Shine;
     return half4(c*max(.19,_CircuitDay*.85),1);
   }
   ENDHLSL
  }
 }
}
