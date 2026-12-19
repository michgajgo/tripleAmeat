import {connect} from '../camera.mjs'
const c=document.querySelector('canvas'),g=c.getContext('2d')
c.width=960;c.height=600
let action='',until=0
connect({ready(){},pose(p){
 g.fillStyle='#161616';g.fillRect(0,0,960,600)
 g.fillStyle='#303030';g.fillRect(0,460,960,140)
 g.save();g.translate(480+p.side*140,270);g.scale(1+p.step*.2,1+p.step*.2)
 g.fillStyle='#aaa';g.fillRect(-80,0,160,210);g.fillRect(-45,-113,90,105)
 p.arms.forEach((a,i)=>{
 const x=-a.dx*175,y=-a.up*175
 g.strokeStyle='#777';g.lineWidth=42;g.beginPath();g.moveTo(i?80:-80,18);g.lineTo(i?113:-113,105);g.lineTo(x,y);g.stroke()
 g.fillStyle=a.ok?(i?'#df5746':'#5087dc'):'#777';const r=26+Math.max(0,a.z)*22;g.fillRect(x-r,y-r,r*2,r*2)})
 g.restore()
 for(const e of p.events){action=(e.i?'오른손 ':'왼손 ')+({jab:'잽',hook:'훅',cross:'스트레이트'})[e.type]+' '+Math.round(e.ms)+' ms';until=p.t+580}
 g.fillStyle='white';g.font='25px system-ui';g.fillText(p.uncertain?'미확정':p.t<until?action:p.guard?'가드':p.lead?'오른손 앞':'왼손 앞',30,44)
}})