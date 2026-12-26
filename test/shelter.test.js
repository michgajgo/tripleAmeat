import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
for(const [course,below,open] of [['suzuka',2321,4691],['monaco',1650,1940],['monaco',2620,2630],['silverstone',1321,1351]]){
  test(`${course}: the roof shelters the lower station only`,()=>{
    const result=execFileSync(process.execPath,['--input-type=module','-e',`
      globalThis.localStorage={getItem:()=>${JSON.stringify(course)}}
      const {snowGrip}=await import('./snow-field.js')
      const surface={snowRate:.95,snowCover:.9,slush:.15,iceRisk:.2,roadTemp:-7,seed:7}
      console.log(JSON.stringify([${below},${open}].map(s=>{const c={s,x:0};snowGrip(c,surface,'M');return c.powder})))`])
    const [a,b]=JSON.parse(result)
    assert.equal(a,0);assert.ok(b>.5)
  })
}
