import {circuit,monaco,silverstone,yas} from './circuit.js'
import {length,trackside,barrierX,pitEntry,apronEnd,pitWallStart,pitWallEnd,onDeck,byOverpass,inGallery} from './track.js'

// Plan whole panels before dividing the track into streaming chunks. A
// curved wall has a different length on each side. Shorten the last run
// uniformly instead of clipping half a logo at a marshal gate or tunnel.
function style(s,a){
  if(a>0&&(s>=pitEntry||s<apronEnd)||inGallery(s)||onDeck(s)||byOverpass(s))return -1
  if(monaco)return s%128<96?Math.floor(s/128)%5:-1
  if(yas)return s%120<88?Math.floor(s/120)%5:-1
  const pit=s>=pitWallStart||s<(silverstone?pitWallEnd:152)
  if(pit)return !silverstone&&s%384<64?5:Math.floor(s/64)%5
  if(silverstone)return s%260<172?(Math.floor(s/260)+(a>0?1:0))%5:-1
  return s%200<148?(Math.floor(s/200)+(a<0?2:0))%5+(s%400<200?10:0):-1
}

function layout(a){
  const list=[]
  for(let s=0;s<length;){
    const id=style(s,a)
    if(id<0){s+=2;continue}
    const start=s,x=barrierX*a,distances=[0]
    let metres=0,prev=trackside(s,x)
    while(s<length&&style(s,a)===id){
      s+=2
      const point=trackside(Math.min(s,length),x)
      metres+=point.distanceTo(prev);prev=point;distances.push(metres)
    }
    if(metres<3.5)continue
    const scale=-a*Math.max(1,Math.round(metres/8))/metres
    for(let j=0;j<distances.length-1;j++)list[start/2+j]={
      row:id%10,high:id>=10,u:scale*distances[j],v:scale*distances[j+1],
      first:j===0,last:j===distances.length-2
    }
  }
  return list
}
let left,right
export function boardRun(s,a){
  return (a<0?(left??=layout(-1)):(right??=layout(1)))[s/2]
}

export function advertising({across,wall,strip,quad}){
  function sidePanel(s,t,a,x,low,high){
    const run=boardRun(s,a)
    if(!run)return
    const {u,v,row,first,last}=run
    const y=run.high?1.22:low,Y=run.high?2.22:high
    const front=x-a*.116,rear=x-a*.022
    wall(s,t,front,y,Y,33,0xffffff,u,row+.014,v,row+.986)
    // Folded top and bottom returns, end caps and rubber separators.
    strip(s,t,front,rear,Y,Y+.008,0,0xc3ccd2)
    strip(s,t,front,rear,y,y,0,0x252d35)
    if(first)across(s,front,rear,y,Y,0,0x879098)
    if(last)across(t,front,rear,y,Y,0,0x5b6872)
    if(!run.high)return
    wall(s,t,rear,y,Y,0,0x3d4751)
    if(s%4===0||first){
      across(s,front,x+a*.23,.82,Y+.024,0,0x58646d)
      wall(s,s+.1,rear,.82,y,0,0x55616e)
      for(const h of [y+.12,Y-.16])strip(s,s+.14,front,x+a*.22,h,h,0,0x969fa9)
    }
  }
  function gantry(s,l,r,y,Y){
    const count=Math.ceil((r-l)/2.55),pitch=(r-l)/count
    const v=(x,h,d)=>trackside(s+d,x,h)
    for(const x of [l,r])wall(s,s+1.7,x,y,Y,0,0x66727e)
    for(let i=0;i<count;i++){
      const x=l+pitch*i,X=x+pitch
      const b=i%2?y+.12:Y-.3,B=i%2?Y-.3:y+.12
      quad(v(x,b,1.76),v(X,B,1.76),v(X,B+.17,1.76),v(x,b+.17,1.76),0,0x9aa7b7)
      across(s+1.74,x,x+.083,y,Y,0,0xadb6be)
      across(s+1.82,x-.067,x+.138,y+.22,y+.54,0,0x232d37)
      for(let j=0;j<4;j++){
        const wire=(k,h)=>v(x+pitch*k/4,y+.41-.26*Math.sin(k*Math.PI/4)+h,1.84)
        quad(wire(j,0),wire(j+1,0),wire(j+1,.045),wire(j,.045),0,0x171d26)
      }
      for(const h of [y+.07,Y-.14])across(s-.045,x,x+.067,h,h+.063,0,0x929ead)
    }
  }
  return {sidePanel,gantry}
}

// New partner slots are original wordmarks. The existing WebP remains a
// replaceable source for the other rows. Supply a full set if it fails to load.
export function partnerRows(g,loaded){
  const brands=[['KYNTRA','#142343','#4ae2f2'],['ARC 09','#ffcb3f','#29212e'],['VLT CHRONO','#1e2530','#ef4056'],['AERION','#073f42','#40f2b6'],['ALPENIX','#121928','#ff5536']]
  for(const [i,[name,bg,key]] of brands.entries()){
    if(loaded&&!(i===4&&circuit==='spa'||i===3&&silverstone))continue
    g.save();g.translate(0,i*256)
    g.fillStyle=bg;g.fillRect(0,0,2048,256)
    for(const origin of [0,1024]){
      g.save();g.translate(origin+98,48);g.transform(1,0,-.27,1,37,0)
      g.fillStyle=key
      for(let j=0;j<3;j++)g.fillRect(j*52,j*22,39,160-j*22)
      g.fillStyle=i===1?key:'#f6f8fa';g.font='900 148px Arial,sans-serif'
      g.fillText(name,184,133,666)
      g.restore()
    }
    g.restore()
  }
}
