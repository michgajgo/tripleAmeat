// Public opt-in time trial records. Private room traffic uses separate topics.
import {brokers} from './room-links.js'
import {driverName} from './multiplayer.js'

const lengths={spa:7004,monaco:3337,yas:5281,suzuka:5807}
export const rankLimit=15
const validKey=id=>typeof id==='string'&&/^[0-9a-f]{24}$/.test(id)
export function validLap(course,ms){
  return Object.hasOwn(lengths,course)&&Number.isSafeInteger(ms)&&ms>=lengths[course]*1000/110&&ms<=3600000
}

export function createTable(course,selfId){
  const records=new Map()
  function accept(row){
    if(!row||!validKey(row.id)||row.course!==course||!validLap(course,row.ms))return false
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

export function openTable(course,update,connection,load=()=>import('mqtt')){
  const root='triplea/guest-laps/v1/'+course+'/'
  const id=guestKey(),table=createTable(course,id),key='triple-board-'+course
  let closed=false,flush
  const active=new Set(),clients=[]
  try{for(const r of JSON.parse(localStorage.getItem(key)||'[]'))table.accept(r)}catch{}
  function render(){
    if(closed)return
    const rows=table.sorted(),own=table.get(id)
    update(rows,id,own)
    const cache=own&&!rows.includes(own)?[...rows,own]:rows
    try{localStorage.setItem(key,JSON.stringify(cache))}catch{}
  }
  render()
  load().then(({default:mqtt})=>{
    if(closed)return
    for(const url of brokers){
      let client
      try{
        client=mqtt.connect(url,{clean:true,connectTimeout:5000,reconnectPeriod:5000,resubscribe:false,queueQoSZero:false})
      }catch{continue}
      clients.push(client)
      client.on('error',()=>{})
      client.on('close',()=>{active.delete(client);if(!closed)connection(active.size)})
      client.on('connect',()=>client.subscribe(root+'+',{qos:1},(err,grants)=>{
        if(closed||err||grants?.[0]?.qos===128||client.connected===false)return
        active.add(client);connection(active.size)
      }))
      client.on('message',(topic,data)=>{
        if(closed||!topic.startsWith(root)||data.length>512)return
        try{
          const row=JSON.parse(data.toString())
          if(root+row.id!==topic||!table.accept(row))return
          if(!flush)flush=setTimeout(()=>{flush=null;render()},160)
        }catch{}
      })
    }
  }).catch(()=>{if(!closed)connection(0)})
  return {
    async submit(name,ms){
      if(closed)throw Error('랭킹보드를 다시 열어 주세요.')
      const row={id,name:driverName(name),ms,course}
      if(!row.name||!validLap(course,ms))throw Error('유효한 게스트 ID와 완주 기록이 필요해요.')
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
      closed=true;clearTimeout(flush)
      for(const client of clients)client.end(true)
      active.clear()
    }
  }
}
