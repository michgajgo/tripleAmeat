import test from 'node:test'
import assert from 'node:assert/strict'
import {bindWheel} from '../wheel.js'

function setup(reduced=false){
  const node=()=>({style:{},setAttribute(name,value){this[name]=value}})
  const nodes={'#rimLamps':{children:Array.from({length:13},node)}}
  let changes=0
  const element={style:{},attrs:{},held:null,classList:{add(){},remove(){}},
    querySelector(id){return nodes[id]??=node()},setAttribute(k,v){this.attrs[k]=v},
    getBoundingClientRect(){return {left:0,top:0,width:200,height:200}},
    setPointerCapture(id){this.held=id},hasPointerCapture(id){return this.held===id},releasePointerCapture(){this.held=null}}
  const wheel=bindWheel(element,()=>changes++,reduced)
  const event=(degrees,id=1,r=80)=>({pointerId:id,preventDefault(){},clientX:100+r*Math.cos(degrees*Math.PI/180),clientY:100+r*Math.sin(degrees*Math.PI/180)})
  return {nodes,element,wheel,event,changes:()=>changes}
}
test('grabbing anywhere is neutral and turning clockwise steers right',()=>{
  const {element,wheel,event}=setup()
  element.onpointerdown(event(170));assert.equal(wheel.value,0)
  element.onpointermove(event(-160))
  assert.ok(Math.abs(wheel.value-30/108)<.01)
  element.onpointermove(event(140));assert.ok(wheel.value<0)
})
test('steering stops at full lock, ignores the pedal finger and recentres',()=>{
  const {element,wheel,event}=setup()
  element.onpointerdown(event(-90))
  for(const d of [-30,30,90,150])element.onpointermove(event(d))
  assert.equal(wheel.value,1)
  element.onpointermove(event(-90,2));assert.equal(wheel.value,1)
  element.onlostpointercapture(event(0,2));assert.equal(wheel.value,1)
  element.onlostpointercapture(event(0));assert.equal(wheel.value,0)
})
test('clearing for a pause releases the wheel without an input event',()=>{
  const {element,wheel,event,changes}=setup()
  element.onpointerdown(event(0));element.onpointermove(event(40))
  const before=changes();wheel.clear()
  assert.equal(wheel.value,0);assert.equal(changes(),before);assert.equal(element.held,null)
})

test('Touch wheel shows the central trio, paired shift lights and reduced-motion pit warnings',()=>{
  const {wheel,nodes,changes}=setup(true),leds=nodes['#rimLamps'].children
  const car={speed:40,rpm:7929,gear:5}
  wheel.update(0,car,'5',100)
  assert.deepEqual(leds.slice(0,3).map(l=>l.fill),Array(3).fill('#ff4120'))
  assert.ok(leds.slice(3).every(l=>l.fill==='#17191b'))
  assert.equal(nodes['#rimRPM'].textContent,'7929')
  car.rpm=10100
  wheel.update(8,car,'5',100)
  assert.ok(leds[3].fill==='#0bff88'&&leds[4].fill===leds[3].fill)
  car.limiter=true
  wheel.update(500,car,'5',9)
  assert.ok(leds[11].fill==='#ffad00'&&leds[12].fill===leds[11].fill)
  assert.equal(nodes['#rimCharge'].fill,'#ff4147')
  assert.equal(changes(),0)
})
