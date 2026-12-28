import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {liveReflections} from '../reflections.js'

test('Cube capture budgets survive first draw, GPU pressure, tunnel transitions and teleports',()=>{
  const scene=new T.Scene(),sky=new T.Mesh(),position=new T.Vector3()
  sky.material.uniforms={probe:{value:0}}
  sky.position.set(7,1,9)
  const uniforms={mirrorOn:{value:1},skyCube:{value:null},cubeOn:{value:0}}
  const faces=[]
  const renderer={
    coordinateSystem:T.WebGLCoordinateSystem,extensions:{has:()=>false},
    shadowMap:{needsUpdate:true},getRenderTarget:()=>null,
    setRenderTarget:(target,face)=>{if(target)faces.push(face)},
    render(){
      assert.equal(uniforms.mirrorOn.value,0)
      assert.equal(uniforms.skyCube.value,null)
      assert.equal(sky.material.uniforms.probe.value,1)
    }
  }
  const live=liveReflections(renderer,scene,uniforms,sky)
  let time=0
  const step=(quality,paused=false,tunnel=0)=>{
    faces.length=0
    time+=17
    live.update(position,time,quality,0,undefined,tunnel,1-tunnel*.9,paused)
    assert.ok(faces.length<=(paused?0:quality))
    assert.ok(renderer.shadowMap.needsUpdate)
    assert.equal(uniforms.mirrorOn.value,1)
    assert.deepEqual(sky.position.toArray(),[7,1,9])
    return [...faces]
  }
  for(const quality of [1,2]){
    position.x+=100
    const batch=[]
    for(let i=0;i<6/quality;i++){
      batch.push(...step(quality))
      assert.equal(uniforms.cubeOn.value,Number(batch.length===6))
    }
    assert.equal(new Set(batch).size,6)
    const cube=uniforms.skyCube.value
    step(quality,true)
    assert.equal(uniforms.cubeOn.value,1)
    step(quality,false,1)
    assert.equal(uniforms.skyCube.value,cube)
    position.x+=180
    step(quality,true)
    assert.equal(uniforms.cubeOn.value,0)
    step(quality)
    assert.equal(uniforms.cubeOn.value,0)
  }
  step(0)
  live.dispose()
})
