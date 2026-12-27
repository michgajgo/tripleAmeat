Shader "TripleAmeat/Principality" {
 Properties {
    _Paving ("Asphalt",2D)="white" {}
    _Trees ("Foliage",2D)="white" {}
    _Signs ("Barrier panels",2D)="white" {}
    _WetScene ("Reflected world",2D)="black" {}
    _Wet ("Rain film",Float)=0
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
   sampler2D _Paving, _Trees, _Signs, _WetScene;
   float4x4 _WetVP;
   float _Wet,_HalfWidth,_Monaco;
   float3 _Car,_Heading,_CircuitSun,_CircuitDay;
   struct Vertex {float3 pos:POSITION; float4 col:COLOR; float3 uv:TEXCOORD0;};
   struct Output {float4 pos:SV_POSITION; float4 col:COLOR; float3 world:TEXCOORD0; float3 uv:TEXCOORD1;};
   Output vert(Vertex i) {
      Output o; o.world=TransformObjectToWorld(i.pos);
      if(i.uv.z==5) o.world.x+=.22*sin(.4*i.pos.x+_Time.y*1.7)*pow(frac(i.uv.y*.5)*2,2);
      o.pos=TransformWorldToHClip(o.world); o.col=i.col; o.uv=i.uv;
      return o;
   }
   half4 frag(Output i):SV_Target {
      int id=(int)round(i.uv.z);
      float2 uv=i.uv.xy;
      float3 ray=i.world-_WorldSpaceCameraPos;
      float d=length(ray); ray/=max(.001,d);
      float3 n=normalize(cross(ddy(i.world),ddx(i.world))+float3(0,.0000001,0));
      if(dot(n,ray)>0)n=-n;
      float3 sun=normalize(_CircuitSun);
      float3 c=pow(abs(i.col.rgb),2.2)*(.62+.48*saturate(dot(n,sun)));
      if(id==1) {
        float fine=tex2D(_Paving,uv/3.5).r;
        float dry=_Monaco*step(1480.,uv.y)*step(uv.y,1900.);
        c=(.044+.28*fine+.13*tex2D(_Paving,uv*.072).r).xxx;
        c*=.87+.13*smoothstep(.08,1.1,abs(abs(uv.x)-1.06));
        c*=1.-.43*dry;
        if(_Wet>0&&dry<.5) {
           float4 clipPos=mul(_WetVP,float4(i.world,1));
           float2 p=clipPos.xy/max(.001,clipPos.w)*.5+.5;
           #if UNITY_UV_STARTS_AT_TOP
             p.y=1.-p.y;
           #endif
           float patch=tex2D(_Paving,uv*.14).g;
           p+=float2(.006,.022)*(fine-.18)+float2(.002,.008)*(patch-.25);
           float shine=pow(1.-saturate(-dot(ray,n)),4.);
           c=lerp(c*.55,tex2D(_WetScene,saturate(p)).rgb,(.065+.33*shine)*(.42+.58*smoothstep(.035,.28,patch))*(1.-smoothstep(52.,115.,d)));
        }
        c=lerp(c,float3(.81,.82,.78),smoothstep(_HalfWidth-.19,_HalfWidth-.135,abs(uv.x)));
        float3 rel=i.world-_Car;
        float2 shadow=float2(dot(rel,_Heading),dot(rel,float3(_Heading.z,0,-_Heading.x)));
        c*=1.-.78*(1.-smoothstep(.66,1.3,length(shadow*float2(.4,.92))))*(1.-smoothstep(.11,.5,abs(rel.y)));
      } else if(id==2) {
        c=lerp(float3(.048,.115,.023),float3(.22,.33,.067),.31+tex2D(_Paving,i.world.xz*.065).r)*(.9+.13*cos(i.world.z*.66));
      } else if(id==3) {
        c=float3(.31,.235,.14)*(.73+tex2D(_Paving,i.world.xz*.57).r);
      } else if(id==4) {
        float2 v=float2(uv.x+uv.y,uv.x-uv.y)*4.;
        float2 wires=abs(frac(v)-.5);
        clip(.036-min(wires.x,wires.y)); clip(43.-d);
      } else if(id==5) {
        float4 tree=tex2D(_Trees,float2(uv.x,frac(uv.y*.5)*2));
        clip(tree.a-.45);c=tree.rgb;
      } else if(id==33) {
        float row=min(4.,floor(uv.y));
        c=tex2D(_Signs,float2(frac(uv.x),1.-(row+1.-clamp(frac(uv.y),.02,.98))*.2)).rgb;
      } else if(id==7) {
        c*=.72+.32*cos(uv.y*34.);
      } else if(id==23) {
        float2 stone=float2(uv.x*.93+floor(i.world.y*1.8)*.5,i.world.y*1.8);
        c*=.84+.36*tex2D(_Paving,stone*.28).r-.16*step(.965,max(frac(stone.x),frac(stone.y)));
      } else if(id==13) {
        c=tex2D(_Signs,float2(frac(uv.x),saturate(1.-(1.-uv.y)*1.6))).rgb;
        if(uv.y<.375)c=float3(.015,.064,.11);
      } else if(id==8||id==15||id==20) {
        float2 f=abs(frac(uv)-.5);
        float glass=(1.-smoothstep(.32,.354,f.x))*(1.-smoothstep(.32,.36,f.y));
        float gleam=.44+.34*sin(floor(uv.x)*6.7+floor(uv.y)*12.7);
        c=lerp(c,float3(.09,.21,.32)*(gleam+.52*abs(ray.y)),glass);
        c*=1.-.22*smoothstep(.42,.5,f.y);
      } else if(id==16) c*=2.1;
      else if(id==6) c=float3(.012,.079,.062);
      else if(id==50) {
        float2 ripples=i.world.xz*float2(.14,.7);
        c=lerp(float3(.01,.12,.19),float3(.16,.38,.52),tex2D(_Paving,ripples*.22+_Time.y*.025).r);
      }
      c=lerp(c,float3(.65,.76,.91),smoothstep(60.,790.,d)*.88);
      if(id!=16&&id!=35)c*=max(.13,_CircuitDay*.84);
      return half4(c,1);
   }
   ENDHLSL
  }
 }
}
