// Public opt-in time trial records. Private room traffic uses separate topics.
import {brokers} from './room-links.js'
import {driverName} from './multiplayer.js'
import {courses} from './circuit.js'

const lengths=Object.fromEntries(courses.map(([id,,km])=>[id,Math.round(Number(km)*1000)]))
export const rankLimit=15
const validKey=id=>typeof id==='string'&&/^[0-9a-f]{24}$/.test(id)
export const rankRemovalWorkflow='https://github.com/michgajgo/tripleAmeat/actions/workflows/remove-ranking.yml'
export function validLap(course,ms){
  return Object.hasOwn(lengths,course)&&Number.isSafeInteger(ms)&&ms>=lengths[course]*1000/110&&ms<=3600000
}

export function createTable(course,selfId,removed=new Set()){
  const records=new Map()
  function accept(row){
    if(!row||!validKey(row.id)||removed.has(row.id)||row.course!==course||!validLap(course,row.ms))return false
    const name=driverName(row.name)
    if(!name)return false
    const prior=records.get(row.id)
    if(prior&&prior.ms<=row.ms)return false
    records.set(row.id,{course,id:row.id,name,ms:row.ms})
    // Keep the owner's best even outside the visible ranks, so a slower lap
    // cannot replace their retained record after a page reload.
    if(records.size>rankLimit){
      const overflow=sorted().slice(rankLimit)
      for(const r of overflow)if(r.id!==selfId)records.delete(r.id)
    }
    return records.has(row.id)
  }
  function sorted(){
    return [...records.values()].sort((a,b)=>a.ms-b.ms||a.id.localeCompare(b.id))
  }
  return {accept,sorted:()=>sorted().slice(0,rankLimit),get:id=>records.get(id)}
}

let sessionKey
function guestKey(){
  if(sessionKey)return sessionKey
  let key
  try{key=localStorage.getItem('triple-guest')}catch{}
  if(!validKey(key)){
    key=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('')
    try{localStorage.setItem('triple-guest',key)}catch{}
  }
  sessionKey=key
  return key
}

async function loadRemovals(signal){
  if(!import.meta.env?.PROD)return []
  return readRankRemovals(signal)
}

export async function readRankRemovals(signal,request=fetch){
  const key='triple-rank-removals'
  async function list(url){
    const response=await request(url,{cache:'no-store',signal})
    if(!response.ok)throw Error('Unable to load moderated records')
    const codes=await response.json()
    if(!Array.isArray(codes))throw Error('Invalid removal list')
    return codes
  }
  try{
    // The main branch can include decisions made after the last Pages build.
    const codes=await list('https://raw.githubusercontent.com/michgajgo/tripleAmeat/main/public/rank-removals.json')
    try{localStorage.setItem(key,JSON.stringify(codes))}catch{}
    return codes
  }catch{
    try{
      const cached=JSON.parse(localStorage.getItem(key))
      if(Array.isArray(cached))return cached
    }catch{}
    // A first-time visitor has no cached decisions. Only retry while the
    // table is open. Never replace a fresher cache with a build snapshot.
    if(!signal.aborted)try{return await list('./rank-removals.json')}catch{}
    return []
  }
}

export function openTable(course,update,connection,load=()=>import('mqtt'),removals=loadRemovals){
  const root='triplea/guest-laps/v1/'+course+'/'
  const id=guestKey(),removed=new Set(),table=createTable(course,id,removed),key='triple-board-'+course
  let closed=false,flush
  const active=new Set(),clients=[]
  function render(){
    if(closed)return
    const rows=table.sorted(),own=table.get(id)
    update(rows,id,own)
    const cache=own&&!rows.includes(own)?[...rows,own]:rows
    try{localStorage.setItem(key,JSON.stringify(cache))}catch{}
  }
  const pending=new AbortController()
  const timeout=setTimeout(()=>pending.abort(),3500)
  const ready=Promise.resolve().then(()=>removals(pending.signal)).catch(()=>[]).finally(()=>clearTimeout(timeout)).then(codes=>{
    if(closed)return
    for(const code of codes){
      if(typeof code!=='string')continue
      const [track,record]=code.split(':')
      if(track===course&&validKey(record))removed.add(record)
    }
    try{for(const r of JSON.parse(localStorage.getItem(key)||'[]'))table.accept(r)}catch{}
    render()
  })
  Promise.all([ready,load()]).then(([, {default:mqtt}])=>{
    if(closed)return
    for(const url of brokers){
      let client
      try{
        client=mqtt.connect(url,{clean:true,connectTimeout:5000,reconnectPeriod:5000,resubscribe:false,queueQoSZero:false})
      }catch{continue}
      client.on('error',()=>{})
      const disconnect=()=>{active.delete(client);if(!closed)connection(active.size)}
      const connect=()=>client.subscribe(root+'+',{qos:1},(err,grants)=>{
        if(closed||err||grants?.[0]?.qos===128||client.connected===false)return
        active.add(client);connection(active.size)
      })
      const receive=(topic,data)=>{
        if(closed||!topic.startsWith(root)||data.length>512)return
        try{
          const row=JSON.parse(data.toString())
          if(root+row.id!==topic||!table.accept(row))return
          if(!flush)flush=setTimeout(()=>{flush=null;render()},160)
        }catch{}
      }
      client.on('close',disconnect);client.on('connect',connect);client.on('message',receive)
      clients.push(()=>{
        client.off('close',disconnect);client.off('connect',connect);client.off('message',receive)
        client.end(true)
      })
    }
  }).catch(()=>{if(!closed)connection(0)})
  return {
    async submit(name,ms){
      if(closed)throw Error('랭킹보드를 다시 열어 주세요.')
      const row={id,name:driverName(name),ms,course}
      if(!row.name||!validLap(course,ms))throw Error('유효한 게스트 ID와 완주 기록이 필요해요.')
      if(removed.has(id))throw Error('이 코스의 기록은 운영자에 의해 삭제됐어요.')
      if(table.get(id)?.ms<=ms)throw Error('이미 같거나 더 빠른 기록을 올렸어요.')
      if(!active.size)throw Error('랭킹 서버 연결을 기다려 주세요.')
      const requests=[...active].map(client=>new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>reject(Error('timeout')),6000)
        client.publish(root+id,JSON.stringify(row),{qos:1,retain:true},err=>{
          clearTimeout(timer)
          if(err)reject(err)
          else resolve()
        })
      }))
      try{await Promise.any(requests)}catch{throw Error('등록 확인을 받지 못했어요. 잠시 후 다시 확인해 주세요.')}
      if(!closed){table.accept(row);render()}
    },
    close(){
      if(closed)return
      // WebSockets may linger through a reconnect timeout. Release the old
      // dialog tree even when a broker hasn't finished connecting yet.
      closed=true;clearTimeout(flush);clearTimeout(timeout);pending.abort()
      update=connection=null
      for(const cleanup of clients.splice(0))cleanup()
      active.clear()
    }
  }
}
