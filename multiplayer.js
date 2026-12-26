import {resolvePairs} from './race-contact.js'
import {Standings} from './standings.js'
import {length,timingLine,isCircuit} from './circuit.js'
import {RED_MS} from './launch.js'
import {openLinks} from './room-links.js'
import {raceControl,hazardLevel} from './race-control.js'

export const MAX_PLAYERS=10,CODE_LENGTH=6
const chars='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const PLAYER_COLORS=['#ffd12e','#38d6ff','#ff6885','#75f59b','#c896ff','#ff9a45','#6aa5ff','#f5ee72','#ff8145','#859aff']
export const MULTIPLAYER_ERRORS={
  'room-not-found':'방을 찾을 수 없어요. 방 코드와 방장이 접속 중인지 확인해 주세요.',
  'room-full':'방 인원이 가득 찼어요. (최대 10명)',
  'update':'겨울 레이스 버전이 달라요. 모두 새로고침한 뒤 다시 참가해 주세요.',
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
export function driverName(value){
  if(typeof value!=='string')return ''
  return Array.from(value.normalize('NFC').replace(/[\p{Cc}\p{Cf}<>]/gu,'').replace(/\s+/g,' ').trim()).slice(0,12).join('')
}
const player=(id,slot,name)=>({id,slot,color:PLAYER_COLORS[slot],name:driverName(name)||(slot?`게스트 ${slot}`:'방장')})
function carState(s){
  if(!s||!Number.isFinite(s.s)||!Number.isFinite(s.x))return null
  const n=(x,a,b)=>Number.isFinite(x)?Math.round(Math.min(b,Math.max(a,x))*1000)/1000:0
  const hazards=Array.isArray(s.hazards)?s.hazards.slice(-6).filter(a=>Number.isSafeInteger(a?.id)&&a.id>0&&hazardLevel(a.kind,a.s,a.x))
    .map(({id,kind,s,x})=>({id,kind,s,x})):undefined
  return {hazards,pit:!!s.pit,disabled:!!s.disabled,s:n(s.s,0,length-.001),x:n(s.x,-30,40),yaw:n(s.yaw,-Math.PI,Math.PI),v:n(s.v,-30,140),st:n(s.st,-1,1),b:!!s.b,lit:!!s.lit,flame:n(s.flame,0,1),tyre:Math.round(n(s.tyre,0,4)),drs:!!s.drs,
    height:n(s.height,0,9),airPitch:n(s.airPitch,-16,16),airRoll:n(s.airRoll,-24,24),
    travel:n(s.travel??s.yaw,-Math.PI,Math.PI),damage:Math.round(n(s.damage,0,0x3ffffff)),service:!!s.service,divided:!!s.divided,recovery:Math.round(n(s.recovery,0,65535)),lift:n(s.lift,0,.18),out:n(s.out,0,.6)}
}

// One authoritative roster and race clock. A guest can retry the same hello
// over a different route without taking a second slot or restarting the race.
export function createMultiplayer(cb={},connect=openLinks){
  let room=null,errorKey=null,name=driverName(cb.name)
  function getState(){
    const r=room
    return {role:r?.role??null,status:r?.status??'idle',code:r?.code??'',selfId:r?.id??null,
      players:r?.players.slice()??[],started:!!r?.race,env:r?.env??null,flags:!!r?.flags,max:MAX_PLAYERS,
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
    return {type:'room',winter:1,players:r.players.map(p=>[p.id,p.slot,p.name]),rev:r.rev,env:r.env,race:r.race,
      startAt:r.startAt,clock:Date.now(),echo,flags:r.flags}
  }
  function roster(r){
    r.players=[player('host',0,name),...Array.from(r.peers.values(),rec=>player(rec.id,rec.slot,rec.name))]
    r.rev++;broadcast(r,snapshot(r));emit()
  }
  function hostMessage(r,id,msg,link){
    if(!guestId(id)||r.role!=='host')return
    let rec=r.peers.get(id)
    if(msg.type==='hello'){
      if(msg.winter!==1){link.send(id,{type:'update'});return}
      if(cb.circuit&&msg.circuit!==cb.circuit){link.send(id,{type:'course',circuit:cb.circuit});return}
      if(!rec){
        if(r.players.length>=MAX_PLAYERS){link.send(id,{type:'full'});return}
        let slot=1;while(r.players.some(p=>p.slot===slot))slot++
        rec={id,slot,name:driverName(msg.name),route:msg.route||0,lastSeen:Date.now(),link,seq:0,outSeq:0,lastSent:0}
        r.peers.set(id,rec)
        r.players.push(player(id,slot,rec.name));r.rev++
        const update=snapshot(r,msg.sent)
        for(const peer of r.peers.values())send(peer,peer===rec?update:snapshot(r))
        emit();return
      }
      if((msg.route||0)<rec.route)return
      rec.route=msg.route||0
      rec.link=link
    }
    if(!rec||link!==rec.link)return
    rec.lastSeen=Date.now()
    if(msg.type==='rename'||msg.type==='ping'||msg.type==='hello'){
      const next=driverName(msg.name)
      if(next&&next!==rec.name){rec.name=next;roster(r)}
    }
    if(msg.type==='bye'){r.peers.delete(id);roster(r)}
    else if(msg.type==='hello'||msg.type==='ping'){
      send(rec,msg.type==='hello'||msg.rev!==r.rev?snapshot(r,msg.sent):{type:'pong',echo:msg.sent,clock:Date.now()})
    }else if(msg.type==='car'&&r.race&&msg.race===r.race&&msg.seq>rec.seq){
      const state=carState(msg.state);if(!state)return
      r.board.sample(id,state.s,Date.now(),rec.slot,state.recovery)
      rec.seq=msg.seq;rec.state=state;rec.moved=Date.now()
      cb.onState?.(id,state)
    }
  }
  function guestMessage(r,id,msg,link){
    if(id!=='host'||(link!==r.link&&msg.type!=='room'))return
    if(msg.type==='handoff'&&r.role==='guest'&&guestId(msg.successor)&&normalizeCode(msg.code)===msg.code&&msg.code.length===6){
      open(r.id===msg.successor,msg.code)
      cb.onHandoff?.()
      return
    }
    if(msg.type==='closed'){finish('host-left');return}
    if(msg.type==='full'){finish('room-full');return}
    if(msg.type==='update'||msg.type==='room'&&msg.winter!==1){finish('update');return}
    if(msg.type==='course'&&isCircuit(msg.circuit)&&msg.circuit!==cb.circuit){
      finish(null,false);cb.onCourse?.(msg.circuit,r.code);return
    }
    const now=Date.now()
    if(msg.type==='room'){
      if(r.link?.open&&r.link.kind==='direct'&&link.kind!=='direct'&&now-r.lastSeen<2200)return
      if(!Array.isArray(msg.players)||msg.players.length>MAX_PLAYERS||msg.rev<r.rev)return
      const players=[]
      for(const pair of msg.players){
        if(!Array.isArray(pair))return
        const [pid,slot,nickname]=pair
        if(!Number.isInteger(slot)||slot<0||slot>=MAX_PLAYERS||(slot===0?pid!=='host':!guestId(pid)))return
        players.push(player(pid,slot,nickname))
      }
      if(!players.some(p=>p.id===r.id))return
      r.attempt=0;r.lastSeen=now;r.link=link;r.role='guest';r.status='joined'
      r.players=players;r.rev=msg.rev
      if(Number.isFinite(msg.echo))r.delay=Math.min(900,Math.max(0,(now-msg.echo)/2))
      const fresh=msg.race>r.race
      const changed=r.flags!==!!msg.flags
      r.race=msg.race;r.env=msg.env;r.flags=!!msg.flags
      if(changed&&!fresh)cb.onFlags?.(r.flags)
      if(fresh){
        // Translate the host's countdown into local time, even when the two
        // device clocks disagree. Late joiners won't replay the red lights.
        r.env={...msg.env,startAt:now+(msg.startAt-msg.clock)-r.delay}
        r.carSeq=0;r.loss=0
      }
      emit();if(fresh)cb.onStart?.(r.env)
      return
    }
    if(!r.role)return
    r.lastSeen=now
    if(msg.type==='pong'&&Number.isFinite(msg.echo))r.delay=.75*r.delay+.25*Math.max(0,(now-msg.echo)/2)
    if(!r.race||msg.race!==r.race)return
    if(msg.type==='impact'&&r.env?.solid===true)cb.onImpact?.(msg.hit)
    if(msg.type==='board'&&Array.isArray(msg.rows)&&msg.rows.length<=MAX_PLAYERS)cb.onBoard?.(msg.rows,r.env,Math.round(2*r.delay),Math.round(100*(r.loss||0)))
    if(msg.type==='env'&&msg.env){r.env=msg.env;cb.onEnv?.(msg.env)}
    if(msg.type==='cars'&&msg.seq>r.carSeq&&Array.isArray(msg.cars)){
      if(r.carSeq){
        const span=msg.seq-r.carSeq
        r.loss=.95*(r.loss||0)+.05*(span-1)/span
      }
      r.carSeq=msg.seq
      if(r.flags&&msg.rev===r.rev&&msg.control?.sc){
        const rule=msg.rule
        cb.onControl?.(msg.control,rule&&Number.isFinite(rule.cap)?rule:null)
      }
      for(const row of msg.cars.slice(0,MAX_PLAYERS)){
        if(!Array.isArray(row)||row[0]===r.id||!r.players.some(p=>p.id===row[0]))continue
        const state=carState(row[1])
        if(state)cb.onState?.(row[0],state,row[2])
      }
    }
  }
  function rename(value){
    const next=driverName(value)
    if(!room?.role||!next)return false
    name=next
    if(room.host)roster(room)
    else room.link.send('host',{type:'rename',name})
    return true
  }
  function hello(r,preferred){
    const routes=r.links.filter(link=>link.open)
    if(!routes.length)return
    r.link=preferred||routes[r.attempt%routes.length]
    r.attempt++
    r.link.send('host',{type:'hello',winter:1,name,route:++r.route,sent:Date.now(),circuit:cb.circuit})
    r.lastHello=Date.now()
  }
  function heartbeat(r){
    const now=Date.now()
    if(!r.role&&now-r.created>14500){finish(r.links.length?'room-not-found':'signal');return}
    if(r.host){
      for(const rec of r.peers.values())if(now-rec.lastSeen>16000){r.peers.delete(rec.id);roster(r)}
    }else if(now-r.lastSeen>14500)finish('host-gone')
    else if(!r.role||!r.link?.open||now-r.lastSeen>2300){if(now-r.lastHello>Math.min(4000,300*2**Math.min(3,r.attempt)))hello(r)}
    else if(now-(r.lastPing||0)>950){r.lastPing=now;r.link.send('host',{type:'ping',name,sent:now,rev:r.rev})}
  }
  // At most one snapshot per display interval, regardless of room size.
  // Bundle all other cars for each guest; the relay gets at most 12.5 Hz.
  function stream(r){
    if(!r.race)return
    if(!r.lastBoard||Date.now()-r.lastBoard>=250){
      r.lastBoard=Date.now()
      const rows=r.board.table(r.players)
      for(const row of rows){
        const car=row.id===r.id?r.state:r.peers.get(row.id)?.state
        row.tyre=car?.tyre??1;row.pit=!!car?.pit
      }
      cb.onBoard?.(rows,r.env,null)
      broadcast(r,{type:'board',race:r.race,rows})
    }
    if(!r.peers.size&&!r.director)return
    const now=performance.now(),cars=[]
    if(r.state&&Date.now()-r.moved<400)cars.push(['host',r.state,r.moved])
    for(const rec of r.peers.values())if(rec.state&&Date.now()-rec.moved<400)cars.push([rec.id,rec.state,rec.moved])
    if(!cars.length)return
    if(r.env.solid===true&&Date.now()>=r.startAt+RED_MS){
      resolvePairs(cars,length,Date.now(),r.contacts,(id,hit)=>{
        if(id==='host')cb.onImpact?.(hit)
        else send(r.peers.get(id),{type:'impact',race:r.race,hit})
      })
    }
    // Only the room owner computes incidents and the train. Each driver
    // receives just their own longitudinal constraint at the pose cadence.
    let field,control
    if(r.director&&Date.now()>=r.startAt+RED_MS){
      field=new Map(cars.map(([id,pose])=>{
        const entry=r.board.entries.get(id),slot=r.peers.get(id)?.slot||0
        return [id,{...pose,id,slot,distance:entry?.d??r.board.initial(slot),finish:entry?.finish}]
      }))
      const dt=Math.min(.12,Math.max(0,(now-(r.lastControl??now-40))/1000))
      r.lastControl=now
      control=r.director.step(dt,[...field.values()],r.surface||{})
      cb.onControl?.(control,field.get('host')?.control??null)
    }
    const packet={type:'cars',race:r.race,cars,control,rev:r.rev}
    for(const rec of r.peers.values()){
      if(rec.link.kind==='relay'&&now-rec.lastSent<75)continue
      rec.lastSent=now;send(rec,{...packet,rule:field?.get(rec.id)?.control,seq:++rec.outSeq})
    }
  }
  function open(host,code){
    finish(null,false)
    if(code.length!==CODE_LENGTH){finish('code');return false}
    const id=host?'host':Array.from(crypto.getRandomValues(new Uint8Array(12)),x=>x.toString(16).padStart(2,'0')).join('')
    const r=room={host,code,id,flags:host&&!!cb.flags?.(),status:host?'creating':'joining',peers:new Map(),players:[],links:[],attempt:0,route:0,
      created:Date.now(),lastHello:0,lastSeen:Date.now(),lastSent:0,seq:0,carSeq:0,rev:0,race:0,delay:0}
    emit()
    r.timer=setInterval(()=>{if(room===r)heartbeat(r)},300)
    r.close=connect(code,id,link=>{
      if(room!==r)return
      if(host){
        if(r.role)return
        r.role='host';r.status='hosting';r.players=[player('host',0,name)]
        r.stream=setInterval(()=>stream(r),40);emit()
      }else{
        if(!r.links.includes(link))r.links.push(link)
        if(!r.link?.open||link.kind==='direct'||(!r.role&&r.link.kind!=='direct'))hello(r,link)
      }
    },(from,msg,link)=>{
      if(room!==r||!msg||typeof msg!=='object')return
      if(host)hostMessage(r,from,msg,link);else guestMessage(r,from,msg,link)
    })
    return true
  }
  function handoff(){
    const r=room
    if(r?.role!=='host'||!r.peers.size)return
    const successor=r.players[1].id,code=makeRoomCode()
    // Guests reconnect to a fresh namespace so an old PeerJS host lease
    // cannot block the successor. The next race starts from the lobby.
    for(const rec of [...r.peers.values()])send(rec,{type:'handoff',successor,code})
    r.role=null
    finish(null)
  }
  function startRace(env){
    const r=room;if(r?.role!=='host')return
    r.flags=env.flags??r.flags;r.director=r.flags?raceControl():null;r.lastControl=null;r.surface=null
    r.startAt=Date.now()+650;r.race++;r.rev++;r.env={...env,flags:r.flags,startAt:r.startAt};r.state=null
    r.contacts=new Map()
    r.board=new Standings(length,timingLine,r.startAt+RED_MS,env.laps,env.solid===true)
    for(const rec of r.peers.values())rec.state=null
    broadcast(r,snapshot(r));emit();return r.env
  }
  function setFlags(enabled){
    const r=room
    if(r?.role!=='host'||r.flags===enabled)return
    r.flags=!!enabled
    if(r.env)r.env.flags=r.flags
    r.director=r.race&&r.flags?raceControl():null;r.lastControl=null
    cb.onFlags?.(r.flags);roster(r)
  }
  function broadcastEnv(env){
    const r=room;if(r?.role!=='host'||!r.race)return
    r.env={...r.env,...env};broadcast(r,{type:'env',race:r.race,env:r.env})
  }
  function sendState(state){
    const r=room;if(!r?.race||!state)return
    if(r.host){r.surface={wet:state.wet,rain:state.rain,snowRate:state.snowRate,snowCover:state.snowCover};r.board.sample(r.id,state.s,Date.now(),0,state.recovery);r.state=carState(state);r.moved=Date.now();return}
    const now=performance.now()
    if(r.link.kind==='relay'&&now-r.lastSent<75)return
    r.lastSent=now;r.link.send('host',{type:'car',race:r.race,seq:++r.seq,state:carState(state)})
  }
  return {host:()=>open(true,makeRoomCode()),join:code=>open(false,normalizeCode(code)),leave:()=>finish(null),
    rename,handoff,startRace,setFlags,broadcastEnv,sendState,getState,clearError(){errorKey=null},
    get connected(){return !!room?.role},get role(){return room?.role??null}}
}
