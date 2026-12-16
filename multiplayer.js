import {openLinks} from './room-links.js'

export const MAX_PLAYERS=8,CODE_LENGTH=6
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const PLAYER_COLORS=['#ffd12e','#38d6ff','#ff6885','#75f59b','#c896ff','#ff9a45','#6aa5ff','#f5ee72']
export const MULTIPLAYER_ERRORS={
  'room-not-found':'방을 찾을 수 없어요. 방 코드와 방장이 접속 중인지 확인해 주세요.',
  'room-full':'방 인원이 가득 찼어요. (최대 8명)',
  'signal':'연결이 지연되고 있어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
  'host-left':'방장이 방을 닫았어요.',
  'host-gone':'방장과의 연결이 끊어졌어요.',
  'code':'방 코드는 영문과 숫자 6자리예요.',
}
export function normalizeCode(value){
  return String(value??'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,CODE_LENGTH)
}
export function makeRoomCode(){
  return Array.from(crypto.getRandomValues(new Uint8Array(CODE_LENGTH)),b=>chars[b%chars.length]).join('')
}
const guestId=id=>typeof id==='string'&&/^[0-9a-f]{24}$/.test(id)
const player=(id,slot)=>({id,slot,color:PLAYER_COLORS[slot],name:slot?`게스트 ${slot}`:'방장'})
function carState(s){
  if(!s||!Number.isFinite(s.s)||!Number.isFinite(s.x))return null
  const n=(x,a,b)=>Number.isFinite(x)?Math.round(Math.min(b,Math.max(a,x))*1000)/1000:0
  return {s:n(s.s,0,7003.999),x:n(s.x,-30,40),yaw:n(s.yaw,-Math.PI,Math.PI),v:n(s.v,-30,140),st:n(s.st,-1,1),b:!!s.b}
}

// One authoritative roster and race clock. A guest can retry the same hello
// over a different route without taking a second slot or restarting the race.
export function createMultiplayer(cb={},connect=openLinks){
  let room=null,errorKey=null
  function getState(){
    const r=room
    return {role:r?.role??null,status:r?.status??'idle',code:r?.code??'',selfId:r?.id??null,
      players:r?.players.slice()??[],started:!!r?.race,env:r?.env??null,max:MAX_PLAYERS,
      error:MULTIPLAYER_ERRORS[errorKey]??null,errorKey}
  }
  const emit=()=>cb.onChange?.(getState())
  const send=(rec,msg)=>rec.link.send(rec.id,msg)
  function broadcast(r,msg){for(const rec of r.peers.values())send(rec,msg)}
  function finish(reason,notify=true){
    const r=room;room=null;errorKey=reason
    if(r){
      clearInterval(r.timer);clearInterval(r.stream)
      if(!reason&&r.role==='host')broadcast(r,{type:'closed'})
      if(!reason&&r.role==='guest')r.link.send('host',{type:'bye'})
      r.close?.()
    }
    if(notify){emit();cb.onLeave?.(reason||'left')}
  }
  function snapshot(r,echo){
    return {type:'room',players:r.players.map(p=>[p.id,p.slot]),rev:r.rev,env:r.env,race:r.race,
      startAt:r.startAt,clock:Date.now(),echo}
  }
  function roster(r){
    r.players=[player('host',0),...Array.from(r.peers.values(),rec=>player(rec.id,rec.slot))]
    r.rev++;broadcast(r,snapshot(r));emit()
  }
  function hostMessage(r,id,msg,link){
    if(!guestId(id)||r.role!=='host')return
    let rec=r.peers.get(id)
    if(msg.type==='hello'){
      if(cb.circuit&&msg.circuit!==cb.circuit){link.send(id,{type:'course',circuit:cb.circuit});return}
      if(!rec){
        if(r.players.length>=MAX_PLAYERS){link.send(id,{type:'full'});return}
        let slot=1;while(r.players.some(p=>p.slot===slot))slot++
        rec={id,slot,lastSeen:Date.now(),link,seq:0,lastSent:0}
        r.peers.set(id,rec)
        r.players.push(player(id,slot));r.rev++
        const update=snapshot(r,msg.sent)
        for(const peer of r.peers.values())send(peer,peer===rec?update:snapshot(r))
        emit();return
      }
      rec.link=link
    }
    if(!rec||link!==rec.link)return
    rec.lastSeen=Date.now()
    if(msg.type==='bye'){r.peers.delete(id);roster(r)}
    else if(msg.type==='hello'||msg.type==='ping'){
      send(rec,msg.type==='hello'||msg.rev!==r.rev?snapshot(r,msg.sent):{type:'pong',echo:msg.sent,clock:Date.now()})
    }else if(msg.type==='car'&&r.race&&msg.race===r.race&&msg.seq>rec.seq){
      const state=carState(msg.state);if(!state)return
      rec.seq=msg.seq;rec.state=state;rec.moved=Date.now()
      cb.onState?.(id,state)
    }
  }
  function guestMessage(r,id,msg,link){
    if(id!=='host'||(link!==r.link&&msg.type!=='room'))return
    if(msg.type==='closed'){finish('host-left');return}
    if(msg.type==='full'){finish('room-full');return}
    if(msg.type==='course'&&['spa','monaco','yas'].includes(msg.circuit)&&msg.circuit!==cb.circuit){
      finish(null,false);cb.onCourse?.(msg.circuit,r.code);return
    }
    const now=Date.now()
    if(msg.type==='room'){
      if(!Array.isArray(msg.players)||msg.players.length>MAX_PLAYERS||msg.rev<r.rev)return
      const players=[]
      for(const pair of msg.players){
        if(!Array.isArray(pair))return
        const [pid,slot]=pair
        if(!Number.isInteger(slot)||slot<0||slot>=MAX_PLAYERS||(slot===0?pid!=='host':!guestId(pid)))return
        players.push(player(pid,slot))
      }
      if(!players.some(p=>p.id===r.id))return
      r.lastSeen=now;r.link=link;r.role='guest';r.status='joined'
      r.players=players;r.rev=msg.rev
      if(Number.isFinite(msg.echo))r.delay=Math.min(900,Math.max(0,(now-msg.echo)/2))
      const fresh=msg.race>r.race
      r.race=msg.race;r.env=msg.env
      if(fresh){
        // Translate the host's countdown into local time, even when the two
        // device clocks disagree. Late joiners won't replay the red lights.
        r.env={...msg.env,startAt:now+(msg.startAt-msg.clock)-r.delay}
        r.carSeq=0
      }
      emit();if(fresh)cb.onStart?.(r.env)
      return
    }
    if(!r.role)return
    r.lastSeen=now
    if(msg.type==='pong'&&Number.isFinite(msg.echo))r.delay=Math.min(r.delay,(now-msg.echo)/2)
    if(!r.race||msg.race!==r.race)return
    if(msg.type==='env'&&msg.env){r.env=msg.env;cb.onEnv?.(msg.env)}
    if(msg.type==='cars'&&msg.seq>r.carSeq&&Array.isArray(msg.cars)){
      r.carSeq=msg.seq
      for(const row of msg.cars.slice(0,MAX_PLAYERS)){
        if(!Array.isArray(row)||row[0]===r.id||!r.players.some(p=>p.id===row[0]))continue
        const state=carState(row[1]);if(state)cb.onState?.(row[0],state)
      }
    }
  }
  function hello(r){
    const routes=r.links.filter(link=>link.open)
    if(!routes.length)return
    r.link=routes[r.attempt++%routes.length]
    r.link.send('host',{type:'hello',sent:Date.now(),circuit:cb.circuit})
    r.lastHello=Date.now()
  }
  function heartbeat(r){
    const now=Date.now()
    if(!r.role&&now-r.created>14500){finish(r.links.length?'room-not-found':'signal');return}
    if(r.host){
      for(const rec of r.peers.values())if(now-rec.lastSeen>16000){r.peers.delete(rec.id);roster(r)}
    }else if(now-r.lastSeen>14500)finish('host-gone')
    else if(!r.role||!r.link?.open||now-r.lastSeen>4700){if(now-r.lastHello>1100)hello(r)}
    else r.link.send('host',{type:'ping',sent:now,rev:r.rev})
  }
  // At most one snapshot per display interval, regardless of room size.
  // Bundle all other cars for each guest; the relay gets at most 10 Hz.
  function stream(r){
    if(!r.race||!r.peers.size)return
    const now=performance.now(),cars=[]
    if(r.state&&Date.now()-r.moved<400)cars.push(['host',r.state])
    for(const rec of r.peers.values())if(rec.state&&Date.now()-rec.moved<400)cars.push([rec.id,rec.state])
    if(!cars.length)return
    const packet={type:'cars',race:r.race,seq:++r.seq,cars}
    for(const rec of r.peers.values()){
      if(rec.link.kind==='relay'&&now-rec.lastSent<95)continue
      rec.lastSent=now;send(rec,packet)
    }
  }
  function open(host,code){
    finish(null,false)
    if(code.length!==CODE_LENGTH){finish('code');return false}
    const id=host?'host':Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('')
    const r=room={host,code,id,status:host?'creating':'joining',peers:new Map(),players:[],links:[],attempt:0,
      created:Date.now(),lastHello:0,lastSeen:Date.now(),lastSent:0,seq:0,carSeq:0,rev:0,race:0,delay:0}
    emit()
    r.timer=setInterval(()=>{if(room===r)heartbeat(r)},1500)
    r.close=connect(code,id,link=>{
      if(room!==r)return
      if(host){
        if(r.role)return
        r.role='host';r.status='hosting';r.players=[player('host',0)]
        r.stream=setInterval(()=>stream(r),50);emit()
      }else{
        if(!r.links.includes(link))r.links.push(link)
        if(!r.role&&!r.link?.open)hello(r)
      }
    },(from,msg,link)=>{
      if(room!==r||!msg||typeof msg!=='object')return
      if(host)hostMessage(r,from,msg,link);else guestMessage(r,from,msg,link)
    })
    return true
  }
  function startRace(env){
    const r=room;if(r?.role!=='host')return
    r.startAt=Date.now()+650;r.race++;r.rev++;r.env={...env,startAt:r.startAt};r.state=null
    for(const rec of r.peers.values())rec.state=null
    broadcast(r,snapshot(r));emit();return r.env
  }
  function broadcastEnv(env){
    const r=room;if(r?.role!=='host'||!r.race)return
    r.env={...r.env,...env};broadcast(r,{type:'env',race:r.race,env:r.env})
  }
  function sendState(state){
    const r=room;if(!r?.race||!state)return
    if(r.host){r.state=carState(state);r.moved=Date.now();return}
    const now=performance.now()
    if(r.link.kind==='relay'&&now-r.lastSent<95)return
    r.lastSent=now;r.link.send('host',{type:'car',race:r.race,seq:++r.seq,state:carState(state)})
  }
  return {host:()=>open(true,makeRoomCode()),join:code=>open(false,normalizeCode(code)),leave:()=>finish(null),
    startRace,broadcastEnv,sendState,getState,clearError(){errorKey=null},
    get connected(){return !!room?.role},get role(){return room?.role??null}}
}
