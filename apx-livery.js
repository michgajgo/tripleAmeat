import * as T from 'three'

// The photographic reference is redrawn as paint, not a billboard. The seam
// of each wrap is under the car; its centreline runs up the middle of the map.
export const graphite=0x28272c, brass=0xc68e49
const ivory='#f2f1ed',ink='#17171b'

export function paintedTexture(w,h,paint){
  const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
  paint(canvas.getContext('2d'))
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  return map
}

export function wordmark(g,x,y,w,h,color=ivory){
  g.save();g.translate(x-w/2,y-h/2);g.scale(w/550,h/86)
  g.lineJoin='round';g.lineCap='butt';g.strokeStyle=color
  const stroke=(d,width)=>{g.lineWidth=width;g.stroke(new Path2D(d))}
  stroke('M21 79L9 54Q7 49 13 42L39 13Q43 8 51 8H60L116 50L129 79 M132 9H200L220 29Q226 35 220 41L203 58H160L154 64L162 79 M241 7L283 42L243 79 M342 6L308 41L357 79',17)
  stroke('M435 14H386L361 35Q355 40 361 48L382 70H429L434 64V51 M445 14H509L539 38L520 56H460L466 75',10)
  g.restore()
}

export function type(g,label,x,y,w,h,color=ivory,family='Arial',weight=900){
  g.save();g.fillStyle=color;g.textAlign='center';g.textBaseline='middle'
  g.font=`${weight} 100px ${family}`;g.translate(x,y);g.scale(w/g.measureText(label).width,h/74)
  g.fillText(label,0,2);g.restore()
}
function seven(g,x,y,w,h,color){
  g.save();g.translate(x-w/2,y-h/2);g.scale(w/100,h/130)
  g.fillStyle=color;g.fill(new Path2D('M0 0H100V27L53 130H20L69 29H0Z'));g.restore()
}
function gold(g,w=1024){
  const gradient=g.createLinearGradient(0,0,w,0)
  for(const [u,c] of [[0,'#77502c'],[.28,'#ae7435'],[.52,'#d49e59'],[.75,'#ba8040'],[1,'#8e612d']])gradient.addColorStop(u,c)
  return gradient
}
function wrap(g){
  const {width:w,height:h}=g.canvas
  g.fillStyle='#29292e';g.fillRect(0,0,w,h)
  // Stealth chevrons are printed in a second shade of graphite.
  for(let y=-180;y<h+120;y+=216){
    for(const s of [-1,1]){
      g.save();g.translate(.5*w,y);g.scale(s,1)
      g.fillStyle='#36363b';g.fill(new Path2D('M0 0L120 99L238 28L390 132L540 20V95L390 208L238 97L120 175L0 75Z'))
      g.restore()
    }
  }
}
export function sides(g,offset,y,draw){
  for(const sign of [-1,1]){
    g.save();g.translate(g.canvas.width/2-sign*offset,y);g.rotate(sign*Math.PI/2);draw(sign);g.restore()
  }
}

export function monocoqueMap(){
  return paintedTexture(1024,3072,g=>{
    wrap(g)
    const at=z=>3072*(2.1-z)/4.82
    // A taper on each edge of the gold panel follows the change in width
    // from the pushrod mounts to the rounded end of the crash structure.
    g.fillStyle=gold(g)
    g.fill(new Path2D('M211 2525Q356 2618 512 2607Q668 2618 813 2525L789 2968Q512 3007 235 2968Z'))
    type(g,'PIRELLI',512,at(-2.04),163,24,ink)
    seven(g,512,at(-2.245),142,176,'#27262a')
    g.save();g.translate(512,at(-2.486));g.scale(1.52,1);g.strokeStyle=ink;g.lineWidth=5
    g.beginPath();g.arc(0,0,44,0,2*Math.PI);g.stroke()
    for(let i=0;i<3;i++){
      g.fillStyle=ink;g.fill(new Path2D('M0 -44L6 4H-6Z'));g.rotate(Math.PI*2/3)
    }
    g.restore();wordmark(g,512,at(-2.645),201,38)
    type(g,'IWC',512,at(-1.9),193,72,ivory,'Georgia,serif',700)
    type(g,'TOMMY',512,at(-1.68),118,23);type(g,'HILFIGER',512,at(-1.73),132,22)
    g.strokeStyle=ivory;g.lineWidth=4;g.strokeRect(454,at(-1.61)-16,116,32);g.fillStyle=ivory;g.fillRect(457,at(-1.61)-5,55,10)
    type(g,'EA SPORTS',512,at(-1.42),123,21);type(g,'GEICO',512,at(-1.28),134,33)
    type(g,'MSC',512,at(-1.09),131,44,ivory,'Georgia,serif')
    for(const z of [-1.82,-1.54,-.94]){
      g.strokeStyle='#0d0e11ab';g.lineWidth=2;g.beginPath();g.moveTo(212,at(z));g.quadraticCurveTo(512,at(z)+14,812,at(z));g.stroke()
    }
    sides(g,247,at(-1.02),()=>{type(g,'TOMMY',0,-17,218,31);type(g,'HILFIGER',0,20,235,30)})
  })
}

export function engineMap(){
  return paintedTexture(1024,1536,g=>{
    wrap(g);g.fillStyle=gold(g)
    g.fill(new Path2D('M115 0H909L870 419C826 747 615 782 582 1047L611 1536H413L442 1047C409 782 198 747 154 419Z'))
    sides(g,191,1082,s=>{
      type(g,'Shark | NINJA',0,0,398,44)
      type(g,'AMG',-286*s,50,134,39)
      seven(g,-561*s,16,86,116,ink)
    })
    g.fillStyle=ink;g.fillRect(450,141,124,28);g.fillRect(450,186,124,7)
  })
}

export function sidepodMap(){
  return paintedTexture(1024,1536,g=>{
    wrap(g)
    for(const s of [-1,1]){
      g.save();g.translate(512,0);g.scale(s,1)
      g.fillStyle='#121316';g.fill(new Path2D('M102 0C204 660 355 431 317 1536H512V0Z'))
      g.strokeStyle='#ca9758';g.lineWidth=6;g.stroke(new Path2D('M112 0C210 533 339 500 306 1424'))
      g.fillStyle='#0e0e10';g.fillRect(160,1216,130,2);g.restore()
    }
    sides(g,231,1085,()=>type(g,'Expensify',0,0,537,75))
    sides(g,153,676,()=>type(g,'MSC',0,0,145,39,ivory,'Georgia,serif'))
    sides(g,78,1269,()=>wordmark(g,0,0,204,40))
  })
}

export function wingMap(index){
  return paintedTexture(2048,192,g=>{
    g.fillStyle='#19191d';g.fillRect(0,0,2048,192)
    for(const x of [451,1597]){
      if(index===0)type(g,'Expensify',x,81,575,78)
      else type(g,'Shark | NINJA',x,83,497,65)
    }
  })
}

export function rearFlapMap(){
  return paintedTexture(1024,192,g=>{
    g.fillStyle='#111115';g.fillRect(0,0,1024,192)
    wordmark(g,512,94,694,126)
  })
}

export function sponsorMap(label){
  return paintedTexture(768,128,g=>{
    g.fillStyle='#17171c';g.fillRect(0,0,768,128)
    type(g,label,384,58,532,77,ivory,label==='IWC'?'Georgia,serif':'Arial')
  })
}

export function cockpitMap(){
  return paintedTexture(2048,512,g=>{
    wrap(g)
    g.fillStyle='#101115';g.fillRect(0,0,2048,31)
    g.fillStyle=gold(g,2048);g.fillRect(0,25,2048,36)
    g.fillStyle='#fae0a0';g.fillRect(0,57,2048,4)
    for(const side of [-1,1]){
      g.save();g.translate(1024,0);g.scale(side,1)
      g.fillStyle=gold(g);g.fill(new Path2D('M112 60L635 73L1024 228V60Z'))
      g.strokeStyle='#090a0f';g.lineWidth=6;g.stroke(new Path2D('M240 64L302 466L569 512'))
      for(const y of [114,310]){
        const x=236+y*.15
        g.fillStyle='#121318';g.beginPath();g.ellipse(x,y,7,11,0,0,Math.PI*2);g.fill()
        g.fillStyle='#b0aba4';g.fillRect(x-4,y-5,8,3)
      }
      g.restore();wordmark(g,1024+side*470,179,286,86)
    }
    g.fillStyle='#b58749';g.fillRect(0,403,2048,12)
  })
}
