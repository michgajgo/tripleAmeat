import {trackDetail} from './track-detail.js'
import {harbourBank,fairmontGarden,yachtClub} from './port-hercule.js'
import {windVertex,palm} from './foliage.js'
import {grove as plantRow,plantBeside,nearStreetTree,farNature,bankCrest} from './nature.js'
import {terrainGrid,marinaLand,pitExcavation} from './verge.js'
import {laSource} from './spa-infield.js'
import {advertising,partnerRows} from './advertising.js'
import {trackVehicles} from './track-vehicles.js'
import {wetReflection} from './wet-reflection.js'
import {paintBanners,pitDisplay,timingStructures} from './circuit-timekeeping.js'
import {landmarkLot,precinct,tunnelFans,broadcastTower} from './circuit-architecture.js'
import {makeDistrict,occupiedByBuilding} from './buildings/index.js'
import {circuit,suzuka,monaco,yas,silverstone} from './circuit.js'
import {infieldStand,silverstoneScenery} from './silverstone-scenery.js'
import {monacoDetails,reservedLot} from './monaco-scenery.js'
import {piscineBridge as crossing} from './track.js'
import {waterField} from './water.js'
import {surfaces,surfaceUniforms} from './surfaces.js'
import {makeSea} from './sea.js'
import * as T from 'three'
import {snowField,stations,lanes} from './snow-field.js'
import {cloudUniforms,cloudPattern} from './clouds.js'
import {at as roadPoint,inGallery,pitLimitKmh,onDeck,byOverpass,overpass,chunkCount,apronEnd,trackside as at, steeringCurve, wrap, length, runoff, nearRoad, pitStart, pitBox, pitEntry, pitWall, pitWallEnd, pitWallStart, pitX, pitOuter, timingLine, drsZones, WIDEN, roadHalf, barrierX, lampSpacing, lampX, lampHeight,pitDip} from './track.js'

const W=WIDEN,EDGE=roadHalf,RAIL=barrierX

function signs(){
  const c=document.createElement('canvas');c.width=2048;c.height=1024
  const ctx=c.getContext('2d')
  const board=ctx.createLinearGradient(0,0,0,256)
  board.addColorStop(0,'#272f3b');board.addColorStop(1,'#0c101a');ctx.fillStyle=board;ctx.fillRect(0,0,2048,1024)
  ctx.fillStyle='#fdfdfd';ctx.textAlign='center';ctx.font='italic 900 118px Arial, sans-serif'
  ctx.fillText(silverstone?'SILVERSTONE':suzuka?'SUZUKA CIRCUIT':yas?'YAS MARINA CIRCUIT':monaco?'CIRCUIT DE MONACO':'SPA-FRANCORCHAMPS',1024,171,1430)
  ctx.save();ctx.transform(1,0,-.38,1,0,0)
  for(const x of [100,1835])for(let j=0;j<3;j++){
    ctx.fillStyle=(silverstone?['#102350','#fff','#e01a35']:suzuka?['#fff','#da163c','#fff']:yas?['#00cdd2','#fff','#00a1b4']:monaco?['#f31c36','#ffffff','#f31c36']:['#545967','#ffcd26','#f31c36'])[j];ctx.fillRect(x+62*j,40,53,176)
  }
  ctx.restore()
  ctx.fillStyle='#e92031';ctx.fillRect(0,244,2048,12)
  paintBanners(ctx)
  ctx.fillStyle='#fff';ctx.fillRect(0,512,2048,256);ctx.fillStyle='#131820';ctx.font='bold 168px Arial'
  ;['150','100','50','DRS'].forEach((s,i)=>ctx.fillText(s,256+512*i,703))
  ctx.fillStyle='#aeb6be';ctx.fillRect(0,768,2048,256)
  for(let i=0;i<8;i++){
    let x=i*256;ctx.fillStyle='#222834';ctx.fillRect(x+13,790,230,230)
    ctx.fillStyle='#d7dce0';ctx.font='bold 25px Arial';ctx.fillText(String(i+1).padStart(2,'0'),x+128,819)
    const grad=ctx.createLinearGradient(0,821,0,1024);grad.addColorStop(0,'#727a81');grad.addColorStop(1,'#222634');ctx.fillStyle=grad;ctx.fillRect(x+20,828,216,196)
    ctx.fillStyle='#242830';for(let y=830;y<1024;y+=9)ctx.fillRect(x+20,y,216,2)
  }
  const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.wrapS=T.RepeatWrapping;t.anisotropy=4;return t
}

// Five sponsor rows (tools/sponsors.mjs) over the circuit, pit and garage rows,
// shared by the bridge fascias and track walls.
function boards(sponsors,anisotropy){
  const c=document.createElement('canvas');c.width=2048;c.height=2048
  const g=c.getContext('2d')
  const poly=(color,...pts)=>{
    g.fillStyle=color;g.beginPath();g.moveTo(...pts[0]);for(let i=1;i<pts.length;i++)g.lineTo(...pts[i]);g.closePath();g.fill()
  }
  function type(text,x,y,size,ink,width,lean=false){
    g.fillStyle=ink;g.font=`${lean?'italic ':''}900 ${size}px Arial, sans-serif`;g.textAlign='center';g.fillText(text,x,y,width)
  }
  const navy='#102349',ice='#fbfcff',red='#ec1933',sun='#ffce19'
  const bg=[navy,'#131923','#121925']
  if(sponsors)g.drawImage(sponsors,0,0,2048,1280)
  partnerRows(g,!!sponsors)
  for(let i=0;i<8;i++){
    g.save();g.translate(0,i*256)
    if(i>=5){g.fillStyle=bg[i-5];g.fillRect(0,0,2048,256)}
    if(i===5){
      type(silverstone?'GBR':suzuka?'JPN':yas?'YAS':monaco?'MC':'SPA',554,198,215,ice,532,true);type(silverstone?'SILVERSTONE':suzuka?'SUZUKA':yas?'ABU DHABI':monaco?'MONTE CARLO':'FRANCORCHAMPS',1342,172,101,ice,1030,true)
      for(let j=0;j<3;j++){
        const x=61+j*65;poly((silverstone?[navy,ice,red]:yas||suzuka?[ice,red,ice]:monaco?[red,ice,red]:['#07090b',sun,red])[j],[x,213],[x+81,42],[x+133,42],[x+52,213])
      }
    }else if(i===6){
      type('PIT',187,195,171,ice,328);type('EXIT',1352,189,147,ice,371)
      for(const x of [375,586])poly(sun,[x,30],[x+80,30],[x+174,127],[x+80,226],[x,226],[x+88,127])
      for(const x of [1592,1800])poly(sun,[x+174,30],[x+94,30],[x,127],[x+94,226],[x+174,226],[x+86,127])
      g.fillStyle=ice;g.beginPath();g.arc(936,128,92,0,Math.PI*2);g.fill();g.strokeStyle=red;g.lineWidth=20;g.stroke();type(String(pitLimitKmh),935,160,90,'#101724',151)
    }else if(i===7){
      for(let j=0;j<8;j++){
        const x=256*j
        g.fillStyle=j%2?ice:'#111924';g.fillRect(x,0,256,256)
        type(String(j+1).padStart(2,'0'),x+128,188,169,j%2?'#111924':ice,228)
        g.fillStyle=red;g.fillRect(x,0,256,15)
      }
    }
    const ramp=g.createLinearGradient(0,0,0,256)
    ramp.addColorStop(0,'#1013223b');ramp.addColorStop(.22,'#ffffff03');ramp.addColorStop(1,'#0b0e191f')
    g.fillStyle=ramp;g.fillRect(0,0,2048,256);g.restore()
  }
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=T.RepeatWrapping;texture.anisotropy=anisotropy;return texture
}

// One source, compiled once per family: GROUND for road, grass, gravel, kerbs
// and pit lane, CUTOUT for trees and wire, neither for everything built. Each
// program only carries its own branches, and cut-outs drop their holes before
// any other work. UVs for roads and grass use metres, not chunk indices.
const vert=`
#ifndef CUTOUT
#include <shadowmap_pars_vertex>
#endif
attribute vec3 tint;
attribute float layer;
varying vec3 world, tone;
varying vec2 coord;
varying float kind,vShade,vSun;
uniform float sunPower;
${cloudPattern}
${windVertex}
void main(){world=windShift(position,layer,uv); tone=tint; coord=uv; kind=layer;
  if(layer==5.)coord.y=mod(uv.y,2.);
  // Use the darker margin of the frond for the leaflets. Shared vertices
  // keep exactly the same wind phase at both ends of the fan.
  if(layer==34.&&uv.x>0.&&uv.x<1.&&tint.g<.47)coord.y+=.25;
  vShade=cloudShade(position.xz);vSun=sunPower*(1.-.86*vShade);
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(CUTOUT)
    vDirectionalShadowCoord[0]=directionalShadowMatrix[0]*vec4(world+vec3(0.,.025,0.),1.);
  #endif
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.0);}`
const frag=`
#include <common>
#include <packing>
#ifndef CUTOUT
#include <shadowmap_pars_fragment>
#endif
uniform vec3 detailMaps;
uniform sampler2D racingLine,asphalt,grass,sand,trees,labels,media,aggregate,concrete,pitSurface,liveTiming;
uniform vec3 marshalLight;
uniform float haze,gridLights,gridGreen,coverage,wet,rainFog,lightLevel,uTime,uRain,uLamp,lean,cloudDim;
uniform float exitLight;
// Direct sun left after the clouds. Every highlight below follows it.
varying float vShade,vSun;
#define sunPower vSun
uniform vec3 winter;
uniform sampler2D ruts;
uniform vec3 sunDir,fogColor,skyTint;
uniform float mirrorPass,mirrorOn;
uniform mat4 reflectionMatrix;
uniform sampler2D reflectedScene;
varying vec3 world, tone;
varying vec2 coord;
varying float kind;
${surfaceUniforms}
${waterField}
#if !defined(GROUND) && !defined(CUTOUT)
${surfaces}
#endif
#ifdef GROUND
float ripples(vec2 p,float t){
  float total=0.;
  for(int i=0;i<2;i++){
    float fi=float(i);
    vec2 g=(p+fi*4.1)*(1.68+fi*.83);
    vec2 id=floor(g),f=fract(g)-.5;
    float h=hash21(id+2.3+fi*11.);
    vec2 c=(vec2(hash21(id+6.1),hash21(id+9.7))-.5)*.42;
    float phase=fract(t*(.65+.55*h)+h*13.);
    float d=length(f-c);
    float front=abs(d-phase*.31);
    total+=(1.-smoothstep(.002,.035,front))*(1.-phase)*(.44+.56*h);
  }
  return total;
}
float splashes(vec2 p,float t){
  float total=0.;
  for(int i=0;i<2;i++){
    float fi=float(i);
    vec2 g=(p+fi*13.7)*(1.9+fi*1.15);
    vec2 id=floor(g),f=fract(g)-.5;
    float h=hash21(id+fi*5.3);
    float phase=fract(t*(1.15+h*.9)+h*17.);
    vec2 c=(vec2(hash21(id+1.7),hash21(id+8.3))-.5)*.66;
    float d=length(f-c);
    float life=(1.-smoothstep(0.,.32,phase))*smoothstep(0.,.04,phase);
    float rad=.025+.19*phase;
    float core=1.-smoothstep(rad*.35,rad,d);
    float ring=smoothstep(rad*.6,rad*.85,d)*(1.-smoothstep(rad*.9,rad*1.12,d));
    total+=(core+ring*.8)*life;
  }
  return total;
}
#endif
void main(){
  vec3 eye=world-cameraPosition; float dist=length(eye); vec3 dir=normalize(eye);
  // Palette, noise fields and lamp footprints are authored in display
  // units. Keep sampled colour in linear space until the final lighting mix.
  vec3 albedo=vec3(1.);
  vec3 col=tone; vec2 p=coord; float sun=max(0.,dot(dir,sunDir));
  int id=int(kind+.5);float alpha=1.;
  #ifdef CUTOUT
  // Alpha first. Nothing else is worth computing for a hole.
  if(mirrorPass>.5&&world.y<cameraPosition.y)discard;
  if(id==5){
    vec4 t=texture2D(trees,p);if(t.a<.4)discard;
    float canopy=smoothstep(.18,.82,p.y);
    float transmission=sunPower*sun*sun*canopy;
    // Break up repeated crowns with large-scale cool/warm variation and
    // boost transmission only on the sun-facing leaf edges.
    float patchTone=noise2(world.xz*.047+world.y*.02);
    albedo=t.rgb*mix(vec3(.79,.87,1.05),vec3(1.19,1.05,.76),patchTone);
    albedo+=skyTint*transmission*vec3(.074,.046,.009)*(1.-smoothstep(.4,.98,t.a));
    col*=(.54+.61*p.y)*(.88+.23*noise2(world.xz*.38+world.y*.18));
    float edgeLight=smoothstep(.4,.84,t.a);
    if(coverage>.5)alpha=smoothstep(.23,.78,t.a);
    col*=vec3(1.)+transmission*vec3(.63,.56,.13)*(1.6-.6*edgeLight);
    col*=mix(vec3(.81,.87,.95),vec3(1.04,1.03,.94),canopy);
  }else{
    // Pinned tension wire, tightened against the uprights every four metres.
    float slack=fract(p.x*.25);
    float y=p.y+.086*slack*(1.-slack);
    vec2 lattice=vec2(p.x+y,p.x-y)*4.2;
    vec2 wire=abs(fract(lattice)-.5);
    vec2 footprint=clamp(fwidth(lattice),.002,1.);
    // Integrate each wire over the footprint of this pixel. At distance
    // the diamond mesh resolves to a faint steady veil, never a dotted line.
    vec2 extent=.5*footprint;
    vec2 area=(min(wire+extent,.021)-max(wire-extent,-.021))/footprint;
    area=mix(max(area,vec2(0.)),vec2(.042),smoothstep(.28,.75,footprint));
    alpha=(area.x+area.y-area.x*area.y)*(1.-smoothstep(28.,94.,dist));
    if(alpha<.014)discard;
    float aa=max(footprint.x,footprint.y)*.54;
    float bar=min(wire.x,wire.y);
    float braid=sin((lattice.x+lattice.y)*3.14159);
    float gleam=(1.-smoothstep(.03,.24,aa))*clamp(1.-bar*37.,0.,1.);
    col=mix(col,vec3(.4,.47,.55),smoothstep(5.,37.,dist))+(vec3(.21,.23,.245)+skyTint*sun*sun*.4)*gleam*(.62+.38*braid);
  }
  #else
  #ifdef CLIP
  if(mirrorPass>.5&&(id==0||world.y<cameraPosition.y))discard;
  #endif
  float range=dist+lean*400.;
  // Face normal and the direction in which U grows, both from derivatives.
  vec3 dx=dFdx(world),dy=dFdy(world);
  vec3 face=normalize(cross(dx,dy)+vec3(0.,1e-9,0.));
  if(dot(face,dir)>0.)face=-face;
  #ifndef GROUND
  vec3 along=abs(face.y)>.98?vec3(1.,0.,0.):normalize(cross(vec3(0.,1.,0.),face));
  if(dot(dx,along)*dFdx(p.x)+dot(dy,along)*dFdy(p.x)<0.)along=-along;
  #endif
  #endif
  float exposed=1.,tracks=0.;
  #ifdef GROUND
    exposed=${suzuka?'smoothstep(11.,15.,abs(p.y-2321.5+.70*p.x))':silverstone?'smoothstep(3.,6.,min(abs(p.y-1320.5),abs(p.y-4212.5)))':monaco?`(1.-clamp(min(p.y-1474.,1906.-p.y)/6.,0.,1.))*smoothstep(1.6,3.,abs(p.y-${crossing}.))`:yas?'smoothstep(9.,13.,abs(p.y-4221.))':'1.'};
  float localWet=wet;
  ${yas?`if(id==10&&p.x>=9.13&&p.x<=20.3&&(p.y>5234.||p.y<3.)){float station=p.y>5234.?p.y-5281.:p.y;exposed*=1.-clamp(min(station+47.,3.-station)/4.,0.,1.);}`:''}
  if(id==1){
    vec4 prints=texture2D(ruts,vec2(p.x/16.+.5,p.y/${length}.0));
    localWet*=1.-.58*prints.g;
    col*=1.-(.24*prints.b+.42*prints.a)*(1.-smoothstep(45.,165.,dist));
    float tex=texture2D(asphalt,p/13.2).r;
    float grit=texture2D(asphalt,p/2.1).r;
    vec2 plan=texture2D(racingLine,vec2(p.y/${length.toFixed(1)},.5)).rg;
    float lane=p.x-(plan.x-.5)*12.;
    float dx=abs(abs(lane)-.82);
    float rubber=smoothstep(.06,1.47,dx);
    tracks=1.-smoothstep(.15,1.08,dx);
    float streak=texture2D(asphalt,vec2(lane*.81,p.y*.008)).r;
    float marbles=smoothstep(${(EDGE-2.37).toFixed(2)},${(EDGE-.02).toFixed(2)},abs(p.x));
    col*=(.64*tex+.68*grit)*mix(.78,1.,rubber)*(.79+.64*streak);
    // Paired braking traces follow the minimum-curvature path. Patch
    // dimensions in metres stay continuous at every chunk boundary.
    float brakeMark=(1.-smoothstep(.09,.26,dx))*plan.y;
    col*=1.-brakeMark*(.12+.23*streak);
    if(lean<.5&&dist<95.){
      float close=1.-smoothstep(40.,95.,dist);
      vec2 tile=(p+vec2(.019*grit,.044*tex))/vec2(3.12,13.8);
      vec2 edge=abs(fract(tile)-.5);
      float idPatch=hash21(floor(tile));
      float seam=max(edge.x*2.1,edge.y*2.43);
      float aa=max(.007,fwidth(seam));
      float resurfaced=(1.-smoothstep(.88-aa,.88+aa,seam))*step(.8,idPatch);
      col*=1.-close*resurfaced*(.056+smoothstep(.83,.88,seam)*.065);
      col*=1.+.095*close*(noise2(p*vec2(.3,.061))-.5);
      float split=abs(fract((p.x+.065*noise2(p*.88)+.012*grit)*.39)-.5);
      col*=1.-.23*close*(1.-smoothstep(.001,.005+fwidth(split),split))*smoothstep(.48,.7,tex);
    }
    // XY normal and roughness share a single filtered sample. Fade the
    // aggregate at grazing distances rather than shimmering at high speed.
    if(lean<.5&&dist<48.){
      vec3 chip=texture2D(aggregate,p*.215).rgb;
      float detail=(1.-smoothstep(9.,48.,dist))*(1.-wet*.58);
      vec3 micro=texture2D(aggregate,p.yx*vec2(.39,.72)).rgb;
      chip=mix(chip,micro,.34);
      float relief=dot(chip.rg-.5,sunDir.xz);
      float pores=texture2D(asphalt,p*.95).r;
      col*=1.+detail*(.46*(pores-.44)-.085*tracks*streak);
      col+=.042*detail*smoothstep(.66,.82,pores)*sunPower;
      col*=1.+detail*(relief*.91*sunPower+(chip.b-.77)*.52);
      vec3 grainNormal=normalize(vec3((chip.r-.5)*.32,1.,(chip.g-.5)*.32));
      float polish=clamp((1.-rubber)*.22+(1.-chip.b)*.63+.36*wet,.0,1.);
      float glint=pow(max(0.,dot(reflect(dir,grainNormal),sunDir)),mix(12.,34.,polish));
      col+=vec3(.11,.115,.124)*glint*sunPower*detail*polish;
    }
    // Fine stones in the mobile material use the already filtered grit.
    float groundView=pow(1.-abs(dir.y),4.);
    col*=1.+(grit-.46)*.19*(1.-smoothstep(8.,37.,dist));
    col+=mix(vec3(.049,.061,.082),skyTint*.21,sun*sun*sunPower)*groundView*(.91+.18*streak);
    col-=.145*marbles*smoothstep(.36,.56,grit);
    col*=mix(1.,.59,localWet*exposed);
    ${monaco?`if(dist<38.&&(p.y<1472.||p.y>1908.)){
      float block=floor(p.y/61.);
      vec2 lid=vec2(p.x-(mod(block,2.)-.5)*6.7,mod(p.y,61.)-21.);
      float r=length(lid),edge=clamp(fwidth(r),.001,.055);
      if(r<.47){
        float pattern=smoothstep(.32,.49,max(abs(fract((lid.x+lid.y)*16.)-.5),abs(fract((lid.x-lid.y)*16.)-.5)));
        float rim=smoothstep(.303,.315,r)-smoothstep(.338,.352,r);
        vec3 steel=vec3(.28,.295,.30)+rim*.22+pattern*.095*(1.-smoothstep(.009,.039,edge));
        col=mix(col,steel*(.8+.24*wet),1.-smoothstep(.36-edge,.36+edge,r));
      }
    }`:''}
    if(abs(p.x)>${(EDGE-.19).toFixed(2)}) col=vec3(.99,.99,.98)*tone*(.89+grit*.48)*(1.-.25*wet);
  } else if(id==2){
    vec3 mowing=mix(vec3(1.),vec3(.61,1.49,1.),detailMaps.x);
    // Bent blades, mown strips and irregular patches of lighter dry grass.
    float meadow=noise2(world.xz*.17);
    float stripe=sin(p.y*.63+.21*meadow);
    albedo=mowing*texture2D(grass,p/6.+.12*meadow).rgb;
    col*=1.07+.083*stripe+.19*meadow;
    col*=mix(vec3(.88,.93,.84),vec3(1.06,.91,.72),meadow);
    // Broad worn areas and clumps break up the lawn at every distance.
    col*=.84+.3*noise2(world.xz*.043+3.)+.09*(noise2(world.xz*.71)-.5);
    if(lean<.5&&dist<44.){
      float fade=1.-smoothstep(8.,44.,dist);
      vec3 blade=mowing*texture2D(grass,vec2(p.x*.91+p.y*.24,p.y*.42)).rgb;
      albedo=mix(albedo,blade,.38*fade);
      float cut=texture2D(aggregate,world.xz*vec2(.66,.24)).g;
      col*=1.+(cut-.5)*fade*(.72+.29*sunPower);
    }
  } else if(id==3){
    albedo=texture2D(sand,p/5.).rgb;
    float rake=sin(p.x*24.+noise2(p*.65)*2.);
    col*=.96+.075*noise2(world.xz*.38)+.065*rake*(1.-smoothstep(10.,35.,dist));
    if(lean<.5&&dist<36.){
      vec3 chips=texture2D(aggregate,world.xz*.157).rgb;
      float fade=1.-smoothstep(6.,36.,dist);
      float facets=dot(chips.rg-.5,sunDir.xz)*1.18+(chips.b-.71)*.65;
      albedo=mix(albedo,texture2D(sand,p.yx*.49).rgb,.31*fade);
      col*=1.+fade*facets*(.54+.46*sunPower);
    }
  }
  else if(id==9){
    float grit=texture2D(asphalt,p*.38).r;
    col*=.86+.3*grit;
    if(abs(p.x)>${EDGE.toFixed(3)}&&abs(p.x)<${(EDGE+1.13).toFixed(3)}&&dist<38.){
      float chip=noise2(p*vec2(31.,19.))*.46+grit;
      float wear=smoothstep(.753,.86,chip)*(1.-smoothstep(9.,38.,dist));
      col=mix(col,vec3(.41,.396,.373),wear*.83);
    }
  }
  else if(id==10){col*=.72+.07*detailMaps.z+.7*texture2D(pitSurface,p/5.).r;}
  {
    vec2 pebble=floor(world.xz*57.);
    vec3 n=fract(vec3(pebble.xyx)*.1031);
    n+=dot(n,n.yzx+33.33);
    float grain=fract((n.x+n.y)*n.z);
    col+=(grain-.52)*.099*(1.-smoothstep(.36,1.4,length(fwidth(world.xz))*57.));
  }
  #elif !defined(CUTOUT)
  if(id==6){albedo=texture2D(labels,p).rgb;}
  else if(id==20){
    vec2 tile=fract(p*vec2(.167,1.));
    col*=(.78+.32*texture2D(concrete,p*.34).r)*(.74+.26*smoothstep(.0,.23,tile.y));
    float joint=min(tile.x,1.-tile.x),width=max(.001,fwidth(p.x)*.13);
    col*=1.-.37*(1.-smoothstep(.002,.006+width,joint))*.005/(.005+width);
  }else if(id==21){
    float rib=fract(p.x*3.);
    col*=.7+.18*texture2D(concrete,p*.31).r+.16*smoothstep(0.,.28,rib);
    col+=vec3(.69,.77,.87)*step(.94,rib)*(.09+uLamp*.41);
  }
  else if(id==11){
    vec2 cell=vec2(p.x*5.,p.y*2.);
    vec2 offset=fract(cell)-.5;float d=length(offset);
    float led=length(fract(cell*9.)-.5);
    float lit=step(floor(cell.x)+.5,max(gridLights,gridGreen));
    float green=step(floor(cell.x)+.5,gridGreen);
    vec3 lampCol=mix(vec3(.99,.13,.075),vec3(.10,1.,.40),green);
    col=vec3(.04,.047,.058)+vec3(.16)*step(.464,abs(offset.x));
    col=mix(col,vec3(.28,.3,.32)-.24*offset.y,1.-smoothstep(.422,.45,d));
    if(d<.41)col=vec3(.032,.025,.036);
    if(d<.36)col=vec3(.21,.045,.054)+lit*lampCol*(1.52-led*.84-d*.86);
    col+=lit*mix(vec3(.65,.058,.022),vec3(.03,.62,.2),green)*exp(-d*d*6.);
  }else if(id==12){
    float seat=fract(p.x*1.9);
    float row=floor(p.y);
    col*=.82+.12*cos(floor(p.x*1.9)*48.+row*19.);
    if(seat<.08||fract(p.y)<.17)col*=.51;
    if(mod(p.x,24.)<1.32)col=vec3(.38,.40,.44);
  }else if(id==33){
    // Isolate each row's mip border. Filter the mounting bolts and seams
    // out before they shrink below one pixel at grazing angles.
    float row=floor(p.y),v=fract(p.y);
    float aa=max(fwidth(p.x)*8.,fwidth(p.y));
    float guard=clamp(aa*.52,.013,.24);
    vec2 uv=vec2(p.x,1.-(row+1.-clamp(v,guard,1.-guard))*.125);
    albedo=texture2D(media,uv,-.38).rgb;
    float edge=abs(fract(p.x+.5)-.5)*8.;
    float rail=min(v,1.-v);
    float join=1.-smoothstep(.008,.019+aa,edge);
    float stud=1.-smoothstep(.015,.026+aa,length(vec2(edge-.091,rail-.077)));
    float nearPanel=1.-smoothstep(.012,.082,aa);
    col*=.987+.049*v-.45*join*nearPanel;
    albedo=mix(albedo,vec3(.46,.51,.56),nearPanel*max(stud,1.-smoothstep(.018,.033,rail)));
  }else if(id==13){
    albedo=texture2D(media,p,-.28).rgb;
    float seam=abs(fract(p.x*2.)-.5);
    float vinyl=smoothstep(.82,1.,abs(dot(face,dir)));
    float highlight=pow(max(0.,dot(reflect(dir,face),sunDir)),32.);
    col*=.93+.07*vinyl+.06*wet;
    albedo+=vec3(.96,.94,.86)*(.11+.22*wet)*highlight*sunPower;
    col*=(.95+.08*texture2D(asphalt,world.xy*.43).r)*(1.-.26*smoothstep(.492,.5,seam)*(1.-smoothstep(8.,27.,dist)));
  }else if(id==26){albedo=texture2D(liveTiming,p).rgb;}
  #endif
  col*=skyTint*lightLevel;
  #if !defined(GROUND) && !defined(CUTOUT)
  if(id==33||id==13||id==6){
    float flood=.18*uLamp*(1.-smoothstep(32.,145.,dist));
    col+=vec3(.94,.96,1.)*flood;
  }
  if(id==26||(id==6&&p.y>.5&&p.y<.75)){
    vec2 dots=p*vec2(448.,112.);
    float resolved=1.-smoothstep(.23,.77,max(fwidth(dots.x),fwidth(dots.y)));
    col=mix(col,vec3(1.018),id==26?.92:.48)*mix(1.,1.12-.48*length(fract(dots)-.5),resolved);
  }
  if(id==27){
    float station=floor(p.x*.5)*2.;
    p.x-=station;
    float gap=mod(marshalLight.y-station+${(length*1.5).toFixed(1)},${length}.0)-${(length*.5).toFixed(1)};
    float enabled=step(-105.,gap)*step(gap,marshalLight.z);
    if(marshalLight.z>${(length*.5).toFixed(1)})enabled=1.;
    float rim=step(.067,min(min(p.x,1.-p.x),min(p.y,1.-p.y)));
    float matrix=1.-.5*length(fract(p*vec2(25.,19.))-.5)*(1.-smoothstep(5.,21.,dist));
    col=mix(vec3(.085,.092,.10),marshalLight.x>0.?vec3(1.45,1.11,.046):vec3(.08,1.24,.39),rim*abs(marshalLight.x)*enabled*matrix);
  }
  if(id==34){
    if(mod(p.y,2.)<.999&&p.x==0.){
      float rings=fract(world.y*4.7);
      col*=.72+.23*smoothstep(.0,.24,rings)+.12*smoothstep(.76,.92,rings);
    }else{
      float detail=1.-smoothstep(.012,.068,fwidth(p.x));
      float blade=clamp((mod(p.y,2.)-1.)*4.,0.,1.);
      float blades=p.x*24.-blade*1.35;
      if(blade>.22&&fract(blades)<.36*blade*detail)discard;
      col*=1.-.21*blade+.1*detail*sin(6.283*blades);
      col*=1.-.22*detail*smoothstep(.55,.93,fract(p.x*22.));
      col+=tone*.24*max(0.,dot(dir,-sunDir))*sunPower;
    }
    col*=mix(1.,relight(face),.65);
  }
  if(id==36){
    // Woven supporters' banners. Fine creases fade out with distance.
    float fold=sin(27.*p.x-2.9*p.y+2.*uTime)*(1.-smoothstep(24.,74.,dist));
    col=tone*(.91+.12*fold)*(.72+.28*abs(dot(face,sunDir)));
  }
  if(id==30)col*=.83*relight(face)+.22;
  if(id==31){
    vec3 boatSky=mirrorSky(reflect(dir,face),1.8);
    float pane=step(.34,hash21(floor(world.xz*.63)+floor(world.y*.4)));
    col=mix(col,boatSky,.31)+vec3(.74,.52,.26)*(pane*uLamp*.68);
  }
  if(id==32||id==35)col=tone*(.6+.69*uLamp);
  if(id==0||id==20||id==21)col*=mix(1.,relight(face),.85);
  else if(id==28){
    ${suzuka?'if(length((p-.5)*vec2(1.92,1.19))<.35)col=vec3(.84,.04,.18)*lightLevel;':monaco?'if(p.y<.5)col=vec3(lightLevel);':yas?'if(p.x>.25)col=(p.y<.333?vec3(.045):p.y<.667?vec3(.99):vec3(.02,.52,.29))*lightLevel;':silverstone?`vec2 d=abs(p-.5); float diagonal=abs(d.x-d.y);
    if(diagonal<.084||d.x<.084||d.y<.139)col=vec3(lightLevel);
    if(diagonal<.033||d.x<.052||d.y<.087)col=vec3(.84,.062,.18)*lightLevel;`:''}
    col*=.94+.06*sin(p.x*12.+uTime*3.);
  }
  else if(id==7)col=railing(tone,p,face,dir,range);
  else if(id==8)col=curtainWall(tone,p,face,along,dir,range);
  else if(id==22)col=tyreWall(tone,p,face,along,range);
  else if(id==23)col=masonry(tone,face,along,range);
  else if(id==24)col=roofing(tone,p,face,range);
  #endif
  #ifdef GROUND
  ${monaco?`if(id==1||id==10||id==9){
    col*=1.-(1.-smoothstep(2.2,3.3,abs(p.y-${crossing}.)))*(.38-.2*uLamp);
  }`:''}
  ${suzuka?`if(id==1||id==2||id==3||id==9){
    float shade=1.-smoothstep(11.,15.,abs(p.y-2321.5+.70*p.x));
    col*=1.-shade*(.46-.24*uLamp);
  }`:''}
  ${silverstone?`if(id==1||id==2||id==3||id==9){
    float cover=1.-smoothstep(3.,6.,min(abs(p.y-1320.5),abs(p.y-4212.5)));
    col*=1.-cover*(.46-.24*uLamp);
  }`:''}
  ${yas?`if((id==1||id==9||id==10)&&abs(p.y-4221.)<88.){
    float spill=exp(-.0011*(p.y-4221.)*(p.y-4221.));
    vec3 led=mix(vec3(.41,.19,1.),vec3(.04,.82,1.),.5+.5*sin(p.x*.34+p.y*.16+uTime*.42));
    col*=1.-(1.-exposed)*.49;
    col+=led*spill*(.055+uLamp*(.11+.17*wet))*(.87+.13*cos(p.y*1.57));
  }
`:''}
  #endif
  #if !defined(GROUND) && !defined(CUTOUT)
  if(id==29){
    float grain=texture2D(concrete,p*.18).r;
    float joint=abs(fract(p.x*.125+.5)-.5);
    float seam=1.-smoothstep(.001,.004+fwidth(p.x)*.14,joint);
    float bounce=exp(-1.3*abs(abs(p.y)-2.9));
    col=tone*(.69+.23*grain-.21*seam*(1.-smoothstep(7.,30.,dist)))+vec3(.13,.113,.085)*bounce;
  }
  if(id==18){
    float grain=texture2D(concrete,world.xy*.23+world.z*.19).r;
    float seam=step(.025,fract(p.x*.25));
    float soot=smoothstep(6.2,10.,world.y)*(.2+.22*noise2(world.xz*.55));
    float streak=noise2(vec2(p.x*2.,world.y*.19));
    float lightBay=.5+.5*cos(p.x*1.0472);
    vec3 fixture=mix(vec3(.77,.87,1.),vec3(1.,.79,.56),.5+.5*sin(p.x*.5236));
    col=tone*(.32+.28*grain+.12*seam+.14*streak)*(1.-soot)*vec3(1.,.91,.79);
    col+=fixture*(.035+.105*lightBay)*smoothstep(1.2,4.1,p.y);
    col*=1.-.18*(1.-smoothstep(1.06,1.62,p.y));
  }
  if(id==25){
    vec2 cliff=world.xy+vec2(.32,.51)*world.z;
    float fissures=noise2(cliff*vec2(.63,1.7)+noise2(cliff*.38)*1.2);
    float rock=texture2D(concrete,cliff*.17).r;
    float scrub=smoothstep(.52,.76,noise2(cliff*.17)+.2*(rock-.5));
    col=mix(tone,vec3(.22,.31,.18),scrub)*skyTint*lightLevel*(.42+rock*.56+fissures*.42)*relight(face);
  }
  if(id==15)col=streetFront(tone,p,face,along,dir,range);
  if(id==19){
    vec2 uv=p*vec2(1.,.82);
    vec2 lattice=vec2(uv.x+uv.y,uv.x-uv.y);
    vec2 fw=max(fwidth(lattice),vec2(.002));
    vec2 edge=.5-abs(fract(lattice)-.5);
    vec2 lines=1.-smoothstep(vec2(.047)-fw*.5,vec2(.047)+fw*.5,edge);
    float line=mix(max(lines.x,lines.y),.175,smoothstep(.22,.83,max(fw.x,fw.y)));
    vec3 shell=mirrorSky(reflect(dir,face),1.5);
    vec3 leds=mix(vec3(.39,.18,.97),vec3(.04,.86,.98),.5+.5*sin(uv.x*.17+uv.y*.53+uTime*.42));
    col=mix(mix(vec3(.1,.21,.33)*lightLevel,shell,.45)+leds*(.14+.54*uLamp+.13*(1.-smoothstep(36.,200.,dist))),vec3(.94,.98,1.),line);
  }
  if(id==16)col=tone*vec3(1.4,1.3,1.24);
  if(id==17)col+=vec3(.53,.67,.83)*pow(noise2(world.xz*vec2(.8,4.)+uTime*.45),4.)*lightLevel;
  if(id==14){
    // Only the lens emits; there is no halo around its bezel.
    vec2 lc=coord-.5;float r=length(lc)*2.;
    float bezel=smoothstep(.78,.98,max(abs(lc.x),abs(lc.y))*2.);
    float core=exp(-r*r*8.4);
    vec3 off=vec3(.075,.09,.115)*(.72+.28*(1.-r));
    vec3 lit=mix(vec3(.94,.73,.45),vec3(1.,.975,.9),core);
    lit=mix(lit,vec3(.045,.055,.07),bezel*.92);
    col=mix(off,lit*mix(1.28,1.14,smoothstep(.04,.55,uRain)),smoothstep(.015,.32,uLamp));
  }
  #endif
  #ifdef GROUND
  if(dot(winter,vec3(1.))>.001){
  #else
  if(dot(winter,vec3(1.))>.001&&(id==24||id==0||id==7||id==5)){
  #endif
    #ifdef CUTOUT
    float slope=.56;
    #else
    float slope=smoothstep(.34,.93,face.y);
    #endif
    float drift=noise2(world.xz*.21+world.y*.071);
    vec3 crystal=texture2D(aggregate,world.xz*.38).rgb;
    float edge=1.,press=0.,melt=0.;
    #ifdef GROUND
    if(id==1)edge=smoothstep(3.3,6.,abs(p.x));
    if(abs(p.x)<8.)press=texture2D(ruts,vec2(p.x/16.+.5,p.y/${length.toFixed(1)})).r;
    melt=exposed*winter.y;
    #endif
    float dust=exposed*winter.x*mix(.87,1.95,edge)*(1.-.32*tracks-.58*press);
    float coat=slope*smoothstep(.0,.72,dust*(.53+drift+.23*crystal.b));
    vec3 powder=vec3(.87,.92,.99)*(.86+.15*drift+.18*dot(crystal.rg-.5,sunDir.xz))*lightLevel;
    col=mix(col*(1.-.28*melt),powder*(1.-.27*melt),coat);
    albedo=mix(albedo,vec3(1.),coat);
    #ifdef GROUND
      vec3 iceNormal=normalize(face+vec3(crystal.r-.5,0.,crystal.g-.5)*.08);
      float sheen=pow(1.-abs(dot(dir,iceNormal)),4.);
      float frost=exposed*(winter.z*(.4+.6*drift)+.35*press*winter.x);
      col+=frost*(.19*sheen*fogColor+.51*pow(max(0.,dot(reflect(dir,iceNormal),sunDir)),44.)*sunPower);
    #endif
  }
  #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0 && !defined(CUTOUT)
    if(id!=11&&dist<58.){
      DirectionalLightShadow sm=directionalLightShadows[0];
      vec4 sc=vDirectionalShadowCoord[0];
      float fade=1.-smoothstep(.39,.49,max(abs(sc.x-.5),abs(sc.y-.5)));
      float light=getShadow(directionalShadowMap[0],sm.shadowMapSize,sm.shadowIntensity,sm.shadowBias,sm.shadowRadius,sc);
      col*=mix(vec3(1.),vec3(.51,.56,.66),fade*(1.-light)*smoothstep(.1,.5,sunPower));
    }
  #endif
  // Clouds take the direct light and leave the blue of the open sky.
  col*=mix(vec3(1.+.07*cloudDim),vec3(.67,.72,.81),vShade);
  #ifdef GROUND
  // The pools overlap softly rather than adding to one flat, blown-out patch.
  float lampFootprint=0.;
  if(uLamp>.002){
    float spacing=${lampSpacing.toFixed(1)};
    float rainy=smoothstep(.04,.55,uRain);
    float nearest=floor(p.y/spacing+.5);
    float pool=0.;
    float lat=(abs(p.x)-${(lampX-5.9).toFixed(2)})/mix(10.2,6.7,rainy);
    for(int k=-1;k<=1;k++){
      float ds=(p.y-(nearest+float(k))*spacing)/(spacing*mix(.48,.375,rainy));
      pool+=exp(-ds*ds-lat*lat);
    }
    float exposure=mix(1.,.26,smoothstep(.26,.78,lightLevel));
    lampFootprint=(pool/(1.+.38*pool))*uLamp*exposure*mix(1.46,.91,rainy)*exposed;
    col+=(col*.71+tone*vec3(.36,.31,.24))*lampFootprint;
    // Keep the road legible on a rainy night with diffuse light, not glare.
    if(id==1)col+=vec3(.084,.087,.092)*tone*uLamp*rainy*exposed*(1.-smoothstep(.16,.56,lightLevel))*(.65+.35*min(1.,pool));
  }
  // Reuse the lamp footprint and sky colour for shallow pools on the asphalt.
  if(wet>.01){
    float amount=.27*smoothstep(.01,.19,localWet)+.73*smoothstep(.11,.7,localWet);
    if(id!=1)col*=1.-.17*amount*exposed;
    if((id==1||id==9||id==10)&&dist<78.){
      float falling=uRain*exposed;
      float nearby=1.-smoothstep(27.,78.,dist);
      float a=p.y*(6.2831853/${length}.0);
      float pool=.24+.29*sin(41.*a+.23*p.x)+.24*sin(79.*a-.41*p.x)+.018*abs(p.x);
      float field=puddleField(p)+.075*(texture2D(asphalt,p*.77).r-.46);
      float puddle=max(standingWater(field,localWet),smoothstep(.43,.77,pool)*smoothstep(.25,.94,localWet))*exposed*nearby;
      puddle*=id==1?1.-.22*tracks:.45;
      float grazing=pow(max(0.,1.-abs(dir.y)),3.);
      // Broken reflections stretch along the wet racing surface at grazing angles.
      float sheen=amount*nearby*exposed*grazing;
      float grain=noise2(p*vec2(8.,.68));
      vec3 reflectedSky=mix(fogColor,skyTint*lightLevel,smoothstep(.0,.71,abs(dir.y))*.56);
      float wave=noise2(p*vec2(4.,10.)+vec2(0.,uTime*.62))-.5;
      if(mirrorOn>.5){
        vec4 clip=reflectionMatrix*vec4(world,1.);
        vec2 uv=clip.xy/max(.01,clip.w)*.5+.5;
        uv+=vec2((grain-.5)*.012,wave*.011)*(.22+.78*falling);
        if(clip.w>.01&&all(greaterThan(uv,vec2(.0)))&&all(lessThan(uv,vec2(1.)))){
          vec4 sampleColor=texture2D(reflectedScene,uv);
          reflectedSky=mix(reflectedSky,sRGBTransferOETF(sampleColor).rgb,min(1.,sampleColor.a)*.93);
        }
      }
      col=mix(col,reflectedSky,min(.8,.13*amount*nearby*exposed+.62*sheen));
      col+=(fogColor*.036+vec3(1.,.88,.67)*lampFootprint*(.068+.31*grain*grain))*sheen;
      if(puddle>.001){
        float fresnel=.36+.54*grazing+wave*.11*falling;
        vec3 sky=reflectedSky;
        float spec=pow(max(0.,dot(reflect(dir,vec3(0.,1.,0.)),sunDir)),106.);
        sky+=vec3(1.,.82,.54)*spec*sunPower*.87;
        vec3 light=vec3(1.,.92,.78)*lampFootprint*(.16+.22*grazing);
        col=mix(col,mix(col*.92,sky,fresnel)+light,puddle);
      }
      if(falling>.02&&dist<mix(30.,10.,lean)){
        float rip=puddle>.015?ripples(p,uTime)*puddle:0.;
        col+=vec3(.62,.73,.85)*(rip*.24+splashes(p,uTime)*.27)*falling*(1.-smoothstep(6.,30.,dist))*amount;
      }
    }
  }
  #endif
  float fog=1.-exp(-dist*dist*(haze+rainFog*rainFog));
  ${circuit==='spa'?`
  #ifdef CUTOUT
  if(id==5){
    float depth=smoothstep(15.,170.,dist);
    col*=mix(vec3(.87,.93,.92),vec3(.69,.85,.94),depth);
    fog+=.075*depth*(1.-fog);
  }
  #endif`:''}
  vec3 air=fogColor+vec3(.2,.12,.06)*pow(sun,5.)*sunPower;
  col+=vec3(1.,.76,.5)*pow(sun,25.)*.12*sunPower;
  #ifdef GROUND
  ${monaco||yas?`// The sheltered pavement is lit by continuous diffuse strips.
  // Keep sky, sun, cloud shadows and patch repairs off the sealed floor.
  if(${monaco?'(id==1||id==10)&&p.y>1474.&&p.y<1906.':'id==10&&p.x>=9.13&&p.x<=20.3&&(p.y>5234.||p.y<3.)'}){
    float shield=1.-exposed;
    float lateral=abs(p.x-${monaco?'0.':'14.715'});
    float aggregateDetail=texture2D(asphalt,p*.62).r-.44;
    float toe=smoothstep(${monaco?'5.05,6.9':'4.1,5.6'},lateral);
    float ribbon=exp(-pow(abs(lateral-2.91),2.)*.69);
    vec3 sealed=${monaco?'vec3(.321,.323,.325)':'vec3(.318,.349,.364)'};
    sealed+=.103*aggregateDetail+.016*ribbon-.085*toe;
    sealed*=1.-.066*tracks;
    ${monaco?`if(p.y>1592.&&p.y<1832.){
      float bay=fract((p.y+.56*p.x)/10.);
      float light=smoothstep(.08,.35,bay)*(1.-smoothstep(.82,1.,bay));
      sealed+=vec3(.16,.18,.22)*light*(1.-smoothstep(-6.9,3.4,p.x))*lightLevel;
    }
    if(id==1){
      float aa=clamp(fwidth(lateral),.004,.19);
      sealed=mix(sealed,vec3(.76,.757,.70),smoothstep(4.76-aa,4.76+aa,lateral));
    }`:''}
    col=mix(col,sealed,shield);
    fog*=1.-.76*shield;
  }`:''}
  #endif
  vec3 lit=sRGBTransferEOTF(vec4(max(vec3(0.),col),1.)).rgb*albedo;
  vec3 scatter=sRGBTransferEOTF(vec4(air,1.)).rgb;
  gl_FragColor=vec4(mix(lit,scatter,fog),alpha);
  ${monaco?`// Match the eye response of the physical car materials. These
  // landscape shaders otherwise bypass the renderer's tone mapping entirely.
  gl_FragColor.rgb*=1.+exitLight;
  gl_FragColor.rgb+=max(0.,exitLight)*smoothstep(.12,.85,dir.y+.42)*vec3(.13,.14,.16);`:''}
  #include <colorspace_fragment>
}`

// Keep foliage cut-outs in the sun pass. Omit asphalt and fine wire, which
// would otherwise self-shadow or project an opaque sheet over the road.
const depthVertex=`attribute float layer; varying vec2 tc; varying float id;
${windVertex}
void main(){tc=uv;if(layer==5.)tc.y=mod(uv.y,2.);id=layer;gl_Position=projectionMatrix*viewMatrix*vec4(windShift(position,layer,uv),1.);}`
const depthPixel=`
#include <packing>
uniform sampler2D trees; varying vec2 tc; varying float id;
void main(){
  if(id>=.5&&id<4.5)discard;
  if(id>4.5&&id<5.5&&texture2D(trees,tc).a<.42)discard;
  gl_FragColor=packDepthToRGBA(gl_FragCoord.z);
}`

// Everything else casts whole faces. Dropping the ground here instead of per
// pixel keeps the early depth test in the sun pass.
const solidDepthVertex=`attribute float layer;
${windVertex}
void main(){gl_Position=layer>.5&&layer<4.5?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(windShift(position,layer,uv),1.);}`
const solidDepthPixel=`
#include <packing>
void main(){gl_FragColor=packDepthToRGBA(gl_FragCoord.z);}`

const pitFace=silverstone?5564:suzuka?5580:monaco?3080:yas?5020:6712
const spans=new Map(silverstone?[[5782,-1],[428,3],[1060,5],[1496,1],[2060,2],[2420,4],[2670,5],[3160,0],[4000,1],[4460,2],[5000,5]]:suzuka?[[5786,-1],[866,1],[1880,2],[3100,3],[4200,4],[5100,5]]:yas?[[72,3],[980,4],[1460,5],[2090,1],[2310,0],[2780,2],[3270,4],[3870,5],[4510,1],[5216,-1]]:monaco?[[56,3],[452,2],[936,5],[1370,4],[1948,0],[2270,2],[2620,3],[2810,4],[3098,0],[3228,-1]]:[[76,3],[684,2],[940,5],[1464,0],[2010,1],[2702,4],[3380,3],[4070,2],[4670,5],[5536,1],[6220,0],[6756,4],[6896,-1]])
const brakingBoards=silverstone?[[572,-1],[1660,1],[2770,-1],[3290,1],[4700,-1],[5200,-1]]:suzuka?[[380,1],[2060,1],[2600,-1],[3450,-1],[5260,1]]:yas?[[180,1],[1220,1],[2448,1],[3450,1],[4160,-1],[4690,-1]]:monaco?[[170,-1],[1084,-1],[1218,1],[2060,1],[2342,1],[2870,-1]]:[[234,-1],[2268,-1],[2850,-1],[3146,1],[3650,1],[4312,-1],[4808,-1],[6586,-1]]

// Reserve whole building footprints once, including streets in adjacent chunks.
// The same deterministic plan is used by the worker and the fallback renderer.
function planBlocks(){
  const road=[],occupied=[],lots=new Map()
  for(let s=0;s<length;s+=3){
    road.push(at(s))
    if(s>=pitEntry||s<apronEnd)for(const x of [9,18,26])road.push(at(s,x))
  }
  for(const offset of [17,40,66])for(let s=0;s<length;s+=20)for(const a of [-1,1]){
    if((a===-1&&s>=1890&&s<2830)||(a===1&&(s>=pitEntry||s<apronEnd)))continue
    const p=roadPoint(s,a*offset),right=roadPoint(s,a*(offset+1)).sub(p),front=at(s+1).sub(at(s-1));front.y=0;front.normalize()
    if(road.some(q=>{
      const x=q.x-p.x,z=q.z-p.z
      return Math.abs(x*right.x+z*right.z)<13&&Math.abs(x*front.x+z*front.z)<17
    }))continue
    if(landmarkLot(p.x,p.z)||reservedLot(p)||occupiedByBuilding(p,12))continue
    if(a===1&&(s>=220&&s<=640||s>=1900&&s<=2340))continue
    if(occupied.some(q=>(q.x-p.x)**2+(q.z-p.z)**2<19.7**2))continue
    occupied.push(p)
    const list=lots.get(s)||[];list.push([a,offset-4.5]);lots.set(s,list)
  }
  return lots
}
const underpass=s=>suzuka&&Math.abs(s-overpass.lower)<65
const suzukaStand=s=>s>=5560||s<250||s>=416&&s<574||s>=632&&s<908||s>=1100&&s<1236||s>=1400&&s<1550||s>=5170&&s<5320
export function hasStand(s,a=-1){
  if(a>0)return silverstone&&infieldStand(s)
  if(silverstone)return s>=5542&&s<5660||s>=5820||s<122||s>=264&&s<422||s>=556&&s<704||
    s>=1890&&s<2072||s>=2110&&s<2270||s>=2346&&s<2460||s>=2640&&s<2910||
    s>=3500&&s<3740||s>=3780&&s<3856||s>=4650&&s<4860||s>=5190&&s<5450
  if(suzuka)return suzukaStand(s)
  if(monaco)return s>=2190&&s<2300||s>=2490&&s<2590
  if(yas)return s>=5030||s<134||s>=920&&s<1150||s>=2150&&s<2350||s>=3010&&s<3310
  return s>=pitWallStart||s<152||s>742&&s<890
}
const lots=monaco?planBlocks():null

export function chunk(start,end,backdrop=false){
  const pos=[],uv=[],tint=[],layer=[],index=[],offsets=[]
  let seed=start+51
  function rand(){seed=seed*16807%2147483647;return seed/2147483647}
  function quad(a,b,c,d,id,color=0xffffff,u=0,v=0,U=1,V=1,shade=1,shade2=shade){
    const base=layer.length, r=(color>>16)/255,g=(color>>8&255)/255,f=(color&255)/255
    for(const pt of [a,b,c,d]){pos.push(pt.x,pt.y,pt.z);layer.push(id)}
    for(const l of [shade,shade,shade2,shade2]) tint.push(r*l,g*l,f*l)
    uv.push(u,v,U,v,U,V,u,V);index.push(base,base+1,base+2,base,base+2,base+3)
  }
  function strip(s,t,x,X,y,Y,id,col,l=1,m=l){
    quad(at(s,x,y),at(s,X,Y),at(t,X,Y),at(t,x,y),id,col,x,s,X,t,l,m)
  }
  function wall(s,t,x,y,Y,id,col,u=s,v=y,U=t,V=Y){
    quad(at(s,x,y),at(t,x,y),at(t,x,Y),at(s,x,Y),id,col,u,v,U,V)
  }
  function across(s,x,X,y,Y,id,col,u=0,v=0,U=1,V=1){
    quad(at(s,x,y),at(s,X,y),at(s,X,Y),at(s,x,Y),id,col,u,v,U,V)
  }
  const {sidePanel,gantry}=advertising({across,wall,strip,quad})
  function light(s,x){
    return 1+.045*Math.cos((s+.64*x)*.055)
  }
  function fence(s,t,x,base,top,a){
    const lip=x-a*.55,h=top+.77
    wall(s,t,x,base,top,4,0x333b43)
    quad(at(s,x,top),at(t,x,top),at(t,lip,h),at(s,lip,h),4,0x333b43,s,top,t,h)
    for(const y of [base+.31,top-.85,top])wall(s,t,x,y,y+.032,0,0x505862)
    wall(s,t,lip,h,h+.036,0,0x5b646b)
    if(s%4!==0)return
    // Overlapping stay and galvanised turnbuckle at the end of each run.
    if(s%32===0){
      const v=(d,y)=>at(s+d,x+a*.078,y)
      for(const k of [-1,1]){
        quad(v(.055,top-.08),v(.055,top-.22),v(k*2,base+.1),v(k*2,base+.24),0,0x75828c)
        quad(v(k*.05,top-.47),v(k*.05,top-.55),v(k*.47,top-.55),v(k*.47,top-.47),0,0xc9d1d4)
      }
    }
    const inner=x-a*.10
    strip(s-.09,s+.23,x-a*.17,x+a*.17,base+.025,base+.025,0,0x666b6f)
    for(const h of [base+.28,top-.87,top-.04]){
      wall(s-.025,s+.16,inner,h,h+.112,0,0x9ea9ad)
      across(s-.026,x-a*.115,x+a*.09,h,h+.112,0,0x69757e)
    }
    if(s%176===0){
      const e=x-a*.81
      across(s,e,x+a*.06,base+1.08,base+1.79,0,0x313638)
      wall(s-.07,s+.21,e,base+1.08,base+1.79,0,0x474b50)
      across(s-.071,e,x,base+1.12,base+1.73,27,0xffffff,s,0,s+1,1)
    }
    wall(s,s+.13,x-.032,base,top,0,0x9ca5ab)
    across(s,x-.074,x+.074,base,top,0,0x353b42)
    quad(at(s,x,top),at(s+.13,x,top),at(s+.13,lip,h),at(s,lip,h),0,0x9da3a7)
    quad(at(s,x-.07,top),at(s,x+.07,top),at(s,lip+.07,h),at(s,lip-.07,h),0,0x42494f)
  }
  function stand(s,t,a=-1){
    for(let j=0;j<11;j++){
      const y=.94+j*.62,x=a*(15.4+W+j*.85)
      wall(s,t,x,y,y+.63,12,silverstone?(j%4===0?0xc9d6df:0x1e5497):j%4===0?0x9b1725:0x334557,s,j,t,j+.99)
      strip(s,t,x,x+a*.85,y+.62,y+.62,0,0x64686a)
    }
    // Lower balustrade, stair landings and pipe rails share the same
    // two-metre stations as the seats. Open up the faces of each aisle.
    const lip=a*(15.08+W)
    wall(s,t,lip,.08,1.12,21,0x566163,s,0,t,1)
    for(const y of [1.18,1.46,1.81])wall(s,t,lip,y,y+.043,0,0xb4bec1)
    wall(s,s+.052,lip,1.07,1.86,0,0x687682)
    if(s%24===0){
      for(let j=0;j<11;j++){
        const y=1.25+j*.62,x=a*(15.4+W+j*.85)
        strip(s,s+1.3,x,x+a*.42,y,y,0,0xa99e90)
        wall(s,s+1.3,x,y-.31,y,0,0x6a6c6f)
        wall(s,s+1.3,x+a*.42,y,y+.31,0,0x8b8987)
        wall(s,s+1.3,x+a*.42,y+.253,y+.31,0,0xf5c859)
        if(j%2===0)wall(s+.61,s+.67,x,y,y+.95,0,0x68707a)
        quad(at(s+.64,x,y+.92),at(s+.64,x+a*.85,y+1.54),at(s+.64,x+a*.85,y+1.585),at(s+.64,x,y+.965),0,0x9da6a7)
      }
    }
    if(s%16===4&&t-s>1.9){
      const x=a*(16.25+W),base=2.08
      wall(s,s+.033,x,base,base+2.43,0,0xcec8bf)
      const choice=(s/4|0)%5
      const bands=[[0xce2135,0xf3eee7,0x203967],[0x138759,0xf8f5e8,0xe12b29],
        [0x14264a,0xf2c95d,0x14264a],[0xf87513,0xff9826,0xf87513],[0xc31932,0xf0efea,0xf0efea]][choice]
      for(let j=0;j<6;j++)for(let k=0;k<3;k++){
        const point=(f,h)=>at(s+f*1.26,x+a*.066*Math.sin(f*8),base+1.66+.76*h-.125*f*f)
        const l=j/6,r=(j+1)/6,b=k/3,h=(k+1)/3
        quad(point(l,b),point(r,b),point(r,h),point(l,h),36,bands[k],l,b,r,h)
      }
    }
    if(silverstone){
      wall(s,t,a*(24.75+W),.1,8.3,7,0x4e5867)
      if(s>3300&&s<3860||s>4650&&s<4860||s>2070&&s<2300){
        wall(s,t,a*(24.7+W),8.3,9,4,0x849099)
        return
      }
    }
    wall(s,t,a*(24.75+W),5,10.6,8,0x384251)
    strip(s,t,a*(12.6+W),a*(25+W),11.7,10.4,21,0x464d5a)
    wall(s,t,a*(12.6+W),11.7,12.2,20,0xe0e1e3)
    wall(s,t,a*(12.58+W),11.68,11.81,0,0xec1d34)
    for(let j=0;j<3;j++){
      const x=a*(12.58+W+j*.17),X=x+a*.17,y=12.2+Math.sin(j*.51)*.15
      strip(s,t,x,X,y,12.2+Math.sin((j+1)*.51)*.15,0,0xb4bcc8)
    }
    if(s%8===2)strip(s,s+1.86,a*(14.14+W),a*(14.47+W),11.195,11.16,35,0xd5d9dd)
    wall(s,t,a*(14+W),10.9,11.06,0,0xa2a9b1)

    if(s%8===0){
      // Sloped canopy, triangular bracing and a recessed leading beam.
      for(let j=0;j<4;j++){
        const x=a*(13+W+2.8*j),y=11.49-j*.294
        const z=j%2?y-.56:y,Z=j%2?y-.294:y-.854
        quad(at(s,x,z),at(s,x+a*2.8,Z),at(s,x+a*2.8,Z+.097),at(s,x,z+.097),0,0xb2bbc4)
      }
      strip(s,s+.16,a*(13+W),a*(24.2+W),10.93,9.76,0,0x7f8e9d)
      wall(s,s+.26,a*(17+W),1,11.25,0,0x95999e)
      across(s,a*(17+W),a*(16.8+W),2,11.14,0,0x393e46)
      quad(at(s,a*(24.8+W),9.43),at(s,a*(12.7+W),11.31),at(s,a*(12.7+W),11.7),at(s,a*(24.8+W),10.4),0,0x727982)
      quad(at(s,a*(16.9+W),7.8),at(s,a*(13+W),11.3),at(s,a*(13.34+W),11.3),at(s,a*(16.9+W),8.21),0,0x9da6ae)
    }
  }
  function floodlight(s,x){
    wall(s,s+.24,x,0,lampHeight+.45,0,0x77818a);across(s,x-.10,x+.10,0,lampHeight+.45,0,0x3d4652)
    across(s,x-.34,x+.34,0,.72,0,0x4c545e)
    across(s-.06,x-1.30,x+1.30,lampHeight-.85,lampHeight+.75,0,0x262d35)
    for(let i=0;i<6;i++)for(let j=0;j<3;j++){
      const d=x-1.21+i*.41,y=lampHeight-.68+j*.46
      across(s-.075,d,d+.30,y,y+.30,0,0x7b858d)
      across(s-.095,d+.025,d+.275,y+.025,y+.275,14,0xffffff)
    }
    across(s-.05,x-.11,x+.11,lampHeight+.75,lampHeight+.88,0,0xaeb7bf)
    for(const sign of [-1,1]){
      const edge=x+sign*1.3
      wall(s-.06,s+.54,edge,lampHeight-.85,lampHeight+.75,0,0x4c5764)
      quad(at(s+.18,x,lampHeight-1.95),at(s+.18,edge,lampHeight-.77),at(s+.18,edge,lampHeight-.58),at(s+.18,x,lampHeight-1.76),0,0x899399)
    }
    across(s+.54,x-1.3,x+1.3,lampHeight-.85,lampHeight+.75,21,0x535f67,0,0,2.6,1.6)
    strip(s-.08,s+.56,x-1.32,x+1.32,lampHeight+.75,lampHeight+.75,0,0x8f9a9f)
  }
  function bridge(s,brand){
    const grid=s===timingLine+16,straight=pitWall(s),apron=!straight&&(s<pitWallEnd+94||s>=pitEntry)
    const left=-13.18-W,right=apron?pitOuter(s)+1.35:(straight?17:13.18)+W
    const base=6.42,top=9.46
    if(grid||brand===2)timingStructures({across,wall,strip,quad},s,left,right,base,top,grid)
    else if(brand===5)across(s,left,right,base,top,6,0xffffff,0,.752,1,.998)
    else across(s,left,right,base,top,13,0xffffff,0,1-(brand+1)/8+.001,1,1-brand/8-.001)
    if(!grid&&brand!==2)gantry(s,left,right,base,top)
    across(s+1.7,left,right,base,top,0,0x485364)
    strip(s,s+1.7,left,right,base,base,0,0x232839)
    strip(s,s+1.7,left,right,top,top,0,0xa3acaf)
    for(const y of [base-.073,top]){
      across(s-.038,left,right,y,y+.083,0,0xa8b3bf)
      across(s-.04,left,right,y,y+.027,0,0x212433)
    }
    for(let x=left;x<right-1.1;x+=1.47){
      strip(s,s+1.7,x,x+.09,6.33,6.33,0,0x7b889a)
      quad(at(s,x,6.32),at(s,x+.13,6.32),at(s+1.7,x+1.47,6.32),at(s+1.7,x+1.34,6.32),0,0x4a5462)
    }
    for(const x of [left+.28,straight?8.59+W:right-.28]){
      for(const p of [s,s+1.41]){
        across(p,x-.31,x+.31,.01,base,0,0x344054)
        across(p-.025,x-.29,x-.16,.01,base,0,0xbcc6ce)
        across(p-.025,x+.19,x+.28,.01,base,0,0x85909c)
        wall(p,p+.28,x-.32,0,base,0,0x5a616b);wall(p,p+.28,x+.32,0,base,0,0x88939e)
      }
      for(let i=0;i<5;i++){
        const l=s+(i%2?1.57:.14),r=s+(i%2?.14:1.57),y=i*1.23
        quad(at(l,x,y),at(r,x,y+1.23),at(r,x,y+1.42),at(l,x,y+.19),0,0x98a1b1)
      }
      across(s-.07,x-.36,x+.36,0,.95,9,0x999b9d)
      across(s-.081,x-.37,x+.37,.56,.77,0,0xffd028)
    }
    if(grid){
      for(const x of [-1.91,1.91])across(s-.05,x-.07,x+.07,5.23,base,0,0x232d36)
      strip(s-.41,s+.42,-2.46,2.46,6.28,6.28,0,0x080c15)
      strip(s-.14,s+.4,-2.46,2.46,4.32,4.32,0,0x292931)
      across(s-.12,-2.46,2.46,4.32,6.28,0,0x131623)
      across(s-.14,-2.32,2.32,4.38,6.22,11,0xffffff)
      for(let i=0;i<=5;i++){
        const x=-2.32+i*.928
        wall(s-.39,s-.13,x,4.36,6.27,0,0x16191d)
        across(s-.4,x-.016,x+.016,4.36,6.27,0,0x36383b)
      }
    }
  }
  const grove=(s,side,base,levels,edge)=>plantRow(quad,rand,s,side,base,levels,edge)
  // The Wing's folded aluminium roof runs continuously across the lap seam.
  // Keep the leading edge over the pit balconies and fans outside the fast lane.
  function wing(s,t){
    function roof(m){
      const z=m<pitWallEnd+1?m+length-pitFace:m-pitFace
      const tooth=Math.abs(((z+21)%96)-48)/48
      const tip=Math.max(0,1-Math.abs(z-342)/44)
      return at(m,14.9+W-1.7*tooth,13.85+5.8*tooth+8*tip)
    }
    const a=roof(s),b=roof(t),base=(v,y)=>v.clone().setY(v.y-y)
    const back=m=>at(m,39+W,13.4)
    quad(a,b,back(t),back(s),21,0xbcc6d2,s,0,t,23)
    quad(a,b,base(b,.45),base(a,.45),0,0xf4f6fa)
    quad(base(a,.45),base(b,.45),base(b,.65),base(a,.65),0,0xc21f31)
    quad(at(s,16.9+W,12.45),at(t,16.9+W,12.45),base(b,.65),base(a,.65),8,0x536273,s,0,t,1)
    wall(s,t,39+W,-2,13.41,20,0x8e9299)
    if(s%8===0){
      const foot=at(s,18.1+W,12.4)
      quad(a,base(a,.26),foot,at(s,18.5+W,12.4),0,0x566375)
      quad(a,base(a,.12),base(back(s),.16),back(s),0,0x485268)
    }
    if(s===pitFace||t===pitWallEnd){
      const m=s===pitFace?s:t
      quad(at(m,16.8+W,12.39),at(m,39+W,12.39),back(m),roof(m),20,0xc9cfd9)
    }
    if(s%48===0&&s>pitFace){
      // Union flags hanging along the hospitality gallery.
      const x=16.55+W
      wall(s,s+3.6,x,8.26,10.06,0,0x102958)
      for(const k of [-1,1]){
        for(const [w,offset,col] of [[.16,.01,0xffffff],[.063,.02,0xd21232]]){
          const l=9.16+k*(.9-w),r=9.16-k*(.9-w)
          quad(at(s,x-offset,l-w),at(s+3.6,x-offset,r-w),at(s+3.6,x-offset,r+w),at(s,x-offset,l+w),0,col)
        }
      }
      for(const [w,offset,col] of [[.29,.036,0xffffff],[.16,.052,0xd21232]]){
        wall(s,s+3.6,x-offset,9.16-w,9.16+w,0,col)
        wall(s+1.8-w,s+1.8+w,x-offset,8.26,10.06,0,col)
      }
    }
  }

  const outfield=silverstone&&silverstoneScenery({quad,strip,wall,across,rand})
  function silverstoneEdge(s,t,a,turn,sand,pit){
    const x=a*RAIL,outer=8.1+W,inside=steeringCurve[s]*a>0
    const lawn=0xb1d57c
    // Alternate black and white kerbs, red escape strip and a scalloped
    // raised inner apex. The straight shoulders run straight into grass.
    if(turn){
      const y=s%4?.056:.036
      strip(s,t,a*EDGE,a*(7.54+W),0,y,9,s%4?0xe9e9e2:0x262930)
      strip(s,t,a*(7.54+W),a*outer,y,0,9,inside?0xb73331:0xd62436)
      if(inside&&Math.abs(steeringCurve[s])>.01){
        strip(s,t,a*(7.6+W),a*(7.81+W),y,.092,9,0xe83332)
        strip(s,t,a*(7.81+W),a*(8+W),.092,0,9,0x942027)
      }
    }else strip(s,t,a*EDGE,a*outer,0,0,2,lawn)
    const paved=turn&&!inside&&!sand
    if(paved){
      strip(s,t,a*outer,a*10.5,0,.01,10,0x949397)
      strip(s,t,a*10.5,a*10.72,.012,.013,9,0xe9eae8)
      strip(s,t,a*10.72,x,.01,.03,2,lawn)
    }else strip(s,t,a*outer,x,0,.03,sand?3:2,sand?0xd7d2c6:lawn)
    const seats=hasStand(s,a)
    outfield(s,t,a,seats)
    const concrete=pit||sand||turn&&!inside
    wall(s,t,x,0,1.04,concrete?(pit?9:22):7,concrete?(pit?0xc3c6ca:s%16<8?0x152b4d:0xe5e5e4):0xb9bec3)
    strip(s,t,x,x+a*.45,1.04,1.04,0,0xb7bdc6)
    fence(s,t,x+a*.16,1.03,pit?4.4:3.48,a)
    sidePanel(s,t,a,x,.075,.995)
    if(seats)stand(s,t,a)
    if(s%lampSpacing===0)floodlight(s,a*lampX)
    // National Pit Straight garages and the high glazed timing suites.
    if(a>0&&s>=2360&&s<2660){
      wall(s,t,18,0,4.1,20,s%8<2?0x20395b:0xadb5bb)
      wall(s,t,17.5,4.1,7.4,8,0x50667e,s/3,0,t/3,1)
      wall(s,t,16.9,7.4,8,0,0xdfe5eb)
      strip(s,t,16.9,27,7.4,8.8,21,0x8898a6)
      if(s%6===0)wall(s,s+.16,17.46,0,7.5,0,0xf2f1e8)
    }
  }

  // Skew bridge over the Degner exit. All beams and foundations are in
  // deck coordinates so the alignment survives the bend into 130R.
  function deck(s,t,a){
    const x=a*RAIL,edge=x+a*1.05
    // On the span the asphalt runs directly into a concrete gutter.
    // No grass, roadside adverts or freestanding lamp poles on the deck.
    strip(s,t,a*EDGE,a*12,0,.012,10,0x858984)
    strip(s,t,a*12,a*12.5,.012,.012,7,0x474e51)
    strip(s,t,a*12.5,x,.012,.065,20,0xbdbbb2)
    strip(s,t,x,edge,.065,.065,10,0xacaea9)
    strip(s,t,0,edge,-.72,-.72,10,0x797e83)
    wall(s,t,edge,-.76,.07,20,0xb8b6ac)
    wall(s,t,edge,-1.32,-.73,0,0x326056)
    wall(s,t,edge,-1.38,-1.32,0,0xd9d7ca)
    // A continuous, impact-bearing inner parapet and steel catch screen.
    wall(s,t,x,0,.68,20,0xe8e4d7)
    strip(s,t,x,x+a*.43,.68,.68,0,0xd0d3cc)
    wall(s,t,x+a*.43,.05,.68,20,0xb6b8b4)
    wall(s,t,x+a*.38,.68,2.67,4,0x435657)
    for(const y of [.68,1.02,2.67]){
      const h=y<2?.16:.086
      wall(s,t,x+a*.06,y,y+h,0,0x226559)
      strip(s,t,x+a*.06,x+a*.39,y+h,y+h,0,0x91aaa4)
      wall(s,t,x+a*.39,y,y+h,0,0x428278)
    }
    across(s,x,x+a*.39,.68,2.76,0,0x385652)
    wall(s,s+.115,x,.68,2.76,0,0x75a094)
    if(s%8===0)across(s-.01,x-a*.06,x+a*.19,.91,1.13,0,0xffba30)
    if(s===overpass.start||t===overpass.end){
      const u=s===overpass.start?s:t
      across(u,x,edge,.03,.68,20,0xb7b5ad)
      for(const d of [-.14,.14])strip(u+d,u+d+.04,0,x,.015,.015,0,0xbdbab3)
    }
    for(const x of [1.8,5.4,9,12.6]){
      wall(s,t,a*x,-1.48,-.72,0,0x294641)
      strip(s,t,a*x-.21,a*x+.21,-1.48,-1.48,0,0x547970)
    }
    if(s%6===0){
      across(s,0,edge,-1.24,-.72,0,0x304943)
    }
    // Ends at 4638 and 4746. Keep piers outside the skewed lower road,
    // even at the ends of their bearings.
    if(s===4654||s===4728){
      for(const dir of [0,1.4])across(s+dir,0,edge,-1.94,-1.48,10,0x93978f)
      for(const x of [4.7,11.2]){
        const l=a*x-.92,r=a*x+.92
        for(const u of [s,s+1.4])across(u,l,r,-11,-1.93,10,0x9b9e97)
        for(const d of [l,r])wall(s,s+1.4,d,-11,-1.93,10,0x666b69)
        strip(s,s+1.4,l,r,-1.94,-1.94,10,0x777b74)
      }
    }
    if(s===overpass.start||t===overpass.end){
      const u=s===overpass.start?s:t
      across(u,0,edge,-11,-.72,10,0x999c92)
      strip(u,u+.12,0,a*EDGE,.009,.009,0,0x303134)
    }
  }

  function pitFacade(s){
    across(s,19.68+W,31.8+W,0,12.4,10,0xb2b6bd)
    across(s-.045,19.68+W,31.8+W,4.5,12,8,0x526e88,0,0,12,2)
    for(const y of [4.2,8.1,12])across(s-.11,16.82+W,32+W,y,y+.49,0,0xc8c9cc)
    for(const x of [20,23.7,27.5,31.3])across(s-.19,x+W,x+.22+W,0,12.48,0,0x525862)
    across(s-.23,20.18+W,31.15+W,1.83,3.78,13,0xffffff,0,.376,1,.499)
    across(s-.22,19.66+W,31.8+W,4.33,4.51,0,0xd5202d)
  }
  // City blocks use a rigid local frame so balconies do not fold into hairpins.
  function block(s,a,offset){
    const p=roadPoint(s,a*offset,-2),right=roadPoint(s,a*offset+a,-2).sub(p)
    const f=at(s+1).sub(at(s-1));f.y=0;f.normalize()
    const v=(x,y,z)=>p.clone().addScaledVector(right,x).addScaledVector(f,z).setY(p.y+y)
    const w=8.25,d=9
    function floor(x,D,y,Y,z,Z,col,id=0){
      quad(v(x,y,z),v(x,y,Z),v(x,Y,Z),v(x,Y,z),id,col,0,0,(Z-z)/3,(Y-y)/3)
      quad(v(D,y,Z),v(D,y,z),v(D,Y,z),v(D,Y,Z),id,col,0,0,(Z-z)/3,(Y-y)/3,.82)
      quad(v(x,y,Z),v(D,y,Z),v(D,y,z),v(x,y,z),0,0x544f4c)
      for(const l of [z,Z])quad(v(x,y,l),v(D,y,l),v(D,Y,l),v(x,Y,l),id,col,0,0,(D-x)/3,(Y-y)/3,.76)
      quad(v(x,Y,z),v(x,Y,Z),v(D,Y,Z),v(D,Y,z),0,col)
    }
    // The coarse shell remains visible across the harbour, even when the
    // street on the opposite bank and its balcony detail are streamed out.
    const key=Math.abs((s+47)*(offset*2+317)*a+28739)%103
    const h=12+3*(key%10),color=[0xe8c09f,0xe2dac4,0xdba38d,0xf5e8ce,0xa9bec6][Math.floor(key/3)%5]
    if(backdrop){
      floor(0,d,-p.y,0,-w,w,0xb5a793,23)
      floor(0,d,0,h,-w,w,color,15)
      floor(2,7,h,h+1.6,-5,0,0x969397,20)
      floor(-.14,d+.14,h,h+.24,-w-.14,w+.14,0xf1e6d2)
      if(key%3===0)floor(1,3,h,h+.95,1,4,0x555e6c,21)
      if(key%4===1){
        // Hipped terracotta roofs with a darker fascia and inset chimney.
        const ridge=(z)=>v(d*.5,h+2.64,z)
        for(const x of [-.23,d+.23])
          quad(v(x,h+.25,-w-.2),v(x,h+.25,w+.2),ridge(w-3),ridge(3-w),21,0xbb6c4f,0,0,16,5)
        for(const k of [-1,1]){
          const tip=ridge(k*(w-3))
          quad(v(-.23,h+.25,k*(w+.2)),v(d+.23,h+.25,k*(w+.2)),tip,tip,0,0xa15841)
        }
        floor(2,2.8,h,h+2.83,-4,-3.3,color)
      }else{
        floor(-.14,.08,h+.24,h+.65,-w,w,0xefe7d9)
        for(const k of [-w,w-.16])floor(0,d,h+.24,h+.65,k,k+.16,color)
      }
      return
    }
    if(offset>20)return
    for(let y=6;y<=h;y+=3){
      floor(-1,0,y-.23,y,-w,w,0xeae3d9)
      if((key+y)%5<2){
        // Tensioned sunshades over individual bays, with a hanging valance.
        const z=-7.45+((key+y)%3)*4.8,canvas=[0x8b4841,0xe6d7ad,0x417576][key%3]
        quad(v(0,y-.34,z),v(0,y-.34,z+4.4),v(-1.17,y-.92,z+4.4),v(-1.17,y-.92,z),0,canvas)
        quad(v(-1.17,y-.92,z),v(-1.17,y-.92,z+4.4),v(-1.17,y-1.09,z+4.4),v(-1.17,y-1.09,z),0,canvas,0,0,1,1,.74)
      }
      if((key+y)%4===0){
        const z=key%2?-6.9:3.9
        floor(-.91,-.45,y,y+.42,z,z+2.4,0x94573b)
        for(let i=0;i<3;i++){
          const c=z+.8*i
          quad(v(-.72,y+.39,c),v(-.72,y+.39,c+.81),v(-.68,y+.86,c+.64),v(-.68,y+.71,c+.15),0,0x496333)
        }
      }
      for(let z=-w;z<=w;z+=1.5)quad(v(-1,y,z),v(-1,y,z+.045),v(-1,y+1,z+.045),v(-1,y+1,z),0,0x565e60)
      for(const l of [.36,.97])quad(v(-1,y+l,-w),v(-1,y+l,w),v(-1,y+l+.07,w),v(-1,y+l+.07,-w),0,0x485058)
    }
  }
  function street(s,t,a,turn){
    const x=a*RAIL,tunnel=inGallery(s),sea=a===-1&&s>=1900&&s<2820
    strip(s,t,a*EDGE,x,0,0,10,0xabaeb3)
    if(turn&&!tunnel)strip(s,t,a*EDGE,a*(EDGE+.62),.012,.056,9,s%4?0xd72834:0xf5f3eb)
    wall(s,t,x,0,1.06,7,0xb7bcc2)
    for(const h of [.14,.48,.82])wall(s,t,x-a*.035,h,h+.046,0,0x545960)
    strip(s,t,x,x+a*.32,1.06,1.06,0,0xc8cfd4)
    if(tunnel){
      // Continuous concrete gallery, bevelled soffit and inset lamp rails.
      if(s%64===32)tunnelFans(quad,s,a)
      // The sea side of the gallery has recessed daylight bays. The solid
      // parapet below them and the roof remain continuous through every bay.
      const window=a===-1&&s>=1592&&s<1832&&s%10!==0
      if(window){
        wall(s,t,x,1.06,1.67,18,0xb5afa2)
        wall(s,t,x,3.74,4.15,18,0x9a9384)
        for(const y of [1.67,3.74])strip(s,t,x,x-2.6,y,y,0,0x978f86)
        for(const y of [1.76,2.22,3.4])wall(s,t,x-.84,y,y+.067,0,0x42494b)
        if(s%10===2)across(s,x,x-2.6,1.67,3.74,18,0xafa99b)
        if(s%10===8)across(t,x,x-2.6,1.67,3.74,18,0x847e74)
      }else wall(s,t,x,1.06,4.15,18,0xafa99b)
      // Elliptical haunches, recessed ducts, suspended linear luminaires.
      const soffit=(k,z,drop=0)=>at(z,a*(5.32+1.58*Math.cos(k*Math.PI/12)),4.15+1.55*Math.sin(k*Math.PI/12)-drop)
      for(let k=0;k<6;k++){
        quad(soffit(k,s),soffit(k,t),soffit(k+1,t),soffit(k+1,s),29,0x918d83,s,7-k*.28,t,7-(k+1)*.28)
        if(s%10===0)quad(soffit(k,s,.045),soffit(k,s+.16,.045),soffit(k+1,s+.16,.045),soffit(k+1,s,.045),0,0x393d41)
      }
      quad(at(s,0,5.7),at(t,0,5.7),soffit(6,t),soffit(6,s),29,0x646360,s,0,t,5.32)
      wall(s,t,x-a*.045,1.14,1.21,0,0xebad44)
      if(!window)wall(s,t,x-a*.05,2.76,2.97,0,0x3d464a)
      // Fire main and cable tray with retaining brackets. Keep the lamp
      // boxes flush to avoid the player's mirrors brushing the installation.
      if(!window)for(const [y,c] of [[2.77,0xb14932],[2.86,0x8c9295],[3.49,0x393f46]]){
        wall(s,t,x-a*.079,y,y+.056,0,c)
        strip(s,t,x-a*.079,x,y,y,0,0x22252c)
      }
      if(s%40===0){
        const d=x-a*.18
        wall(s,s+.94,d,1.28,2.55,0,0xb02e27)
        wall(s+.10,s+.84,d-a*.012,1.49,2.43,0,0x37292b)
        for(const u of [.22,.54])wall(s+u,s+u+.17,d-a*.017,1.55,2.20,0,0xd93519)
        for(const z of [s,s+.94])across(z,x,d,1.28,2.55,0,0x821b13)
        strip(s,s+.94,d,x,2.55,2.55,0,0x8e3825)
        wall(s+.23,s+.71,d-a*.01,2.45,2.52,16,0xffede6)
      }
      for(const r of [2.49,3.23,4.91])wall(s,t,a*r,5.48,5.7,0,0x272b30)
      strip(s,t,a*2.49,a*3.23,5.50,5.50,0,0x222831)
      strip(s+.035,t-.035,a*2.62,a*3.12,5.46,5.46,16,s%12<6?0xffd5a2:0xe0f0fa)
      strip(s,t,a*4.39,a*4.92,5.49,5.49,21,0x525760)
      wall(s,t,a*4.39,5.49,5.69,0,0x717474)
      // Cable clips and a low kerb beside the drainage channel.
      strip(s,t,a*6.29,a*6.61,.018,.018,0,0x22282b)
      strip(s,t,a*6.61,x,.16,.16,0,0xa39e90)
      wall(s,t,a*6.61,0,.16,0,0x675f5a)
      for(const r of [6.36,6.45,6.54])strip(s,t,a*r,a*(r+.028),.022,.022,0,0x64686c)
      if(s%4===0){
        across(s,x-a*.09,x,2.69,3.05,0,0x858887)
        across(s,x-a*.16,x,1.43,1.57,16,0xf8be4d)
      }
      if(!window&&s%24===8)for(let i=0;i<3;i++){
        const v=(d,h)=>at(s+i*.55+d,x-a*.11,1.98+h)
        for(const k of [-1,1])quad(v(0,.31*k),v(.25,0),v(.45,0),v(.2,.31*k),16,0xfabb48)
      }
      if(!window&&s%48===0){
        // Illuminated escape recess and directional arrow above the rail.
        const edge=x-a*.068
        wall(s,t,edge,1.07,3.67,0,0x171f21)
        wall(s+.16,t-.16,edge-a*.01,1.09,3.19,18,0x437466)
        wall(s+.16,t-.16,edge-a*.01,3.27,3.57,16,0x168552)
        for(const sign of [-1,1]){
          const pt=(d,h)=>at(s+d,edge-a*.025,2.11+h*sign)
          quad(pt(.57,.48),pt(1.1,0),pt(1.43,0),pt(.9,.48),16,0xb7efd4)
        }
      }
      if(s%10===0){
        across(s,x,x-a*.24,1.02,4.49,18,0x777877)
        across(s-.05,x-a*.25,x-a*.04,1.54,1.89,16,0xffb648)
        strip(s,s+.18,0,a*5.38,5.66,5.66,0,0x252528)
      }
      if(s===1480||t===1900){
        const k=s===1480?s:t
        across(k,x,a*10,0,8.3,10,0xa69e94)
        across(k,0,x,5.7,8.3,10,0xb0aaa0)
        quad(at(k,x,4.45),at(k,a*5.38,5.7),at(k,x,5.7),at(k,x,4.45),10,0x7f7f7d)
        across(k-.035,0,x,5.76,5.98,0,0xcc8d2c)
        if(a===1)across(k-.05,-6.7,6.7,6.12,7.98,13,0xffffff,0,.378,1,.497)
      }
      return
    }
    fence(s,t,x,1.06,3.57,a)
    sidePanel(s,t,a,x,.085,1.025)
    if(s%lampSpacing===0)floodlight(s,a*lampX)
    if(sea&&hasStand(s)){
      strip(s,t,-RAIL,-26,0,.02,10,0xa7a39b)
      wall(s,t,-26,-6,.02,23,0xaaa496)
      stand(s,t)
    }else if(sea){
      strip(s,t,x,a*9,0,0,10,0xcacac9)
      wall(s,t,a*9,-3,0,23,0x9f998b)
      if(s%12===0){
        across(s,-8.94,-8.53,.04,.42,0,0x363b3b)
        strip(s-.23,s+.23,-9,-8.46,.42,.42,0,0x8b949b)
      }
    }else{
      const curb=a*(s>1130&&s<1320?7.04:10.4)
      strip(s,t,x,curb,0,-.12,10,0xb0aba4)
      wall(s,t,curb,-46,-.12,23,0xb3a792)
      // Two mapped broadleaves stand on the outside of the descent, just
      // before the narrow hairpin. Give them a planted retaining terrace.
      if(a===1&&s>=1152&&s<1186){
        strip(s,t,curb,8.1,-.12,.02,10,0xc4bcb0)
        strip(s,t,8.1,11.65,.02,.02,2,0xa6c88a)
        wall(s,t,11.65,-46,.02,23,0xb3a792)
        if(s===1152||t===1186)across(s===1152?s:t,curb,11.65,-46,.02,23,0xb3a792)
      }
      if(s%28===0&&!(s>1110&&s<1420)&&!(a<0&&s>126&&s<222)&&Math.abs(s-crossing)>18){
        const p=at(s,a*9.55,-.14)
        if(s%84!==0&&(s>520&&s<1100||a===1&&s>1930&&s<2790)&&
           !nearStreetTree(s,p)&&!landmarkLot(p.x,p.z)&&!occupiedByBuilding(p,2)&&!nearRoad(p,8.4))palm(quad,p,s+a)
      }
    }
  }
  // Twin curved hotel shells straddle the approach to the marina bridge.
  // Rigid world-space rings keep the glass lattice clear of the track below.
  function hotel(){
    for(const side of [-1,1]){
      function point(j,k){
        const angle=j*Math.PI/24,bulge=1+.17*Math.sin(k*Math.PI/10)
        return new T.Vector3(602+35*bulge*Math.cos(angle),.5+k*3.1,369+side*40+17*bulge*Math.sin(angle))
      }
      for(let j=0;j<48;j++){
        for(let k=0;k<10;k++)quad(point(j,k),point(j+1,k),point(j+1,k+1),point(j,k+1),k<3?8:19,0x7494ac,j,k,j+1,k+1)
        // A rounded upper cap and radial ribs continue the diamond shell.
        const crown=(i,r)=>new T.Vector3(602+35*r*Math.cos(i*Math.PI/24),31.5+4.6*(1-r*r),369+side*40+17*r*Math.sin(i*Math.PI/24))
        for(let k=0;k<4;k++){
          const r=1-.2*k,R=r-.2
          quad(crown(j,r),crown(j+1,r),crown(j+1,R),crown(j,R),19,0xa2b7d4,j,10+k,j+1,11+k)
        }
        const top=new T.Vector3(602,36,369+40*side)
        quad(crown(j,.2),crown(j+1,.2),top,top,0,0x697e91)
      }
    }
    strip(4212,4230,-34,34,7.9,7.9,0,0x253040)
    for(const k of [4212,4230])across(k,-34,34,7.9,15,19,0x627282,0,0,27,3)
    strip(4212,4230,-34,34,15,15,0,0xb7c9de)
    for(let k=4213;k<4230;k+=4)strip(k,k+.22,-9,9,7.84,7.84,16,0xffffff)
  }
  function yasEdge(s,t,a,turn){
    const x=RAIL*a,stands=a<0&&hasStand(s)
    const port=a===1&&s>=3650&&s<3930||a===-1&&s>=4440&&s<4660
    const apex=turn&&(s%4?0xf2f4f6:0xcf233a)
    strip(s,t,a*EDGE,a*(EDGE+.9),0,turn?.048:0,9,apex||0x22b9c6)
    strip(s,t,a*(EDGE+.9),x,turn?.048:0,.015,9,turn?0x20b9c9:0x487886)
    for(const d of [9.2,12.3])strip(s,t,a*d,a*(d+.17),.053,.053,0,0xf4f6f6)
    wall(s,t,x,-.05,1.18,9,0xe3e9eb);fence(s,t,x,1.1,3.9,a)
    if(s%120<88)sidePanel(s,t,a,x,.09,1.1)
    else wall(s,t,x-a*.04,.13,.53,0,0x00acbc)
    if(s%lampSpacing===0)floodlight(s,a*lampX)
    const ext=port?16:stands?27:18
    strip(s,t,x,a*ext,0,-.1,10,0xc7b697)
    wall(s,t,a*ext,-10,-.1,23,0xc7b896)
    if(stands){
      stand(s,t)
      const h=14.5+2*Math.cos(s*Math.PI/18),H=14.5+2*Math.cos(t*Math.PI/18)
      quad(at(s,-12,h),at(t,-12,H),at(t,-28,12.6),at(s,-28,12.6),0,0xf2ede5)
      if(s%12===0)across(s,-21,-20.76,6,13.42,0,0xdee0e1)
    }else if(port){
      strip(s,t,a*15.58,a*16,-.04,-.04,0,0xe4e0d5)
      if(s%10===0)across(s,a*15.7,a*15.93,0,.55,0,0x293947)
    }
  }
  if(backdrop){
    makeDistrict(quad);precinct(quad)
    if(monaco){harbourBank(quad);fairmontGarden(quad);yachtClub(quad)}
    if(circuit==='spa')laSource(quad)
    farNature(quad)
  }
  if(backdrop&&!yas&&!monaco){
    // A continuous terrain floor hides distant gaps between the streamed
    // banks. A grade envelope keeps every cell below nearby roads.
    const {x0,z0,cols,rows,step:stride,elevation}=terrainGrid()
    let last
    for(let i=0;i<cols;i++){
      const row=[],x=x0+i*stride
      for(let j=0;j<rows;j++){
        const z=z0+j*stride,floor=elevation[i*rows+j]
        row.push(new T.Vector3(x,floor,z))
        if(last&&j)quad(last[j-1],row[j-1],row[j],last[j],2,0x97b77f,x,z,x+stride,z+stride)
      }
      last=row
    }
  }
  if(backdrop&&yas){
    hotel()
    // Reclaimed sand, with a water basin between the two quays.
    function ground(x,X,z,Z,h=.85){
      const v=(a,b)=>new T.Vector3(a,h,b)
      quad(v(x,z),v(X,z),v(X,Z),v(x,Z),10,0xb4a38b)
    }
    for(const rect of marinaLand)ground(...rect)
    ground(...pitExcavation,-3)
    for(const x of [-5,1060])for(let z=-840;z<832;z+=46){
      const h=6+Math.floor(rand()*6)*3
      const v=(a,b,c)=>new T.Vector3(x+a,b,z+c)
      for(const d of [0,24]){
        quad(v(d,.8,0),v(d,.8,34),v(d,h,34),v(d,h,0),15,0xdcd4c1,0,0,10,h/3)
        quad(v(0,.8,d?34:0),v(24,.8,d?34:0),v(24,h,d?34:0),v(0,h,d?34:0),15,0xbfc8ce,0,0,8,h/3)
      }
      quad(v(0,h,0),v(24,h,0),v(24,h,34),v(0,h,34),0,0xe8e8e4)
    }
  }
  for(let s=start;s<end;s+=2){
    offsets.push(index.length)
    if(lots?.has(s))for(const [a,offset] of lots.get(s))block(s,a,offset)
    if(backdrop)continue
    plantBeside(quad,s)
    trackVehicles(s,quad)
    if(monaco)monacoDetails(s,quad)
    if(brakingBoards.some(([corner])=>corner===s+74)){
      const side=steeringCurve[s+74]>0?-1:1
      const x=side*(monaco?11:hasStand(s,side)?28:18),p=at(s,x)
      if(!landmarkLot(p.x,p.z)&&!occupiedByBuilding(p,3)&&!(monaco&&s>1450&&s<1920))broadcastTower(quad,s,x)
    }
    const t=Math.min(s+2,length),turn=Math.abs(steeringCurve[s])>.00165, pit=s>=pitWallStart||s<(monaco||yas||silverstone?pitWallEnd:152)
    const L=light(s,0),R=light(t,0)
    strip(s,t,-EDGE,EDGE,0,0,1,0xd4d4d7,L,R)
    if(s===timingLine){
      for(let i=0;i<2;i++)for(let j=0;j<(monaco?26:36);j++)strip(s+i*.375,s+(i+1)*.375,j*.375-(monaco?4.875:6.75),j*.375-(monaco?4.5:6.375),.016,.016,9,(i+j)%2?0xffffff:0x262629)
      for(const d of [-.12,.76])strip(s+d,s+d+.1,-EDGE,EDGE,.017,.017,9,0xffffff)
    }
    const stripe=timingLine-8-s
    if(silverstone?stripe>=0&&stripe<22*8&&stripe%8===0:s>pitFace&&s<timingLine&&s%8===0){
      const x=silverstone?(stripe%16?-2.85:2.85):s%16===0?-2.85:2.85
      strip(s,s+.12,x-1.4,x+1.4,.018,.018,9,0xffffff)
      for(const p of [x-1.4,x+1.31])strip(s-1.17,s,p,p+.09,.015,.015,9,0xffffff)
      strip(s-1.56,s-1.49,x-1.4,x+1.4,.014,.014,9,0xffd944)
      for(const p of [x-.79,x+.79])strip(s-6.8,s-4.1,p-.18,p+.18,.01,.01,10,0x59585a)
    }
    for(const side of [-1,1]){
      const a=side, sand=runoff(s)&&!pit
      if(yas&&!(a===1&&(s>=pitEntry||s<apronEnd))){yasEdge(s,t,a,turn);continue}
      if(monaco&&!(a===1&&(s>=pitEntry||s<apronEnd))){street(s,t,a,turn);continue}
      if(a===1&&(s>=pitEntry||s<apronEnd)){
        const lane=pitX(s),next=pitX(t)
        const divider=pitWall(s)?8.25+W:EDGE
        const outside=pitOuter(s),outsideNext=pitOuter(wrap(t))
        const trench=yas&&(s>=5190||s<46)
        if(trench){
          const l=9.13,r=20.3,y=pitDip(s),Y=pitDip(t)
          const floor=(x,X,h,H,id,col)=>quad(at(s,x,y+h),at(s,X,y+H),at(t,X,Y+H),at(t,x,Y+h),id,col,x,s,X,t)
          strip(s,t,EDGE,l,0,0,10,0x85868b)
          floor(l,r,0,0,10,0x8b9095)
          for(const edge of [l,r]){
            const a=edge===l?1:-1
            quad(at(s,edge,y),at(t,edge,Y),at(t,edge,.08),at(s,edge,.08),18,0xc4cbd0,s,0,t,4)
            floor(edge+a*.01,edge+a*.012,.54,.72,0,0x00b7c6)
            floor(edge+.19*a,edge+.31*a,.012,.012,9,0xf4f2df)
            if(s%6===0)across(s,edge,edge+.11*a,y+.85,y+1.17,16,0xf7ae30)
          }
          if(s>=5238&&s<5280){
            if(s%8===0){
              for(const a of [-1,1]){
                const x=13.55,tip=(station,side)=>at(station,x+a*side,pitDip(station)+.026)
                quad(tip(s,.95),tip(s+1.18,0),tip(s+1.67,0),tip(s+.49,.95),9,0xc2f9f5)
              }
            }
            strip(s,t,l,r,-.56,-.56,18,0x5f6366)
            strip(s,t,l,r,.02,.02,20,0xaab6b9)
            for(const led of [10.85,16.8])strip(s+.06,t-.06,led,led+.23,-.63,-.63,16,0xc8f2ff)
            if(s%6===0)strip(s,s+.16,l,r,-.69,-.69,0,0x36434b)
            if(s===5238||s===5278)across(s===5238?s:t,l,r,-.56,.02,20,0xd5dadd)
          }
        }else quad(at(s,EDGE),at(s,outside),at(t,outsideNext),at(t,EDGE),10,0x85868b,EDGE,s,outside,t)
        // The driver's view through the last left-hander points across the
        // paddock. Close the outer edge of the lane and the end of the garages.
        if(s===pitFace||s===pitWallEnd)pitFacade(s)
        if(s>=pitEntry&&s<pitFace){
          wall(s,t,19.7+W,0,1.14,9,s%12<6?0xe82435:suzuka||silverstone?0xffffff:0xffce17)
          fence(s,t,19.84+W,1.14,4.52,1)
          if(silverstone)outfield(s,t,1,false,true)
          else if(!monaco&&!yas){
          strip(s,t,19.7+W,28+W,0,.6,2,0xd2ef98)
          strip(s,t,28+W,51+W,.6,7.2,2,0x9ac278)
          if(s%4===0)grove(s,1,25+W,3,51+W)
          }else wall(s,t,19.7+W,-6,0,10,0xa29c91)
        }else if(s>=pitWallEnd&&s<apronEnd){
          if(monaco||yas){
            quad(at(s,outside,-5),at(s,outside),at(t,outsideNext),at(t,outsideNext,-5),10,0x99989a)
          }else if(circuit!=='spa'){
          quad(at(s,outside),at(s,19+W,.19),at(t,19+W,.19),at(t,outsideNext),2,0xc5e989,outside,s,19+W,t)
          if(!nearRoad(at(s,32+W),21)){
            strip(s,t,19+W,46+W,.19,5.2,2,0x97bb74)
            if(!monaco&&!silverstone&&s%4===0)grove(s,1,22+W,2,46+W)
          }
          }
          if(s>=176&&!silverstone)fence(s,t,10.86+W,.9,3.95,1)
        }
        strip(s,t,EDGE+.02,EDGE+.22,.012,.012,0,0xf4f3e9)
        if(divider>8){
          strip(s,t,EDGE+.23,8.2+W,.012,.012,9,0x326952)
          for(const x of [divider,divider+.28])wall(s,t,x,0,1.03,10,0xb8b9b8)
          strip(s,t,divider,divider+.28,1.03,1.03,0,0xeeeeea)
          fence(s,t,divider,1,2.94,1)
          const label=Math.floor(s/64)%5
          if(s>=timingLine-112||s<40){
            const u=.998-s%6*.0827
            wall(s,t,divider-.051,.075,1.01,6,0xffffff,u,.506,u-.1654,.744)
            if(s%12===0)across(s-.08,divider-.24,divider+.57,1.95,2.73,6,0xffffff,.511,.513,.601,.737)
          }else{
            wall(s,t,divider-.075,.08,.97,33,0xffffff,-s/8,label+.015,-t/8,label+.985)
            strip(s,t,divider-.075,divider,.97,.98,0,0xabb5bd)
          }
          // Keep the driver's sightline to the live lap display clear.
          if(s%24===0&&Math.abs(s-(timingLine+16))>20){
            const num=(s/24)%8
            across(s,8.33+W,9.15+W,3.05,3.87,13,0xffffff,num/8+.002,.002,(num+1)/8-.002,.123)
            across(s+.02,8.68+W,8.74+W,1.08,3.22,0,0x9298a2)
          }
          if(!trench&&(s>=pitFace||s<Math.min(84,pitWallEnd))){
            strip(s,t,14.48+W,14.65+W,.018,.018,0,0xe9cd55)
            strip(s,t,15+W,19.7+W,.021,.021,10,0x6b6a70)
            // The highlighted stall is assigned to this driver's grid slot.
          }
        }
        if(!trench&&s<apronEnd){
          quad(at(s,lane-1.55,.027),at(s,lane-1.38,.027),at(t,next-1.38,.027),at(t,next-1.55,.027),0,0xf5f5f3)
        }
        if(s>=pitEntry&&s<pitWallStart){
          const guide=(d,offset=0)=>at(d,EDGE+.13+(d-pitEntry)*(silverstone?5.8/(pitWallStart-pitEntry):.095)+offset,.024)
          quad(guide(s),guide(s+1),guide(s+1,.18),guide(s,.18),0,0xffdb39)
        }else if(!pit)quad(at(s,outside,.01),at(t,outsideNext,.01),at(t,outsideNext,.89),at(s,outside,.89),7,0x98a4ae,s,.01,t,.89)
        if(s<pitWallEnd||s>=pitFace){
          const opening=s>=pitStart-6&&s<pitStart+6
          wall(s,t,31.8+W,0,12.05,20,0x878e93)
          strip(s,t,23.9+W,31.8+W,12,12,0,0x77808b)
          if(!opening)wall(s,t,19.7+W,0,4.2,6,0xffffff,-s/48,0,-t/48,.249)
          wall(s,t,19.7+W,4.2,12,8,0x536676,s,.1,t,2.1)
          for(const y of [4.2,8.1,12]){
            strip(s,t,16.8+W,24+W,y,y,21,0x343a40);wall(s,t,16.8+W,y,y+.52,20,0xd2d5db)
            strip(s,t,16.61+W,16.84+W,y+.51,y+.51,0,0xf3f5fa)
            if(s%6===0&&y<12)quad(at(s,17+W,y+.49),at(s,17.19+W,y+.49),at(s,18.67+W,y+3.9),at(s,18.48+W,y+3.9),0,0xaebcc9)
          }
          wall(s,t,16.75+W,4.34,4.49,0,silverstone?0x173366:yas?0x00cbd2:0xe12429)
          for(const y of [8.63,12.55]){
            wall(s,t,16.85+W,y,y+.069,0,0x404953)
            wall(s,t,16.85+W,y+.59,y+.644,0,0x525d68)
            if(s%4===0)wall(s,s+.07,16.85+W,y,y+.61,0,0x555c65)
          }
          if(silverstone)wing(s,t)
          if(s%28===0){
            across(s,17.27+W,17.34+W,12.5,16.3,0,0xa6b2c0)
            const cloth=(u,v)=>at(s+1.92*u,17.32+W,15.01+v*1.19)
            for(let k=0;k<12;k++){
              const u=k/12,U=(k+1)/12
              const ink=suzuka?0xffffff:monaco?0xf12339:yas?k<3?0xe3283b:0x087a44:silverstone?0x15326f:[0x111623,0xffd629,0xf12339][k>>2]
              quad(cloth(u,0),cloth(U,0),cloth(U,1),cloth(u,1),28,ink,u,0,U,1)
            }
          }
          if(!opening&&!trench&&s%6===0){
            wall(s,s+.35,18.8+W,0,12,10,0x919597)
            across(s,18.8+W,19.7+W,0,4.2,10,0x4b5056)
            across(s-.02,18.8+W,19.7+W,0,.33,10,0x202128)
            across(s-.02,18.8+W,19.7+W,2.61,2.77,10,0xdd2135)
            across(s-.02,18.81+W,18.87+W,.33,4.2,10,0xb4b7bf)
            // A boxed cantilever, gussets and a recessed light under each bay.
            strip(s,s+.35,16.8+W,19.66+W,4.04,4.04,0,0x495260)
            wall(s,s+.35,16.8+W,4.04,4.2,0,0xc6cfd5)
            for(const u of [s,s+.35]){
              across(u,16.8+W,19.66+W,4.04,4.195,0,0x75818e)
              quad(at(u,18.8+W,3.1),at(u,18.8+W,3.32),at(u,17.34+W,4.04),at(u,17.02+W,4.04),0,0x9daab8)
            }
            strip(s+.55,s+5.8,18.03+W,18.48+W,4.08,4.08,0,0x131a24)
            wall(s+.55,s+5.8,18.04+W,4.08,4.18,0,0x343d4a)
            strip(s+.7,s+5.65,18.1+W,18.4+W,4.055,4.055,16,0xccdeee)
            for(const z of [4.75,8.66]){
              strip(s+.1,s+5.87,17.04+W,17.56+W,z+.02,z+.02,0,0x48515d)
              wall(s+.1,s+5.87,17.04+W,z-.04,z+.02,0,0x8999a6)
              wall(s+.2,s+5.77,17.06+W,z-.11,z-.05,35,0xffdfbd)
            }
            strip(s,s+5.98,16.5+W,19.57+W,.035,.035,10,0x474852)
            strip(s,s+.15,16.7+W,19.57+W,.039,.039,10,0xe6e6ce)
          }
        }
        continue
      }
      if(silverstone){silverstoneEdge(s,t,a,turn,sand,pit);continue}
      if(onDeck(s)){deck(s,t,a);continue}
      strip(s,t,a*EDGE,a*(7.18+W),0,turn?.065:0,9,turn?(s%4?(suzuka?0xffffff:0xffd12e):0xe32138):0x247f65,L,R)
      strip(s,t,a*(7.18+W),a*(8.1+W),turn?.065:0,0,9,turn?0x28a584:0x247f65,L,R)
      if(turn)strip(s,t,a*(7.18+W),a*(7.24+W),.069,.061,9,0xe1e7da)
      // Painted escape strip outside the climb through Eau Rouge. The
      // boundary follows the turn while the inside bank remains grass.
      if(circuit==='spa'&&a<0&&s>=892&&s<1154){
        const lines=[8.1,8.28,9.61,9.81,10.45,11.84,12.74,14]
        const colors=[0xeee8dd,0xbb2433,0xfff1dc,0xe4aa20,0xd03639,0xedc42a,0x972937]
        const point=(u,r)=>{
          const k=(r-8.1)/5.9,wave=Math.sin(k*Math.PI)*Math.sin((u-940)*.045)*.85
          return at(u,-(r+W+wave),.03*k)
        }
        for(let i=0;i<colors.length;i++){
          const l=lines[i],r=lines[i+1]
          quad(point(s,l),point(s,r),point(t,r),point(t,l),9,colors[i],-l,s,-r,t,L,R)
        }
      }else strip(s,t,a*(8.1+W),a*(14+W),0,.03,sand?3:2,sand?0xfff5e3:0xcaf495,L,R)
      strip(s,t,a*(14+W),a*(25+W),.03,1.2,2,0xb9d580)
      wall(s,t,a*(25+W),-9,1.2,2,0x879963)
      const approach=byOverpass(s)
      const wideBank=!approach&&!underpass(s)&&!nearRoad(at(s,a*(39+W)),29)
      if(wideBank){
        const inner=a*(25+W),outer=a*(56+W),h=bankCrest(s,a),H=bankCrest(t,a)
        quad(at(s,inner,1.2),at(s,outer,h),at(t,outer,H),at(t,inner,1.2),2,0x91b675,inner,s,outer,t)
        quad(at(s,outer,-14),at(t,outer,-14),at(t,outer,H),at(s,outer,h),2,0x6c8a52,s,-14,t,h)
      }
      const x=a*RAIL, barrier=pit||turn||sand
      if(approach){
        wall(s,t,x,0,.97,7,0xdde1dc)
        wall(s,t,x-a*.04,.76,.96,0,0x31685f)
        if(s%8===0)across(s,x-a*.07,x+a*.13,.84,1.08,0,0xffbd31)
      }else if(barrier){
        wall(s,t,x,0,1.12,pit?9:22,pit?0xd1d1cb:(s%12<6?0xe12431:suzuka?0xffffff:0xfed12a))
        strip(s,t,x,x+a*.46,1.12,1.12,0,pit?0xffffff:0xc5b79d)
      }else wall(s,t,x,.05,.93,7,0xa8b1bf)
      fence(s,t,x+a*.13,.95,4.15,a)
      if(a<0&&hasStand(s))stand(s,t)
      if(approach){
        // Close the wing walls between the abutments and the earth banks.
        if(t===overpass.start||s===overpass.end)
          across(t===overpass.start?t:s,a*14.5,a*(25+W),-12,1.2,20,0xaba899,0,0,11,12)
        continue
      }
      sidePanel(s,t,a,x,.09,pit?1.04:.99)
      if(underpass(s))continue
      if(s%lampSpacing===0)floodlight(s,a*lampX)
      if(a<0&&hasStand(s)||suzuka&&Math.abs(s-5520)<110)continue
      if(s%4===0)grove(s,a,(pit?31:21)+W,3,(wideBank?56:25)+W)
    }
    if(spans.has(s)&&!(monaco&&s===crossing))bridge(s,spans.get(s))
    if(s===pitEntry-16||s===pitFace||s===pitWallEnd-2){
      const exit=s===pitWallEnd-2
      const x=exit||s===pitFace?8.34+W:9.5+W
      across(s,x-.07,x+.07,0,3.9,0,0x576275)
      if(exit){
        across(s,x,14.6,3.77,3.96,0,0x576275)
        across(s-.11,10.43,14.6,3.06,4,13,0xffffff,.54,.126,.999,.249)
      }
      else across(s-.11,x-1.68,x+1.68,3.1,4,13,0xffffff,0,.126,.391,.249)
      if(s===pitFace)across(s-.12,x-.57,x+.57,1.84,2.98,13,0xffffff,.394,.126,.521,.249)
    }
    if(drsZones.some(zone=>Math.floor(zone.start/2)*2===s)){
      strip(s,s+.18,-(EDGE-.07),EDGE-.07,.021,.021,0,0xf2f3ef)
    }
  }
  offsets.push(index.length)
  return {position:new Float32Array(pos),uv:new Float32Array(uv),tint:new Float32Array(tint),layer:new Float32Array(layer),index:layer.length>65535?new Uint32Array(index):new Uint16Array(index),offsets:new Uint32Array(offsets)}
}

// Wire and foliage have holes, and a shader that can discard makes the GPU
// shade surfaces that end up hidden (tile-based ones such as Apple's most of
// all). Index them apart so the road and buildings can be drawn without it.
export const isCutout=id=>id===4||id===5
export const isGround=id=>id===1||id===2||id===3||id===9||id===10
const family=id=>id===4?3:id===5?1:isGround(id)?2:0
export function separate(mesh){
  const {index,layer,offsets}=mesh,parts=[0,1,2,3].map(()=>({index:[],offsets:[]}))
  // Whole districts come before the first station of the far backdrop.
  let k=0
  for(const end of offsets){
    for(;k<end;k+=3)parts[family(layer[index[k]])].index.push(index[k],index[k+1],index[k+2])
    for(const part of parts)part.offsets.push(part.index.length)
  }
  const [solid,cut,ground,wire]=parts,list=a=>new index.constructor(a)
  return {...mesh,index:list(solid.index),offsets:new Uint32Array(solid.offsets),
    groundIndex:list(ground.index),groundOffsets:new Uint32Array(ground.offsets),
    wireIndex:list(wire.index),wireOffsets:new Uint32Array(wire.offsets),
    cutIndex:list(cut.index),cutOffsets:new Uint32Array(cut.offsets)}
}

async function asset(loader,url,fallback){
  try{return await loader.loadAsync(url)}catch{
    try{return await loader.loadAsync(url+'?retry=1')}catch{
      if(!fallback)return null
      const tex=new T.DataTexture(new Uint8Array(fallback),1,1)
      tex.needsUpdate=true
      return tex
    }
  }
}
export const markerPlan=[...brakingBoards.flatMap(([corner,side])=>[150,100,50].map(n=>({s:wrap(corner-n),side,label:String(n)}))),
  ...drsZones.map(({start})=>({s:start,side:-1,label:'DRS'}))]

// Nearness to the circuit's own quay: 1 against the wall, 0 from 60 m out.
function shoreline(){
  const cell=16,pad=80,points=[]
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity
  for(let s=0;s<length;s+=8){
    const p=at(s,0);points.push(p.x,p.z)
    x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);z0=Math.min(z0,p.z);z1=Math.max(z1,p.z)
  }
  x0-=pad;z0-=pad
  const w=Math.ceil((x1+pad-x0)/cell),h=Math.ceil((z1+pad-z0)/cell),data=new Uint8Array(w*h)
  for(let k=0;k<points.length;k+=2){
    const cx=(points[k]-x0)/cell,cz=(points[k+1]-z0)/cell,r=5
    for(let j=Math.max(0,Math.floor(cz)-r);j<Math.min(h,cz+r);j++)for(let i=Math.max(0,Math.floor(cx)-r);i<Math.min(w,cx+r);i++){
      const near=255*Math.min(1,Math.max(0,1-(Math.hypot(i+.5-cx,j+.5-cz)*cell-16)/60))
      if(near>data[j*w+i])data[j*w+i]=near
    }
  }
  const texture=new T.DataTexture(data,w,h,T.RedFormat)
  texture.minFilter=texture.magFilter=T.LinearFilter;texture.unpackAlignment=1;texture.needsUpdate=true
  return {texture,reach:new T.Vector4(x0,z0,1/(w*cell),1/(h*cell))}
}

export async function landscape(scene,software,invalidate,coverage,maxAniso=8,racingLine,labelAniso=maxAniso){
  const loader=new T.TextureLoader()
  const colors=[[110,111,112,255],[79,119,55,255],[183,160,120,255],[32,62,38,0]]
  const base=import.meta.env.BASE_URL
  const [road,grass,sand,trees,aggregate,concrete,pitSurface,sponsors]=await Promise.all([
    ...['road','grass','sand','forest'].map((n,i)=>asset(loader,base+n+'.webp',colors[i])),
    asset(loader,base+'aggregate.webp',[128,128,196,255]),
    asset(loader,base+'cladding.webp',[176,176,176,255]),asset(loader,base+'pit-surface.webp',[96,96,96,255]),
    asset(loader,base+'sponsors-'+circuit+'.webp')
  ])
  for(const tex of [grass,sand,trees])tex.colorSpace=T.SRGBColorSpace
  for(const tex of [road,grass,sand]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=software?1:Math.min(16,maxAniso)}
  for(const tex of [aggregate,concrete,pitSurface]){tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=software?1:Math.min(4,maxAniso)}
  const mat=new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,lights:true,uniforms:{...T.UniformsUtils.clone(T.UniformsLib.lights),asphalt:{value:road},grass:{value:grass},sand:{value:sand},trees:{value:trees},labels:{value:signs()},media:{value:boards(sponsors?.image,software?1:Math.min(16,labelAniso))},haze:{value:.0000041},gridLights:{value:0},gridGreen:{value:0},sunDir:{value:new T.Vector3(-.94,1.05,.08).normalize()},fogColor:{value:new T.Vector3(.74,.813,.87)},skyTint:{value:new T.Vector3(1,1,1)},wet:{value:0},rainFog:{value:0},lightLevel:{value:1},sunPower:{value:1},uTime:{value:0},uRain:{value:0},uLamp:{value:0}}})
  mat.uniforms.detailMaps={value:new T.Vector3()}
  const display=pitDisplay()
  mat.uniforms.liveTiming={value:display.texture};mat.uniforms.marshalLight={value:new T.Vector3()}
  mat.uniforms.media.value.anisotropy=software?1:Math.min(16,labelAniso)
  mat.uniforms.labels.value.anisotropy=mat.uniforms.media.value.anisotropy
  mat.uniforms.uWind={value:0}
  const wind={uWind:mat.uniforms.uWind,uTime:mat.uniforms.uTime,uRain:mat.uniforms.uRain}
  const depth=new T.ShaderMaterial({vertexShader:depthVertex,fragmentShader:depthPixel,side:T.DoubleSide,uniforms:{trees:{value:trees},...wind}})
  mat.alphaToCoverage=coverage;mat.defines={CUTOUT:1}
  const variant=defines=>new T.ShaderMaterial({vertexShader:vert,fragmentShader:frag,side:T.DoubleSide,lights:true,uniforms:mat.uniforms,defines})
  const solidMat=variant({}),groundMat=variant({GROUND:1}),clipMat=variant({CLIP:1})
  // Draw wire after opaque foliage. Shared vertex buffers and shared shader
  // program, with continuous coverage even on single-sample mobile targets.
  const wireMat=variant({CUTOUT:1})
  wireMat.transparent=true;wireMat.depthWrite=false;wireMat.forceSinglePass=true
  const solidDepth=new T.ShaderMaterial({vertexShader:solidDepthVertex,fragmentShader:solidDepthPixel,side:T.DoubleSide,uniforms:wind})
  const solids=new Set()
  Object.assign(mat.uniforms,{racingLine:{value:racingLine},aggregate:{value:aggregate},concrete:{value:concrete},pitSurface:{value:pitSurface}})
  const field=snowField(),ruts=new T.DataTexture(field.pixels,lanes,stations)
  ruts.minFilter=ruts.magFilter=T.LinearFilter;ruts.wrapT=T.RepeatWrapping;ruts.needsUpdate=true
  mat.uniforms.ruts={value:ruts};mat.uniforms.winter={value:new T.Vector3()}
  let printClock=0
  mat.uniforms.coverage={value:Number(coverage)}
  mat.uniforms.exitLight={value:0}
  mat.uniforms.lean={value:0}
  Object.assign(mat.uniforms,cloudUniforms)
  Object.assign(mat.uniforms,{skyCube:{value:null},cubeOn:{value:0}})
  const reflection=wetReflection(scene,mat.uniforms,clipped=>{
    // The road mirror cuts everything below the road. The ground itself is
    // not on its layer.
    for(const mesh of solids)mesh.material=clipped?clipMat:solidMat
  })
  // One narrow, front-facing shaft per mast keeps overlapping lights from
  // piling up. Depth hides it behind scenery and fog fades it into the distance.
  const beams=(()=>{
    const pos=[],uv=[],index=[],lenses=[]
    const segs=12,rings=4
    const axis=new T.Vector3(),sideV=new T.Vector3(),upV=new T.Vector3(),center=new T.Vector3(),top=new T.Vector3(),bottom=new T.Vector3(),ref=new T.Vector3(0,0,1)
    const addCone=(ts,side)=>{
      top.copy(at(ts,side*(lampX-.1),lampHeight-.42))
      lenses.push(top.x,top.y+.36,top.z)
      bottom.copy(at(ts,side*(lampX-5.2),.04))
      axis.copy(bottom).sub(top)
      const L=axis.length();axis.divideScalar(L)
      sideV.crossVectors(axis,ref);if(sideV.lengthSq()<1e-6)sideV.set(1,0,0);sideV.normalize();upV.crossVectors(sideV,axis).normalize()
      const base=pos.length/3
      for(let j=0;j<=rings;j++){
        const t=j/rings
        center.copy(top).addScaledVector(axis,L*t)
        const rad=.25+Math.pow(t,.8)*3.75
        for(let k=0;k<=segs;k++){
          const a=k/segs*Math.PI*2,cs=Math.cos(a)*rad,sn=Math.sin(a)*rad
          pos.push(center.x+sideV.x*cs+upV.x*sn,center.y+sideV.y*cs+upV.y*sn,center.z+sideV.z*cs+upV.z*sn)
          uv.push(k/segs,t)
        }
      }
      for(let j=0;j<rings;j++)for(let k=0;k<segs;k++){
        const a=base+j*(segs+1)+k,b=a+segs+1
        index.push(a,b,a+1,a+1,b,b+1)
      }
    }
    for(let s=0;s<length;s+=lampSpacing)for(const side of [-1,1]){
      if((monaco&&s>=1480&&s<1900)||underpass(s)||byOverpass(s))continue
      if(side===1&&(s>=pitEntry||s<apronEnd))continue
      addCone(s,side)
    }
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geo.setIndex(index);geo.computeVertexNormals()
    const material=new T.ShaderMaterial({transparent:true,depthWrite:false,depthTest:true,fog:false,
      uniforms:{uLamp:{value:0},uRain:{value:0}},
      vertexShader:`varying vec2 vUv;varying vec3 vN,vV;varying float vD;
        void main(){vUv=uv;vec4 mv=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=-mv.xyz;vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
      fragmentShader:`uniform float uLamp,uRain;
        varying vec2 vUv;varying vec3 vN,vV;varying float vD;
         void main(){
           if(vD<3.||vD>156.)discard;
           float facing=max(0.,dot(normalize(vN),normalize(vV)));
           float shape=facing*facing*smoothstep(.04,.21,vUv.y)*(1.-smoothstep(.58,1.,vUv.y));
           float fade=smoothstep(3.,12.,vD)*(1.-smoothstep(65.,156.,vD));
           float a=shape*fade*mix(.19,.09,smoothstep(.04,.55,uRain))*uLamp;
           gl_FragColor=vec4(vec3(.96,.88,.73),a);
        }`})
    const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;mesh.renderOrder=2;mesh.visible=false;mesh.layers.enable(1);scene.add(mesh)
    // One depth-tested billboard batch instead of blurring the whole frame.
    const halos=new T.InstancedBufferGeometry(),quad=new T.PlaneGeometry(2,2)
    halos.setIndex(quad.index);halos.setAttribute('position',quad.attributes.position)
    halos.setAttribute('centerPos',new T.InstancedBufferAttribute(new Float32Array(lenses),3))
    halos.instanceCount=lenses.length/3
    const bloom=new T.Mesh(halos,new T.ShaderMaterial({uniforms:material.uniforms,
      transparent:true,depthWrite:false,blending:T.AdditiveBlending,toneMapped:false,
      vertexShader:`attribute vec3 centerPos; varying vec2 local; varying float gain;
        void main(){
          vec4 center=modelViewMatrix*vec4(centerPos,1.);
          float d=-center.z;
          gain=smoothstep(3.,14.,d)*(1.-smoothstep(64.,205.,d));
          local=position.xy;
          center.xy+=local*vec2(5.3,4.3);center.z+=.32;
          gl_Position=projectionMatrix*center;
        }`,
      fragmentShader:`uniform float uLamp,uRain; varying vec2 local; varying float gain;
        void main(){
          float r=dot(local,local);
          float glow=.36*exp(-r*22.)+(.12+.13*uRain)*exp(-r*4.8);
          float streak=.17*exp(-abs(local.y)*38.-local.x*local.x*3.7);
          gl_FragColor=vec4(1.,.88,.7,(glow+streak)*gain*uLamp);
        }`}))
    bloom.frustumCulled=false;bloom.renderOrder=3;bloom.layers.enable(1);mesh.add(bloom)
    return mesh
  })()
  // A single level water surface cannot fold over a neighbouring street.
  if(yas||monaco){
    scene.add(makeSea(mat.uniforms,waterField,yas?0x0e7f8d:0x0d4f68,yas?.5:2.48,shoreline(),pitExcavation))
  }
  const chunks=new Map(),pending=new Set(),uploads=new Map()
  // Nearest first: built surfaces, the ground they stand on, then holes.
  const groundOrder=1000
  const cutOrder=2000
  let wanted=new Set(),ready
  const initial=new Promise(done=>ready=done)
  function addGeometry(attributes){
    const shared=new T.BufferGeometry()
    for(const name of ['position','uv','tint','layer'])shared.setAttribute(name,new T.BufferAttribute(attributes[name],name==='uv'?2:name==='layer'?1:3))
    shared.computeBoundingSphere()
    return [['index','offsets',solidMat,solidDepth],['groundIndex','groundOffsets',groundMat,solidDepth],['cutIndex','cutOffsets',mat,depth],['wireIndex','wireOffsets',wireMat,depth]].filter(([index])=>attributes[index].length).map(([index,offsets,material,shadow])=>{
      const geo=new T.BufferGeometry()
      Object.assign(geo.attributes,shared.attributes);geo.boundingSphere=shared.boundingSphere
      geo.setIndex(new T.BufferAttribute(attributes[index],1))
      const obj=new T.Mesh(geo,material);obj.userData.offsets=attributes[offsets];obj.layers.enable(material===groundMat?3:1);scene.add(obj)
      obj.castShadow=true;obj.receiveShadow=true;obj.customDepthMaterial=shadow
      if(material===solidMat)solids.add(obj)
      else obj.renderOrder=obj.userData.order=material===mat?cutOrder:material===wireMat?-2000:groundOrder
      return obj
    })
  }
  // The far districts sit behind every nearby section.
  for(const obj of addGeometry(separate(chunk(0,length,true))))obj.renderOrder+=900
  function receive(n,attributes){
    if(!pending.delete(n)||!wanted.has(n))return
    if(!ready){uploads.set(n,attributes);invalidate();return}
    chunks.set(n,addGeometry(attributes))
    invalidate()
    if(chunks.has(0)&&chunks.has(1)&&chunks.has(chunkCount-1)){ready();ready=null}
  }
  // Embedded browsers can block module workers. Keep the same mesh generator available locally.
  const workers=[]
  let nextWorker=0
  function stopWorkers(){
    for(const worker of workers)worker.terminate()
    workers.length=0
  }
  function local(n){
    setTimeout(()=>{
      if(!wanted.has(n)){pending.delete(n);return}
      if(pending.has(n))receive(n,separate(chunk(n*200,n===chunkCount-1?length:n*200+200)))
    },0)
  }
  function fallback(event){
    event?.preventDefault?.()
    stopWorkers()
    for(const n of pending)local(n)
  }
  try{
    const count=!software&&navigator.hardwareConcurrency>=8&&(navigator.deviceMemory??4)>=8?2:1
    for(let i=0;i<count;i++){
      const worker=new Worker(new URL('./chunks.js',import.meta.url),{type:'module',name:circuit})
      workers.push(worker)
      worker.onerror=worker.onmessageerror=fallback
      worker.onmessage=({data})=>receive(data.n,data.attributes)
    }
  }catch{fallback()}
  let last=-1
  // Keep only the local section and a look-ahead buffer resident on the GPU.
  function update(s,far,sideView=false,gridRed=0,gridGreen=0,speed=0){
    const base=Math.min(chunkCount-1,Math.floor(wrap(s)/200)),fast=speed>62
    const key=base*40+far*4+Number(sideView)+2*Number(fast)
    if(uploads.size){
      let best,score=Infinity
      for(const n of uploads.keys()){
        const gap=wrap(n*200+100-s+length/2)-length/2
        const cost=Math.abs(gap-speed*.75)
        if(cost<score){score=cost;best=n}
      }
      chunks.set(best,addGeometry(uploads.get(best)));uploads.delete(best);invalidate()
    }
    const distance=far===3?(software?305:395):736
    mat.uniforms.lean.value=Number(far===3)
    mat.uniforms.haze.value=1.62/(distance*distance)
    mat.uniforms.gridLights.value=gridRed
    mat.uniforms.gridGreen.value=gridGreen
    // Looking across the straight from the garage exposes track behind the car too.
    const behind=sideView?310:monaco?160:32
    // At the figure eight, distance along the lap alone would clip the
    // other road. Render a continuous section on both sides of its span.
    const other=suzuka?(Math.abs(s-overpass.lower)<390?overpass.upper:
      Math.abs(s-overpass.upper)<390?overpass.lower:null):null
    for(const [n,parts] of chunks){
      const delta=wrap(n*200-s+length/2)-length/2
      const branch=other-n*200
      const crossing=other!==null&&branch> -158&&branch<358
      const rear=other!==null?Math.max(behind,145):behind
      const start=Math.max(0,Math.floor((crossing?branch-158:-delta-rear)/2))
      for(const obj of parts){
        const offsets=obj.userData.offsets
        const end=Math.min(offsets.length-1,Math.ceil((crossing?branch+158:distance-delta)/2))
        const from=offsets[start],count=end>start?offsets[end]-from:0
        obj.visible=count>0
        // Flat ground casts nothing. Only the pit wall shares its material.
        obj.castShadow=obj.material!==wireMat&&(crossing||(delta<80&&delta> -277))&&(obj.material!==groundMat||n*200>=pitEntry-200||n*200<apronEnd)
        if(obj.visible){obj.geometry.setDrawRange(from,count);obj.renderOrder=Math.round(delta)+(obj.userData.order||0)}
      }
    }
    if(key===last)return
    last=key;wanted=new Set()
    function request(n){
      wanted.add(n)
      if(!chunks.has(n)&&!pending.has(n)&&!uploads.has(n)){pending.add(n);if(workers.length)workers[nextWorker++%workers.length].postMessage(n);else local(n)}
    }
    // Prioritise the road under the car and through the next bend before
    // spending worker time on the outer edges of the prefetch window.
    request(base)
    request((base+1)%chunkCount)
    request((base+chunkCount-1)%chunkCount)
    if(suzuka)for(const [here,there] of [[overpass.lower,overpass.upper],[overpass.upper,overpass.lower]]){
      if(Math.abs(base*200+100-here)>650)continue
      const centre=Math.floor(there/200)
      request(centre);request(centre-1);request(centre+1)
    }
    for(let i=2;i<=far+1+Number(fast);i++)request((base+i)%chunkCount)
    request((base+chunkCount-2)%chunkCount)
    if(sideView)request((base+chunkCount-3)%chunkCount)
    for(const n of uploads.keys())if(!wanted.has(n))uploads.delete(n)
    for(const [n,parts] of chunks)if(!wanted.has(n)){
      for(const obj of parts){scene.remove(obj);obj.geometry.dispose();solids.delete(obj)}
      chunks.delete(n)
    }
  }
  update.reflect=reflection.update
  update.field=field
  // Sections on the GPU, and sections still being built or waiting for upload.
  update.streaming=()=>({resident:chunks.size,loading:pending.size+uploads.size})
  update.uniforms=mat.uniforms
  update.setConditions=(env,dt=0,exitLight=0,car,flags)=>{
    const u=mat.uniforms
    display.paint(env.time,car)
    const panel=u.marshalLight.value
    if(flags?.level){
      const global=flags.level>=3
      const flash=(u.uTime.value*(flags.level>1?2:1))%1<.68?1:.25
      panel.set(global||flags.job?flash:0,flags.job?.s??0,global?length:flags.level===1?170:220)
    }else panel.x=flags?.green>0?-1:0
    u.exitLight.value=exitLight
    u.winter.value.set(env.snowCover,env.slush,env.iceRisk)
    printClock+=dt
    if(printClock>=.1&&field.dirty.size){
      printClock=0
      if(field.dirty.size<180)for(const i of field.dirty)ruts.addUpdateRange(i*lanes*4,lanes*4)
      else ruts.clearUpdateRanges()
      field.dirty.clear();ruts.needsUpdate=true
    }
    u.sunDir.value.set(env.sunDir[0],env.sunDir[1],env.sunDir[2])
    u.fogColor.value.set(env.fogColor[0],env.fogColor[1],env.fogColor[2])
    u.skyTint.value.set(env.skyTint[0],env.skyTint[1],env.skyTint[2])
    // A surface film reflects before enough water collects for aquaplaning.
    u.wet.value=Math.max(env.wet,.34*Math.sqrt(env.rain));u.rainFog.value=env.rainFog;u.lightLevel.value=env.lightLevel;u.sunPower.value=env.sunPower
    u.uWind.value=env.wind*(silverstone?1.18:1);u.uRain.value=env.rain;u.uTime.value+=dt
    u.uLamp.value=env.lamp
    const bu=beams.material.uniforms
    bu.uLamp.value=env.lamp;bu.uRain.value=env.rain
    beams.visible=env.lamp>.015
  }
  update.detail=trackDetail(mat.uniforms,path=>loader.loadAsync(path),invalidate)
  update.dispose=()=>{
    update.detail(false)
    stopWorkers()
    wanted.clear();pending.clear();uploads.clear()
    for(const tex of [racingLine,road,grass,sand,trees,aggregate,concrete,pitSurface,mat.uniforms.labels.value,mat.uniforms.media.value])tex.dispose()
    wireMat.dispose();display.texture.dispose();ruts.dispose();reflection.dispose();depth.dispose();solidDepth.dispose()
  }
  update(pitStart,3)
  const timeout=setTimeout(fallback,4500)
  await initial;clearTimeout(timeout)
  return update
}
