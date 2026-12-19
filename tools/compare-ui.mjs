// npm install --no-save --package-lock=false pngjs
import {createRequire} from 'node:module'
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const {PNG}=createRequire(import.meta.url)(process.env.PNGJS_PATH||'pngjs')
const [, ,before,after]=process.argv
const load=(dir,file)=>fs.readFileSync(path.join(dir,file))
const results=[]
for(const file of fs.readdirSync(before).filter(f=>f.startsWith('mask-')&&f.endsWith('.png'))){
  const a=PNG.sync.read(load(before,file)),b=PNG.sync.read(load(after,file))
  assert.equal(a.width,b.width);assert.equal(a.height,b.height)
  const boxes=dir=>JSON.parse(load(dir,file.slice(5,-3)+'json')).bounds
  const ref=boxes(before),current=boxes(after)
  let changed=0,x=a.width,y=a.height,r=-1,s=-1,maximum=0
  for(let i=0;i<a.data.length;i+=4){
    const diff=Math.max(...[0,1,2,3].map(k=>Math.abs(a.data[i+k]-b.data[i+k])))
    if(!diff)continue
    const u=(i/4)%a.width,v=Math.floor(i/(4*a.width))
    x=Math.min(x,u);y=Math.min(y,v);r=Math.max(r,u);s=Math.max(s,v)
    changed++;maximum=Math.max(maximum,diff)
  }
  const boundsMatch=JSON.stringify(ref)===JSON.stringify(current)
  results.push({file,changed,maximum,region:changed?[x,y,r,s]:null,elements:ref.length,boundsMatch})
  if(changed||!boundsMatch)process.exitCode=1
}
assert.ok(results.length>=14)
console.log(JSON.stringify(results,null,2))