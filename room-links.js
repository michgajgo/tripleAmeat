// The guest prefers the low-latency WebRTC channel. If NAT, a mobile network
// or a blocked signalling service prevents it, both ends can meet over WSS.
// Neither transport needs to look up or compare the players' IP addresses.
const prefix='triplea-guest-v3-'
export const brokers=['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt']
const encode=new TextEncoder(),decode=new TextDecoder()

export function openLinks(code,id,ready,receive){
  const host=id==='host',closers=[]
  let closed=false,relayTimer
  async function direct(){
    const {default:Peer}=await import('peerjs')
    if(closed)return
    const peer=new Peer(prefix+(host?code:id),{debug:0})
    closers.push(()=>peer.destroy())
    function attach(channel){
      if(closed)return channel.close()
      const from=host?channel.peer.slice(prefix.length):'host'
      const link={kind:'direct',get open(){return channel.open},send(to,msg){
        if(!channel.open||to!==from)return
        if((msg.type==='cars'||msg.type==='car')&&channel.dataChannel?.bufferedAmount>8192)return
        try{channel.send(msg)}catch{/* heartbeat will retry another route */}
      }}
      channel.on('error',()=>channel.close())
      channel.on('data',msg=>{if(!closed)receive(from,msg,link)})
      if(!host)channel.on('open',()=>{if(!closed)ready(link)})
    }
    peer.on('error',()=>{})
    peer.on('open',()=>{
      if(closed)return
      if(host)ready(null)
      else attach(peer.connect(prefix+code,{reliable:true,serialization:'json'}))
    })
    if(host)peer.on('connection',attach)
    peer.on('disconnected',()=>setTimeout(()=>{
      if(!closed&&!peer.destroyed&&peer.disconnected)try{peer.reconnect()}catch{}
    },1600))
  }

  async function relays(){
    // No clear-text codes, player details or retained race history on the
    // shared broker. This is a short friends' code, not an account password.
    const [mqtt,hash,raw]=await Promise.all([import('mqtt'),
      crypto.subtle.digest('SHA-256',encode.encode(prefix+'topic:'+code)),
      crypto.subtle.digest('SHA-256',encode.encode(prefix+'key:'+code))])
    const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt'])
    if(closed)return
    const root='triplea/3/'+Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('')+'/'
    const inbox=root+id
    for(const url of brokers){
      const client=mqtt.default.connect(url,{clean:true,connectTimeout:5500,reconnectPeriod:3000,queueQoSZero:false,resubscribe:false})
      closers.push(()=>client.end(true))
      let subscribed=false
      const link={kind:'relay',get open(){return subscribed&&client.connected},async send(to,msg){
        if(!this.open)return
        if((msg.type==='car'||msg.type==='cars')&&client.stream?.socket?.bufferedAmount>16384)return
        const iv=crypto.getRandomValues(new Uint8Array(12)),topic=root+to
        try{
          const data=encode.encode(JSON.stringify([id,msg]))
          const payload=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode.encode(topic)},key,data)
          const bytes=new Uint8Array(12+payload.byteLength)
          bytes.set(iv);bytes.set(new Uint8Array(payload),12)
          if(this.open)client.publish(topic,bytes,{retain:false,qos:0})
        }catch{/* don't queue stale frames across disconnects */}
      }}
      client.on('error',()=>{})
      client.on('close',()=>{subscribed=false})
      client.on('connect',()=>client.subscribe(inbox,(err,granted)=>{
        if(closed||err||granted?.[0]?.qos===128)return
        subscribed=true;ready(link)
      }))
      client.on('message',async(topic,bytes,packet)=>{
        if(closed||topic!==inbox||packet.retain||bytes.length<29||bytes.length>8192)return
        let frame
        try{
          const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:encode.encode(inbox)},key,bytes.subarray(12))
          frame=JSON.parse(decode.decode(data))
        }catch{return}
        if(!closed&&Array.isArray(frame))receive(frame[0],frame[1],link)
      })
    }
  }
  direct().catch(()=>{})
  relayTimer=setTimeout(()=>relays().catch(()=>{}),0)
  return ()=>{
    closed=true;clearTimeout(relayTimer)
    // Give the last encrypted 'bye' or 'closed' packet a chance to flush.
    setTimeout(()=>{for(const close of closers)close()},160)
  }
}
