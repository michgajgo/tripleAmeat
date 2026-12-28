Shader "TripleAmeat/DriverView" {
 Properties {
    _Cloth ("Print",2D)="white" {}
    _Dye ("Finish",Vector)=(1,1,1,0)
    _Tiling ("Tiling",Vector)=(1,1,0,0)
    _Panel ("Display",Float)=0
 }
 SubShader {
  Tags {"RenderPipeline"="UniversalPipeline" "RenderType"="Opaque"}
  Pass {
   Cull Off
   HLSLPROGRAM
   #pragma vertex vert
   #pragma fragment frag
   #pragma target 3.5
   #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
   sampler2D _Cloth;
   float4 _Dye, _Tiling, _Data, _Power;
   float _Panel,_Lap;
   float3 _CircuitSun,_CircuitDay;
   struct Data {float4 pos:SV_POSITION; float3 eye:TEXCOORD0; float3 norm:TEXCOORD1; float2 uv:TEXCOORD2;};
   Data vert(float3 p:POSITION,float3 n:NORMAL,float2 uv:TEXCOORD0){
     Data o; o.pos=TransformObjectToHClip(p);
     o.eye=TransformObjectToWorld(p)-_WorldSpaceCameraPos;
     o.norm=TransformObjectToWorldNormal(n);o.uv=uv*_Tiling.xy;
     return o;
   }
   float digit(float2 uv,int number) {
     const int mask[10]={63,6,91,79,102,109,125,7,127,111};
     float2 a=abs(uv);
     int bit=(a.y>.5?1:64);
     float bar=abs(a.y-round(a.y));
     if(abs(a.x-.48)<bar){
       bit=uv.x>0?(uv.y>0?2:4):(uv.y>0?32:16);
       bar=abs(a.x-.48);
     }
     if(a.x>.57||a.y>1.09||(mask[clamp(number,0,9)]&bit)==0)return 0;
     return 1-smoothstep(.064,.138,bar);
   }
   half4 frag(Data i):SV_Target{
     float2 p=i.uv;
     if(_Panel>.5){
       float3 c=float3(.003,.006,.016);
       int speed=(int)_Data.x;
       float led=step(.87,p.y)*step(p.y,.94)*step(.07,p.x)*step(p.x,.93);
       float slot=(p.x-.07)*14;
       c+=led*step(.12,frac(slot))*lerp(float3(.03,.04,.05),
          slot<4?float3(.07,2,.32):slot<9?float3(2,.08,.01):float3(.01,.39,2),step(slot,_Data.z*12.2));
       c+=digit((p-float2(.5,.52))*float2(8.8,4.1),(int)_Data.y);
       for(int k=0;k<3;k++){
          c+=digit((p-float2(.099+.092*k,.55))*float2(14,7),(speed/(k==0?100:k==1?10:1))%10);
       }
       int timer=(int)(_Lap*10);
       for(int j=0;j<4;j++){
          c+=float3(.43,.92,.97)*digit((p-float2(.665+.08*j,.55))*float2(16,8),
            (timer/(j==0?1000:j==1?100:j==2?10:1))%10);
       }
       c+=step(length((p-float2(.866,.41))*float2(1.58,1)),.022);
       if(p.y>.085&&p.y<.175&&abs(p.x-.5)<.43){
         float3 strip=_Power.z>.5?float3(.1,.96,.42):_Data.w>.5?float3(.01,.38,1):float3(.98,.54,.015);
         c+=strip*lerp(.06,1.,step(p.x,.07+.86*_Power.x));
       }
       if(_Power.y>.5&&p.y>.75&&p.y<.81&&abs(p.x-.5)<.14)c+=float3(.05,1,.34);
       return half4(c,1);
     }
     float4 print=tex2D(_Cloth,p);
     clip(print.a-.38);
     float3 n=SafeNormalize(i.norm),dir=SafeNormalize(i.eye);
     if(dot(dir,n)>0)n=-n;
     float3 r=reflect(dir,n);
     float edge=pow(1.-saturate(-dot(n,dir)),4.);
     float3 c=print.rgb*_Dye.rgb*(.59+.5*saturate(dot(n,_CircuitSun)));
     float gloss=.036+.43*_Dye.w;
     c+=float3(.52,.66,.85)*gloss*(.1+edge)*smoothstep(-.07,.25,r.y);
     c+=gloss*(.22+.78*edge)*pow(saturate(dot(r,_CircuitSun)),82.);
     // Reflective trim must stay in display range. Only the active LEDs
     // above can feed HDR bloom, including when the driver turns the wheel.
     return half4(saturate(c*max(.25,_CircuitDay)),1);
   }
   ENDHLSL
  }
 }
}
