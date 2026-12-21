import {paintedTexture,type,sides,monocoqueMap,engineMap,sidepodMap,wingMap,rearFlapMap,sponsorMap,cockpitMap} from './apx-livery.js'
import {papayaMap} from './papaya.js'

// Draw into the actual loft UVs. The long axis runs from the tail to the nose.
const white='#f7f9ff',carbon='#10121a',navy='#172947',red='#d60d2c',sun='#ffda16',scarlet='#fa233a'
const original={nose:monocoqueMap,engine:engineMap,pod:sidepodMap,front:()=>wingMap(0),flap:()=>wingMap(1),
  rear:rearFlapMap,inner:()=>sponsorMap('Expensify'),end:()=>sponsorMap('IWC'),cockpit:cockpitMap}
function disk(g,x,y,r,color){
  g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
}
function badge(g,x,y,r){
  disk(g,x,y,r,'#0873c5')
  g.save();g.translate(x,y);g.transform(1,0,-.31,1,0,0)
  type(g,'hp',0,0,1.55*r,1.18*r,white,'Arial',700);g.restore()
}
function shell(g,x,y,r){
  g.save();g.translate(x,y);g.scale(r/50,r/50)
  const outline=new Path2D('M-33 42L-36 26L-50 17C-56 -72 56 -72 50 17L36 26L33 42Z')
  g.strokeStyle=white;g.lineWidth=6;g.stroke(outline);g.fillStyle='#ed2024';g.fill(outline)
  for(let i=-3;i<=3;i++){
    g.save();g.translate(0,36);g.rotate(i*.296)
    g.beginPath();g.moveTo(i*8,0);g.quadraticCurveTo(-13,-77,0,-77+3*i*i);g.quadraticCurveTo(12,-76,i*8+4,0);g.fillStyle=sun;g.fill();g.restore()
  }
  g.restore()
}
function shield(g,x,y){
  g.save();g.translate(x,y)
  g.fillStyle=sun;g.fill(new Path2D('M-40 -58H40Q46 44 0 61Q-46 44 -40 -58Z'))
  for(const [i,c] of ['#139458',white,red].entries()){g.fillStyle=c;g.fillRect(-40+27*i,-56,27,7)}
  g.fillStyle=carbon;g.fill(new Path2D('M-11 -35L-4 -47L-1 -40Q16 -38 10 -11L21 14L30 -6L27 24L14 28L4 17L18 38H10L-6 21L-1 8L-15 -13L-30 -9L-18 -25L-3 -17L-7 -31L-23 -24L-27 -33Z'))
  g.restore()
}
function bull(g,s){
  g.save();g.scale(s,1)
  disk(g,48,-12,140,sun)
  const outline=new Path2D('M330 47L281 62L246 48L181 59L141 37L114 54L51 41L-8 52L-61 36L-88 47L-118 81L-150 77L-179 94L-203 88L-210 71L-246 66L-231 56L-206 50L-197 30L-235 9L-247 -20L-218 2L-182 6L-163 -7L-192 -26L-149 -21L-127 -48Q-98 -100 -41 -81L41 -60L111 -76L157 -72Q219 -49 253 -74L271 -91L311 -81L283 -58L261 -62Q234 -25 185 -42L240 -13L261 2L333 20L339 34L258 25L198 10L164 0L199 29L252 25L290 46Z')
  g.strokeStyle='#ffdc36';g.lineJoin='round';g.lineWidth=10;g.stroke(outline);g.fillStyle='#ed1232';g.fill(outline)
  g.fillStyle='#ffcc25';g.fill(new Path2D('M-185 32l21 1 -14 9Z M-140 -22Q-100 -13 -119 32Q-93 -8 -140 -22 M85 -41L143 -50L102 -45L92 -10Z M-93 34L-35 73L-50 89L-117 62Z'))
  g.restore()
}
function base(g,color){g.fillStyle=color;g.fillRect(0,0,g.canvas.width,g.canvas.height)}
export function teamMap(team,part){
  if(team==='apex')return original[part]()
  if(team==='mclaren')return papayaMap(part)
  const f=team==='ferrari',paint=f?red:navy
  if(part==='nose')return paintedTexture(1024,3072,g=>{
    base(g,paint)
    const at=z=>3072*(2.1-z)/4.82
    for(const z of [-1.84,-1.52,-.88]){
      g.strokeStyle='#08091070';g.lineWidth=2;g.beginPath();g.moveTo(188,at(z));g.quadraticCurveTo(512,at(z)+24,836,at(z));g.stroke()
    }
    if(f){
      type(g,'44',512,at(-1.71),207,142);shell(g,512,at(-1.99),76)
      type(g,'aws',512,at(-2.19),119,35);type(g,'IBM',512,at(-2.33),132,29)
      type(g,'PIRELLI',512,at(-2.45),146,22);type(g,'UniCredit',512,at(-2.55),136,24)
      type(g,'FERRARI',512,at(-1.38),171,31);shield(g,512,at(-1.15))
      sides(g,229,at(-1.06),()=>{type(g,'RICHARD MILLE',0,0,326,27);shield(g,202,0)})
    }else{
      g.fillStyle=sun;g.fill(new Path2D('M198 2776L358 2734L427 2787L597 2787L666 2734L826 2776V3011H198Z'))
      type(g,'1',512,at(-1.59),113,189,scarlet)
      type(g,'Red Bull',512,at(-.95),183,46,scarlet)
      type(g,'ORACLE',512,at(-1.17),165,28);type(g,'VISA',512,at(-1.89),112,27)
      type(g,'zoom',512,at(-2.025),150,34);type(g,'Mobil 1',512,at(-2.17),129,27)
      sides(g,227,at(-1.13),()=>type(g,'ORACLE',0,0,260,42))
      sides(g,209,at(-2.29),s=>{g.scale(.29,.35);bull(g,s)})
    }
  })
  if(part==='engine')return paintedTexture(1024,1536,g=>{
    base(g,paint)
    if(f){
      g.fillStyle=white;g.fill(new Path2D('M0 310Q512 948 1024 310V998Q512 1562 0 998Z'))
      g.strokeStyle=white;g.lineWidth=14;g.stroke(new Path2D('M0 1049Q512 1613 1024 1049'))
      sides(g,174,964,()=>badge(g,0,0,99))
      sides(g,178,475,()=>type(g,'44',0,0,174,106))
      type(g,'44',512,545,137,142)
    }else{
      g.fillStyle=sun;g.fill(new Path2D('M365 1536L445 806L579 806L659 1536Z'))
      sides(g,149,968,s=>{g.scale(1.42,.81);bull(g,-s)})
      sides(g,210,351,()=>type(g,'1',0,0,54,93,scarlet))
    }
  })
  if(part==='pod')return paintedTexture(1024,1536,g=>{
    base(g,paint)
    for(const s of [-1,1]){
      g.save();g.translate(512,0);g.scale(s,1)
      g.fillStyle=carbon;g.fill(new Path2D('M49 0Q211 398 299 939L320 1536H512V0Z'))
      g.strokeStyle=f?'#850d23':scarlet;g.lineWidth=f?4:9;g.stroke(new Path2D('M94 0Q217 633 125 1476'));g.restore()
    }
    sides(g,221,1093,()=>{
      if(f){shell(g,182,0,75);type(g,'CEVA',-24,-19,157,31);type(g,'Ferrari',-255,0,208,57,white,'Georgia')}
      else type(g,'ORACLE',0,4,614,86,white,'Arial',500)
    })
    sides(g,110,809,()=>type(g,f?'UniCredit':'Red Bull',0,0,370,62,f?white:scarlet))
    sides(g,98,1305,()=>type(g,f?'IBM':'HONDA',0,0,149,28))
  })
  if(part==='front'||part==='flap')return paintedTexture(2048,192,g=>{
    const top=part==='flap'
    base(g,f&&top?white:carbon)
    for(const x of [451,1597]){
      if(f&&top)badge(g,x,122,55)
      else type(g,f?'HCLSoftware':top?'Mobil 1':x<512?'Red':'Bull',x,122,top?403:562,f?64:top?59:88,f||top?white:scarlet)
    }
  })
  if(part==='cockpit')return paintedTexture(2048,512,g=>{
    base(g,paint)
    g.fillStyle=carbon;g.fillRect(0,0,2048,24)
    for(const s of [-1,1]){
      const x=1024+487*s
      type(g,f?'Ferrari':'ORACLE',x,175,310,74,white,f?'Georgia':'Arial')
      g.fillStyle='#090c1644';g.fillRect(x-235*s,0,5,512)
      if(!f){g.fillStyle=scarlet;g.fillRect(x-183,260,366,8)}
    }
    if(f)badge(g,1024,187,55)
    else type(g,'Red Bull',1024,155,335,88,scarlet)
  })
  if(part==='end')return sponsorMap(f?'UniCredit':'Mobil 1')
  return paintedTexture(part==='inner'?768:1024,part==='inner'?128:192,g=>{
    const inner=part==='inner',x=g.canvas.width/2,y=g.canvas.height/2
    base(g,f?inner?white:'#163db1':carbon)
    if(f&&inner)badge(g,x,y,56)
    else if(f){
      type(g,'IBM',x,y,439,129);g.fillStyle='#163db1'
      for(let i=24;i<179;i+=18)g.fillRect(210,i,600,5)
    }else type(g,inner?'Red Bull':'ORACLE',x,y,inner?438:839,inner?78:112,white,'Arial',inner?900:500)
  })
}

// Reuse texture slots and materials. No extra GPU copies of inactive liveries.
export function reskin(map,next){
  map.image=next.image
  map.needsUpdate=true
}
