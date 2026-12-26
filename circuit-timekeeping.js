import {CanvasTexture,SRGBColorSpace} from 'three'
import {circuit,monaco,yas} from './circuit.js'
import {timingLine,wrap,barrierX,trackside as at,WIDEN} from './track.js'

// The faceplates are drawn at load time. No photos, embedded frames or fixed results.
const gold='#edbd42',green='#073c2b',black='#101116',ivory='#fcfcff'
const name={spa:'SPA-FRANCORCHAMPS',silverstone:'SILVERSTONE',suzuka:'SUZUKA',monaco:'MONTE CARLO',yas:'YAS MARINA'}[circuit]
const tagGrid=monaco||yas
function label(g,s,x,y,font,w,ink=ivory){
  g.fillStyle=ink;g.font=font;g.textAlign='center';g.fillText(s,x,y,w)
}
function hourglass(g,x,y,k){
  g.save();g.translate(x,y);g.scale(k,k);g.fillStyle=gold
  for(const a of [-1,1]){
    g.save();g.scale(a,a)
    g.beginPath();g.moveTo(-40,-47);g.lineTo(40,-47);g.lineTo(0,4);g.fill()
    g.fillStyle=green;g.beginPath();g.moveTo(-22,-38);g.lineTo(22,-38);g.lineTo(0,-10);g.fill()
    g.fillStyle=gold
    for(let i=0;i<3;i++){
      const x=45-i*9,y=-37+i*13
      g.beginPath();g.moveTo(x,y);g.lineTo(96-i*17,y);g.lineTo(86-i*17,y+8);g.lineTo(x-6,y+8);g.fill()
    }
    g.restore()
  }
  g.restore()
}
function shield(g,x,y,k){
  g.save();g.translate(x,y);g.scale(k,k)
  g.fillStyle=ivory;g.beginPath();g.moveTo(-105,-50);g.lineTo(0,-97);g.lineTo(105,-50);g.lineTo(105,42);g.lineTo(0,97);g.lineTo(-105,42);g.fill()
  g.fillStyle='#00654f';g.beginPath();g.moveTo(-95,-44);g.lineTo(0,-86);g.lineTo(95,-44);g.lineTo(95,7);g.lineTo(-95,7);g.fill()
  g.fillStyle='#db1633';g.beginPath();g.moveTo(-95,14);g.lineTo(95,14);g.lineTo(95,36);g.lineTo(0,86);g.lineTo(-95,36);g.fill()
  label(g,'VLT',0,-4,'900 italic 66px Arial',166);label(g,'RACING',0,44,'900 30px Arial',127);g.restore()
}
export function paintBanners(g){
  g.save();g.translate(0,256)
  g.fillStyle=green;g.fillRect(0,0,1024,256)
  for(const x of [256,768]){
    hourglass(g,x,78,1);label(g,'AURVEX',x,214,'bold 100px Georgia,serif',441,gold)
  }
  g.fillStyle=black;g.fillRect(1024,0,1024,256)
  for(const x of [1140,1932])shield(g,x,130,.77)
  const word='125px Arial,sans-serif'
  label(g,'VLT',1350,173,'900 italic '+word,228);label(g,'Chrono',1653,173,word,372)
  g.restore()
}

// One small shared LED atlas. The in-game clock, current lap and position come
// from the same simulation snapshot as the HUD. No updates across the circuit.
export function pitDisplay(){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256
  const g=canvas.getContext('2d'),texture=new CanvasTexture(canvas)
  texture.colorSpace=SRGBColorSpace
  let key
  function paint(time,car){
    if(car&&wrap(timingLine+48-car.s)>600)return
    const minutes=Math.floor(time*1440),lap=car?.lap||1,rank=car?.rank||0,secs=Math.floor(car?.elapsed||0)
    const next=minutes+1440*(lap+100*(rank+32*secs))
    if(next===key)return
    key=next
    g.fillStyle=green;g.fillRect(0,0,256,256)
    g.fillStyle=black;g.fillRect(256,0,768,256)
    hourglass(g,128,183,.24);label(g,'AURVEX',128,235,'bold 44px Georgia,serif',210,gold)
    shield(g,392,128,1.02)
    for(const [x,y,r,red] of [[128,87,78,false],[635,128,115,true]]){
      g.save();g.translate(x,y);g.scale(r/100,r/100)
      const metal=g.createLinearGradient(-70,-70,70,70)
      ;[0,.27,.54,.7,1].forEach((t,i)=>metal.addColorStop(t,(red?['#7b0a12','#ff4652','#ac1023','#e82a33','#680606']:['#996428','#ffe398','#805421','#f6c261','#9d6622'])[i]))
      for(const [radius,ink] of [[100,metal],[red?79:88,'#32383b'],[red?76:85,'#eeeae0']]){
        g.fillStyle=ink;g.beginPath();g.arc(0,0,radius,0,7);g.fill()
      }
      g.fillStyle='#182632'
      for(let i=0;i<60;i++){
        g.rotate(Math.PI/30);const wide=i%5===4
        g.fillRect(wide?-2.8:-.6,red?-74:-82,wide?5.6:1.2,wide?16:5)
      }
      label(g,red?'VLT Chrono':'AURVEX',0,-29,'bold 13px Georgia',68,'#214034')
      for(const [period,size,width] of [[720,45,7],[60,66,4]]){
        g.save();g.rotate(minutes*Math.PI*2/period);g.fillStyle='#14262d';g.fillRect(-width/2,-size,width,size+11);g.restore()
      }
      g.fillStyle='#d56229';g.beginPath();g.arc(0,0,5,0,7);g.fill();g.restore()
    }
    g.fillStyle='#ed1932';g.fillRect(776,26,226,6)
    label(g,name,890,67,'bold 28px Arial',222)
    label(g,`LAP ${lap}`,890,121,'900 49px Arial',211)
    label(g,rank?`P${rank}`:'TIME TRIAL',890,168,'bold 34px Arial',210,'#f7c246')
    label(g,`${Math.floor(secs/60)}:${String(secs%60).padStart(2,'0')}`,890,220,'bold 44px monospace',210)
    texture.needsUpdate=true
  }
  paint(.5)
  return {texture,paint}
}

export function timingStructures({across,wall,strip,quad},s,left,right,base,top,grid){
  const tag=grid?tagGrid:!tagGrid
  // Split both designs to keep the shields and letterforms in proportion.
  const n=2
  for(let i=0;i<n;i++){
    const a=left+(right-left)*i/n,b=left+(right-left)*(i+1)/n
    across(s,a,b,base,top,6,0xffffff,tag?.502:.002,.503,tag?.998:.498,.747)
  }
  for(let x=left+2.4;x<right;x+=2.4){
    across(s-.012,x,x+.018,base,top,0,tag?0x191b1e:0x143127)
    for(const y of [base+.09,top-.12])across(s-.02,x-.018,x+.036,y,y+.048,0,0xa8a8a0)
    across(s+1.73,x-.05,x+.055,base,top,0,0x909aa2)
    quad(at(s+1.75,x-2.4,base+.08),at(s+1.75,x,top-.2),at(s+1.75,x,top),at(s+1.75,x-2.4,base+.28),0,0x74808c)
    const v=(d,h)=>at(s+1.79,x-d,base+h)
    for(let j=0;j<4;j++){
      const a=j*.6,b=a+.6,drop=d=>.65-.31*Math.sin(d*Math.PI/2.4)
      quad(v(a,drop(a)),v(b,drop(b)),v(b,drop(b)+.05),v(a,drop(a)+.05),0,0x1a1e23)
    }
  }
  if(!grid)return
  // Hang both cabinets just below the fascia, in the same projection plane.
  // Their dial and lap tiles are square, independent of the width of the road.
  for(const side of [-1,1]){
    const wide=side===1,z=s-.33,post=wide?8.59+WIDEN:Math.max(left+.28,-barrierX-.38)
    const h=base-.21,y=h-2.68,x=wide?right-7.88:post-.24,X=x+(wide?7.76:2.68)
    for(const anchor of [x+.37,X-.37])across(z+.16,anchor-.09,anchor+.09,h,base,0,0x323940)
    across(z+.6,x,X,y,h,21,0x3f4449)
    for(const edge of [x,X])wall(z,z+.6,edge,y,h,0,0x30343a)
    for(const level of [y,h])strip(z,z+.6,x,X,level,level,0,0x32393e)
    across(z,x,X,y,h,0,wide?0x15151a:0x053125)
    across(z-.023,x+.07,X-.07,y+.07,h-.07,26,0xffffff,wide?.251:.001,.001,wide?.999:.249,.999)
    across(z-.036,x,X,h-.063,h,0,wide?0xb22538:0xc0a569)
    for(let i=0;i<6;i++)across(z+.63,post-.29,post+.29,y+.2+i*.17,y+.27+i*.17,0,0x20242a)
  }
}
