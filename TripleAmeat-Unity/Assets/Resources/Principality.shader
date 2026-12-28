Shader "TripleAmeat/Principality" {
 Properties {
    _Asphalt ("Race surface",2D)="white" {}
    _Lawn ("Grass",2D)="white" {}
    _Gravel ("Trap",2D)="white" {}
    _Plaster ("Plaster",2D)="white" {}
    _PitLane ("Apron",2D)="white" {}
    _Paving ("Asphalt",2D)="white" {}
    _Trees ("Foliage",2D)="white" {}
    _Signs ("Barrier panels",2D)="white" {}
    _Supporters ("Fans",2D)="white" {}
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
   sampler2D _Asphalt, _Lawn, _Gravel, _Plaster, _PitLane;
   sampler2D _Paving, _Trees, _Signs, _WetScene, _Supporters;
   float4x4 _WetVP;
   float _Wet,_HalfWidth,_Monaco;
   float3 _Car,_Heading,_CircuitSun,_CircuitDay;
   struct Vertex {float3 pos:POSITION; float4 col:COLOR; float3 uv:TEXCOORD0;};
   struct Output {float4 pos:SV_POSITION; float4 col:COLOR; float3 world:TEXCOORD0; float3 uv:TEXCOORD1;};
   Output vert(Vertex i) {
      Output o; o.world=TransformObjectToWorld(i.pos);
      if(i.uv.z==5) o.world.x+=.22*sin(.4*i.pos.x+_Time.y*1.7)*pow(frac(i.uv.y*.5)*2,2);
      if(i.uv.z==36) {
          float f=i.uv.x*8.-_Time.y*5.-.22*i.pos.z;
          o.world.x+=i.uv.x*.18*sin(f+i.uv.y*.53);
          o.world.y+=.067*i.uv.x*cos(.79*f-i.uv.y);
      }
      if(i.uv.z==51){
          float top=smoothstep(.16,.45,frac(i.uv.y*2.));
          float phase=dot(i.pos.xz,float2(.61,1.3))+i.pos.y*4.;
          float reaction=1.-smoothstep(22.,85.,distance(i.pos,_Car));
          o.world.y+=top*reaction*sin(phase+_Time.y*4.7)*.043;
      }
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
        float stone=tex2D(_Asphalt,uv/4.35).r;
        c*=.74+1.84*stone;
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
      } else if(id==10) {
        c*=.63+5.2*tex2D(_PitLane,uv/5.).r;
      } else if(id==2) {
        c=lerp(float3(.048,.115,.023),float3(.22,.33,.067),.31+tex2D(_Paving,i.world.xz*.065).r)*(.9+.13*cos(i.world.z*.66));
        c*=.48+3.86*tex2D(_Lawn,uv/6.).g;
      } else if(id==3) {
        c=tex2D(_Gravel,uv/5.).rgb*float3(1.,1.21,1.5)*(.81+.43*tex2D(_Paving,i.world.xz*.57).r);
      } else if(id==4) {
        float2 v=float2(uv.x+uv.y,uv.x-uv.y)*4.;
        float2 wires=abs(frac(v)-.5);
        clip(.036-min(wires.x,wires.y)); clip(43.-d);
      } else if(id==5) {
        float4 tree=tex2D(_Trees,float2(uv.x,frac(uv.y*.5)*2));
        clip(tree.a-.45);c=tree.rgb;
      } else if(id==11) {
        float2 lens=frac(uv*float2(5,2))-.5;
        c=lerp(float3(.14,.005,.006),float3(.009,.011,.015),smoothstep(.32,.39,length(lens)));
        c+=.13*(1-smoothstep(.012,.032,abs(length(lens)-.405)));
      } else if(id==26) {
        // Recessed timing display and its aluminium bezel.
        float2 face=frac(uv*float2(4.,1.));
        float rim=step(.467,max(abs(face.x-.5),abs(face.y-.5)));
        c=lerp(float3(.008,.021,.025),float3(.105,.13,.16),rim);
        if(uv.x<.25){
          float2 dial=face-.5;
          c+=.78*(1-smoothstep(.29,.32,length(dial)));
          c*=1-.97*step(abs(dial.x+.02),.016)*step(0.,dial.y);
          c*=1-.97*step(abs(dial.y+dial.x*.53),.015)*step(0.,dial.x)*step(dial.x,.18);
        }else{
          float tick=step(.46,face.y)*step(face.y,.57)*step(.11,face.x)*step(face.x,.89);
          c+=float3(.9,.32,.02)*tick;
        }
      } else if(id==51) {
        float4 fan=tex2D(_Supporters,uv);
        clip(fan.a-.38);
        c=fan.rgb*i.col.rgb*(.83+.22*abs(dot(n,sun)));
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
        c*=.82+.91*tex2D(_Plaster,uv*.62).r;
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
