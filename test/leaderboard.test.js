import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {createTable,openTable,rankLimit} from '../leaderboard.js'

test('Guest records are course-specific, sorted fastest first and deduplicated',()=>{
  const table=createTable('spa')
  const row={id:'a'.repeat(24),name:'선수',course:'spa',ms:105330}
  assert.ok(table.accept(row))
  assert.ok(!table.accept({...row,ms:130000}))
  assert.ok(!table.accept({...row,course:'monaco'}))
  assert.ok(!table.accept({...row,ms:-100}))
  assert.ok(!table.accept({...row,ms:NaN}))
  assert.ok(table.accept({...row,id:'b'.repeat(24),ms:99219}))
  assert.deepEqual(table.sorted().map(r=>r.ms),[99219,105330])
})

test('Only ten fastest laps are shown, retaining the owner’s personal best outside the top ten',()=>{
  const id=n=>n.toString(16).padStart(24,'0')
  const row=n=>({id:id(n),course:'yas',name:'Driver '+n,ms:85000+n*100})
  const table=createTable('yas',id(12))
  for(let i=12;i>0;i--)table.accept(row(i))
  assert.equal(rankLimit,10)
  assert.deepEqual(table.sorted(),Array.from({length:10},(_,i)=>row(i+1)))
  assert.deepEqual(table.get(id(12)),row(12))
  assert.equal(table.accept({...row(12),ms:90000}),false)
  table.accept({...row(12),ms:84500})
  assert.equal(table.sorted()[0].id,id(12))
  assert.equal(table.sorted().length,10)
})

test('A later visitor can see a published guest lap, even if the sender left',async()=>{
  const retained=new Map()
  const load=async()=>({default:{connect(){
    const client=new EventEmitter()
    client.subscribe=(filter,options,done)=>{
      done(null,[{qos:1}])
      for(const [topic,message] of retained)client.emit('message',topic,Buffer.from(message))
    }
    client.publish=(topic,payload,options,done)=>{
      assert.equal(options.retain,true)
      retained.set(topic,payload);done()
    }
    client.end=()=>client.removeAllListeners()
    queueMicrotask(()=>client.emit('connect'))
    return client
  }}})
  const open=receive=>openTable('suzuka',receive,()=>{},load)
  const first=open(()=>{})
  await new Promise(r=>setImmediate(r))
  await first.submit('Mira',91234);first.close()
  let results
  const second=open(rows=>results=rows)
  await new Promise(r=>setTimeout(r,250))
  second.close()
  assert.equal(results.length,1)
  assert.equal(results[0].name,'Mira')
  assert.equal(results[0].ms,91234)
})
