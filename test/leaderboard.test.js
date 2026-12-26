import test from 'node:test'
import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {createTable,openTable,rankLimit,readRankRemovals} from '../leaderboard.js'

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

test('The table shows the 15 fastest laps and retains the owner’s best outside the top 15',()=>{
  const id=n=>n.toString(16).padStart(24,'0')
  const row=n=>({id:id(n),course:'yas',name:'Driver '+n,ms:85000+n*100})
  const table=createTable('yas',id(17))
  for(let i=17;i>0;i--)table.accept(row(i))
  assert.equal(rankLimit,15)
  assert.deepEqual(table.sorted(),Array.from({length:15},(_,i)=>row(i+1)))
  assert.deepEqual(table.get(id(17)),row(17))
  assert.equal(table.accept({...row(17),ms:90000}),false)
  table.accept({...row(17),ms:84500})
  assert.equal(table.sorted()[0].id,id(17))
  assert.equal(table.sorted().length,15)
})

test('Closing the pause menu aborts pending loads and detaches broker callbacks before reconnect',async()=>{
  let refresh=0,signal,ended=0
  const clients=[]
  const load=async()=>({default:{connect(){
    const client=new EventEmitter()
    client.end=()=>ended++
    clients.push(client)
    return client
  }}})
  const board=openTable('spa',()=>refresh++,()=>refresh++,load,async s=>{signal=s;return []})
  await new Promise(resolve=>setImmediate(resolve))
  assert.ok(clients.length>0&&refresh===1)
  board.close();board.close()
  assert.equal(signal.aborted,true);assert.equal(ended,clients.length)
  for(const client of clients){
    for(const event of ['connect','close','message'])assert.equal(client.listenerCount(event),0)
    client.emit('connect');client.emit('close')
  }
  assert.equal(refresh,1)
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

test('A removed record stays out of the table when the broker delivers it again',{timeout:3000},async()=>{
  const id='f'.repeat(24)
  const rows=[
    {id,name:'Removed',course:'spa',ms:81000},
    {id:'e'.repeat(24),name:'Visible',course:'spa',ms:82000}
  ]
  const load=async()=>({default:{connect(){
    const client=new EventEmitter()
    client.subscribe=(filter,options,done)=>{
      done(null,[{qos:1}])
      for(const row of rows)client.emit('message','triplea/guest-laps/v1/spa/'+row.id,Buffer.from(JSON.stringify(row)))
    }
    client.end=()=>client.removeAllListeners()
    queueMicrotask(()=>client.emit('connect'))
    return client
  }}})
  let resolve
  const visible=new Promise(done=>{resolve=done})
  const board=openTable('spa',records=>{
    if(records.length)resolve(records)
  },()=>{},load,async()=>['spa:'+id,'monaco:'+'e'.repeat(24)])
  try{
    assert.deepEqual(await visible,[rows[1]])
  }finally{
    board.close()
  }
})

test('A new driver sees published exclusions during a 503 and closing the table cancels fallback',async()=>{
  const calls=[],pending=new AbortController(),expected=['spa:'+'d'.repeat(24)]
  async function unavailable(url,{signal}){
    assert.equal(signal,pending.signal)
    calls.push(url)
    if(url.startsWith('https:'))return {ok:false,status:503}
    return {ok:true,json:async()=>expected}
  }
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  try{
    let saved=null
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved}})
    assert.deepEqual(await readRankRemovals(pending.signal,unavailable),expected)
    assert.equal(calls.length,2)
    assert.equal(calls[1],'./rank-removals.json')
    saved='[]'
    assert.deepEqual(await readRankRemovals(pending.signal,unavailable),[])
    assert.equal(calls.length,3)
    saved=null
    pending.abort()
    assert.deepEqual(await readRankRemovals(pending.signal,unavailable),[])
    assert.equal(calls.length,4)
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  }
})
