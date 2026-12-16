import Peer from 'peerjs'

// Ghost multiplayer for friends on the same Wi-Fi. The host's browser holds the
// room; PeerJS Cloud only brokers the WebRTC handshake and game data flows
// directly between devices. Room codes are short and human-friendly.
export const MAX_PLAYERS=8
export const CODE_LENGTH=6
const CODE_CHARS='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const PEER_PREFIX='triplea-spa-v2-'
export const PLAYER_COLORS=['#ffd12e','#38d6ff','#ff6885','#75f59b','#c896ff','#ff9a45','#6aa5ff','#f5ee72']

export const MULTIPLAYER_ERRORS={
  'network-check':'같은 Wi-Fi 확인에 실패했어요. 인터넷 연결을 확인한 뒤 다시 시도해 주세요.',
  'not-same-network':'같은 Wi-Fi에 연결된 기기만 참가할 수 있어요.',
  'room-not-found':'방을 찾을 수 없어요. 코드를 확인해 주세요.',
  'room-full':'방 인원이 가득 찼어요. (최대 8명)',
  'join-timeout':'방에 연결하지 못했어요. 같은 Wi-Fi인지 확인하고 다시 시도해 주세요.',
  'join-closed':'방에 연결하지 못했어요. 다시 시도해 주세요.',
  'join-failed':'방에 연결하지 못했어요. 같은 Wi-Fi인지 확인해 주세요.',
  'signal':'연결 서버에 닿지 않아요. 인터넷 연결을 확인해 주세요.',
  'webrtc':'이 브라우저에서는 멀티플레이 연결을 지원하지 않아요.',
  'browser':'이 브라우저에서는 멀티플레이를 사용할 수 없어요.',
  'host-left':'방장이 방을 닫았어요.',
  'host-gone':'방장과의 연결이 끊어졌어요.',
  'code':'방 코드는 영문과 숫자 6자리예요.',
}

export function normalizeCode(value){
  return String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,CODE_LENGTH)
}
export function makeRoomCode(){
  const bytes=new Uint8Array(CODE_LENGTH)
  if(globalThis.crypto?.getRandomValues)globalThis.crypto.getRandomValues(bytes)
  else for(let i=0;i<CODE_LENGTH;i++)bytes[i]=Math.floor(Math.random()*256)
  return Array.from(bytes,b=>CODE_CHARS[b%CODE_CHARS.length]).join('')
}
const validIp=ip=>/^\d{1,3}(\.\d{1,3}){3}$/.test(ip)
let ipCache=null
async function getPublicIp(){
  if(ipCache&&Date.now()-ipCache.at<60000)return ipCache.ip
  for(const url of ['https://api.ipify.org?format=json','https://ipv4.icanhazip.com']){
    try{
      const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),4000)
      const res=await fetch(url,{signal:ctrl.signal,cache:'no-store'})
      clearTimeout(timer)
      if(!res.ok)continue
      const text=(await res.text()).trim()
      let ip=text
      try{ip=JSON.parse(text).ip}catch{}
      if(validIp(ip)){ipCache={ip,at:Date.now()};return ip}
    }catch{/* try the next address service */}
  }
  throw new Error('network-check')
}
// Both devices hash their public address with the room code as a salt. Raw IP
// addresses never enter the room or leave the browser. Devices on the same
// Wi-Fi share this value; a device on another network gets a different one.
export async function networkIdFor(ip,code){
  const data=new TextEncoder().encode(`triplea-spa-v2|${normalizeCode(code)}|${ip}`)
  if(globalThis.crypto?.subtle){
    const digest=await crypto.subtle.digest('SHA-256',data)
    return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('').slice(0,32)
  }
  let h=2166136261
  for(const b of data)h=Math.imul(h^b,16777619)
  return (h>>>0).toString(16).padStart(8,'0').repeat(4)
}
const peerErrorKey=type=>type==='browser-incompatible'||type==='webrtc'?'webrtc':'signal'

function sanitizeState(state){
  if(!state||typeof state!=='object')return null
  const num=(v,min,max)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):0
  return {s:num(state.s,0,7003.999),x:num(state.x,-30,40),yaw:num(state.yaw,-Math.PI,Math.PI),v:num(state.v,-30,140),st:num(state.st,-1,1),b:!!state.b}
}

export function createMultiplayer(callbacks={}){
  const cb=callbacks
  let session=0,peer=null,role=null,status='idle',code=null,selfId=null,network=null,errorKey=null
  let players=[],roomEnv=null,roomStarted=false
  let conns=new Map(),pending=new Map(),guestConn=null,joinTimer=0,heartbeat=0
  let peerConnSeq=0,lastHostSeen=0,ipAddress=null

  const getState=()=>({role,code,status,error:errorKey?MULTIPLAYER_ERRORS[errorKey]||MULTIPLAYER_ERRORS['join-failed']:null,errorKey,selfId,players:players.map(p=>({...p})),started:roomStarted,env:roomEnv,max:MAX_PLAYERS})
  const emit=()=>{try{cb.onChange?.(getState())}catch{}}
  const inRoom=()=>!!role&&(status==='hosting'||status==='joined'||status==='joining'||status==='creating')
  const connected=()=>role==='host'?status==='hosting':role==='guest'&&status==='joined'&&!!guestConn?.open

  function stopHeartbeat(){if(heartbeat){clearInterval(heartbeat);heartbeat=0}}
  function shutdown(notify){
    stopHeartbeat()
    if(joinTimer){clearTimeout(joinTimer);joinTimer=0}
    const oldPeer=peer,oldConns=[...conns.values()],oldGuest=guestConn,oldPending=[...pending.values()]
    peer=null;conns=new Map();pending=new Map();guestConn=null
    if(notify==='host'){
      for(const rec of oldConns){try{if(rec.conn.open)rec.conn.send({type:'room-closed'})}catch{}}
    }else if(notify==='guest'){
      try{if(oldGuest?.open)oldGuest.send({type:'bye'})}catch{}
    }
    const finish=()=>{
      for(const rec of oldConns){try{rec.conn.close()}catch{}}
      for(const rec of oldPending){try{rec.conn.close()}catch{}}
      try{oldGuest?.close()}catch{}
      try{oldPeer?.destroy()}catch{}
    }
    if(notify==='host'||notify==='guest')setTimeout(finish,90);else finish()
  }
  function clearRoomState(){role=null;status='idle';code=null;selfId=null;network=null;players=[];roomEnv=null;roomStarted=false}
  function fail(key){
    session++
    shutdown(null);clearRoomState();errorKey=key;emit()
    try{cb.onLeave?.(key)}catch{}
  }
  function hostFail(key){
    session++
    shutdown(null);clearRoomState();errorKey=key;emit()
    try{cb.onLeave?.(key)}catch{}
  }
  function hostGone(key){
    const hadRoom=!!role
    session++
    shutdown(null);clearRoomState();errorKey=key;emit()
    if(hadRoom){try{cb.onLeave?.(key)}catch{}}
  }
  function roomSnapshot(){
    return {code,players:players.map(p=>({...p})),started:roomStarted,env:roomEnv}
  }
  function broadcast(message,exceptId){
    for(const [id,rec] of conns){
      if(id===exceptId)continue
      try{if(rec.conn.open)rec.conn.send(message)}catch{}
    }
  }
  function sendTo(conn,message){try{if(conn.open)conn.send(message)}catch{}}
  function broadcastRoom(){
    if(role!=='host')return
    const room=roomSnapshot()
    for(const rec of conns.values())sendTo(rec.conn,{type:'room',room})
  }
  function removeConnection(conn,announce=true){
    const found=findByConn(conn)
    if(found){
      const [id]=found
      conns.delete(id)
      players=players.filter(p=>p.id!==id)
      if(announce){broadcastRoom();emit()}
    }else pending.delete(conn)
  }
  function findByConn(conn){
    for(const [id,rec] of conns)if(rec.conn===conn)return [id,rec]
    return null
  }
  function startHeartbeat(mySession){
    stopHeartbeat()
    heartbeat=setInterval(()=>{
      if(mySession!==session)return
      const now=Date.now()
      if(role==='host'){
        for(const [id,rec] of [...conns]){
          if(now-rec.lastSeen>8500){
            conns.delete(id);players=players.filter(p=>p.id!==id)
            try{rec.conn.close()}catch{}
            broadcastRoom();emit()
          }
        }
      }else if(role==='guest'&&guestConn?.open){
        sendTo(guestConn,{type:'ping'})
        if(now-lastHostSeen>9000)hostGone('host-gone')
      }
    },2200)
  }

  /* Host -------------------------------------------------------------- */
  async function host(){
    session++;const mySession=session
    shutdown(null);clearRoomState();errorKey=null;status='creating';emit()
    let ip
    try{ip=await getPublicIp();ipAddress=ip}
    catch{hostFail('network-check');return}
    if(mySession!==session)return
    const start=()=>{
      const nextCode=makeRoomCode()
      networkIdFor(ip,nextCode).then(myNetwork=>{
        if(mySession!==session)return
        let attempt=0
        const openPeer=()=>{
          let p
          try{p=new Peer(PEER_PREFIX+nextCode,{debug:1})}catch{hostFail('webrtc');return}
          peer=p
          p.on('open',()=>{
            if(peer!==p||mySession!==session)return
            setupHost(nextCode,myNetwork,mySession)
          })
          p.on('connection',conn=>{
            if(peer!==p||mySession!==session)return
            acceptConnection(conn,nextCode,myNetwork,mySession)
          })
          p.on('error',err=>{
            if(peer!==p||mySession!==session)return
            if(err?.type==='unavailable-id'&&attempt<4){attempt++;try{p.destroy()}catch{};start();return}
            if(!inRoom())hostFail(peerErrorKey(err?.type))
            else if(err?.type==='browser-incompatible'||err?.type==='webrtc')hostFail('webrtc')
          })
          p.on('disconnected',()=>{
            if(peer!==p||mySession!==session)return
            setTimeout(()=>{if(peer===p&&mySession===session){try{p.reconnect()}catch{}}},900)
          })
        }
        openPeer()
      }).catch(()=>{if(mySession===session)hostFail('network-check')})
    }
    start()
  }
  function setupHost(roomCode,roomNetwork,mySession){
    role='host';status='hosting';code=roomCode;network=roomNetwork;selfId='host';errorKey=null
    players=[{id:'host',name:'방장',color:PLAYER_COLORS[0],slot:0}]
    roomEnv=null;roomStarted=false
    startHeartbeat(mySession);emit()
  }
  function acceptConnection(conn,roomCode,roomNetwork,mySession){
    let done=false
    const handshake=setTimeout(()=>{
      if(done||mySession!==session)return
      done=true;pending.delete(conn);try{conn.close()}catch{}
    },8000)
    pending.set(conn,{conn,timer:handshake})
    conn.on('data',msg=>{
      if(mySession!==session||peer===null||!msg||typeof msg!=='object')return
      if(msg.type==='hello'&&!done){
        done=true;clearTimeout(handshake);pending.delete(conn)
        if(msg.code!==roomCode||!msg.network||msg.network!==roomNetwork){
          sendTo(conn,{type:'rejected',reason:'network'});setTimeout(()=>{try{conn.close()}catch{}},80);return
        }
        if(players.length>=MAX_PLAYERS){
          sendTo(conn,{type:'rejected',reason:'full'});setTimeout(()=>{try{conn.close()}catch{}},80);return
        }
        const used=new Set(players.map(p=>p.slot))
        let slot=1;while(used.has(slot)&&slot<MAX_PLAYERS)slot++
        const id='p'+(++peerConnSeq)
        const player={id,name:`게스트 ${slot}`,color:PLAYER_COLORS[slot%PLAYER_COLORS.length],slot}
        const rec={conn,player,lastSeen:Date.now()}
        conns.set(id,rec);players.push(player)
        sendTo(conn,{type:'welcome',id,player,room:roomSnapshot()})
        broadcastRoom();emit();return
      }
      if(!done)return
      const found=findByConn(conn);if(!found)return
      const rec=found[1];rec.lastSeen=Date.now()
      if(msg.type==='state'){
        const state=sanitizeState(msg.state)
        if(state)broadcast({type:'state',id:found[0],state},found[0])
      }else if(msg.type==='ping'){sendTo(conn,{type:'pong'})}
      else if(msg.type==='bye'){done=false;try{conn.close()}catch{};removeConnection(conn)}
    })
    conn.on('close',()=>{if(mySession===session){done=false;clearTimeout(handshake);removeConnection(conn)}})
    conn.on('error',()=>{if(mySession===session){clearTimeout(handshake);try{conn.close()}catch{}}})
  }

  /* Guest ------------------------------------------------------------- */
  async function join(rawCode){
    session++;const mySession=session
    const wanted=normalizeCode(rawCode)
    shutdown(null);clearRoomState();errorKey=null
    if(wanted.length!==CODE_LENGTH){errorKey='code';emit();return false}
    code=wanted;status='joining';emit()
    let ip
    try{ip=await getPublicIp()}
    catch{hostGone('network-check');return false}
    if(mySession!==session)return false
    let myNetwork
    try{myNetwork=await networkIdFor(ip,wanted)}catch{hostGone('network-check');return false}
    if(mySession!==session)return false
    let joined=false,finished=false
    const failOnce=key=>{if(finished)return;finished=true;if(joinTimer)clearTimeout(joinTimer);hostGone(key)}
    let p
    try{p=new Peer({debug:1})}catch{hostGone('webrtc');return false}
    peer=p
    joinTimer=setTimeout(()=>{if(!joined)failOnce('join-timeout')},13000)
    p.on('open',()=>{
      if(peer!==p||mySession!==session)return
      let conn
      try{conn=p.connect(PEER_PREFIX+wanted,{reliable:true,metadata:{v:2}})}catch{failOnce('join-failed');return}
      guestConn=conn
      conn.on('open',()=>{if(mySession===session)sendTo(conn,{type:'hello',code:wanted,network:myNetwork})})
      conn.on('data',msg=>{
        if(mySession!==session||peer!==p||!msg||typeof msg!=='object')return
        lastHostSeen=Date.now()
        if(msg.type==='rejected'){
          failOnce(msg.reason==='network'?'not-same-network':msg.reason==='full'?'room-full':'join-failed');return
        }
        if(msg.type==='welcome'&&!joined){
          if(msg.room?.code&&msg.room.code!==wanted){failOnce('join-failed');return}
          joined=true;finished=true;if(joinTimer){clearTimeout(joinTimer);joinTimer=0}
          role='guest';status='joined';selfId=msg.id;network=myNetwork;errorKey=null
          players=Array.isArray(msg.room?.players)?msg.room.players.map(x=>({...x})):[msg.player]
          roomEnv=msg.room?.env??null;roomStarted=!!msg.room?.started
          lastHostSeen=Date.now()
          startHeartbeat(mySession);emit()
          if(roomStarted&&roomEnv)try{cb.onStart?.(roomEnv,true)}catch{}
          return
        }
        if(!joined||role!=='guest')return
        if(msg.type==='room'){
          if(Array.isArray(msg.room?.players))players=msg.room.players.map(x=>({...x}))
          if(msg.room?.env)roomEnv=msg.room.env
          roomStarted=!!msg.room?.started;emit()
        }else if(msg.type==='env'){roomEnv=msg.env;try{cb.onEnv?.(msg.env)}catch{}}
        else if(msg.type==='start'){
          roomEnv=msg.env;roomStarted=true;emit()
          try{cb.onStart?.(msg.env)}catch{}
        }else if(msg.type==='state'){
          if(msg.id!==selfId)try{cb.onState?.(msg.id,msg.state)}catch{}
        }else if(msg.type==='room-closed'){
          hostGone('host-left')
        }
      })
      conn.on('open',()=>{})
      conn.on('close',()=>{
        if(mySession!==session||peer!==p)return
        if(joined)hostGone('host-gone')
        else if(!finished)failOnce('join-closed')
      })
      conn.on('error',()=>{if(mySession===session&&peer===p&&!joined&&!finished)failOnce('join-failed')})
    })
    p.on('error',err=>{
      if(peer!==p||mySession!==session)return
      if(!joined){failOnce(err?.type==='peer-unavailable'?'room-not-found':peerErrorKey(err?.type));return}
      if(err?.type==='browser-incompatible'||err?.type==='webrtc')hostGone('webrtc')
    })
    p.on('disconnected',()=>{
      if(peer!==p||mySession!==session)return
      setTimeout(()=>{if(peer===p&&mySession===session){try{p.reconnect()}catch{}}},900)
    })
    return true
  }

  /* Shared ------------------------------------------------------------ */
  function leave(){
    const oldRole=role
    session++
    shutdown(oldRole==='host'?'host':'guest')
    clearRoomState();errorKey=null;emit()
    try{cb.onLeave?.('left')}catch{}
  }
  function startRace(env){
    if(role!=='host'||status!=='hosting')return
    roomEnv=env;roomStarted=true;broadcast({type:'start',env});emit()
  }
  function broadcastEnv(env){
    if(role!=='host'||status!=='hosting'||!roomEnv&&!env)return
    roomEnv=env;broadcast({type:'env',env})
  }
  function sendState(state){
    if(!connected()||!state)return
    if(role==='host')broadcast({type:'state',id:'host',state})
    else sendTo(guestConn,{type:'state',state})
  }
  function clearError(){if(errorKey){errorKey=null;emit()}}
  return {host,join,leave,startRace,broadcastEnv,sendState,clearError,getState,get inRoom(){return inRoom()},get connected(){return connected()},get role(){return role}}
}
