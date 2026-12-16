// World clock and weather. A full day lasts DAY_SECONDS of real driving time.
// Weather holds for a random WEATHER_MIN..WEATHER_MAX seconds, then changes.
export const DAY_SECONDS=1200
export const WEATHER_MIN=180
export const WEATHER_MAX=300
export const WEATHER={
  clear:{label:'맑음',cloud:.15,rain:0,wind:.18},
  cloudy:{label:'흐림',cloud:.62,rain:0,wind:.34},
  rain:{label:'비',cloud:.88,rain:.55,wind:.55},
  storm:{label:'강한 비',cloud:1,rain:1,wind:.92},
}
const ORDER=['clear','cloudy','rain','storm'],WEIGHTS=[.32,.30,.24,.14]
const mix=(a,b,t)=>a+(b-a)*t
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
function smoothstep(a,b,x){const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t)}
const mix3=(a,b,t)=>[mix(a[0],b[0],t),mix(a[1],b[1],t),mix(a[2],b[2],t)]

export function createConditions({random=Math.random,time=8/24,weather='clear'}={}){
  time=((time%1)+1)%1
  let current=weather in WEATHER?weather:'clear'
  let from={...WEATHER[current]},to={...WEATHER[current]},blend=1
  let elapsed=0,duration=WEATHER_MIN+random()*(WEATHER_MAX-WEATHER_MIN)
  let wet=0,env
  function pick(exclude){
    const options=ORDER.filter(k=>k!==exclude),weights=options.map(k=>WEIGHTS[ORDER.indexOf(k)])
    let roll=random()*weights.reduce((a,b)=>a+b,0)
    for(let i=0;i<options.length;i++){roll-=weights[i];if(roll<=0)return options[i]}
    return options.at(-1)
  }
  function measure(){
    const cloud=mix(from.cloud,to.cloud,blend),rain=mix(from.rain,to.rain,blend),wind=mix(from.wind,to.wind,blend)
    const angle=(time-.25)*Math.PI*2,elev=Math.sin(angle)
    const raw=[-Math.cos(angle),elev*1.5,.10+.05*Math.cos(angle)],len=Math.hypot(...raw)
    const day=smoothstep(-.06,.22,elev)
    const dusk=Math.max(0,1-Math.abs(elev)/.34)**1.2
    const night=1-day
    const lightLevel=(.10+.90*day)*(1-.30*cloud)*(1-.15*rain)
    const skyTint=mix3([.52,.66,1.05],[1,1,1],day)
    const warm=mix3(skyTint,[1,.80,.66],clamp(dusk*(1-cloud*.75)*.55,0,1))
    const dark=clamp((.12-elev)/.09,0,1),rainy=clamp((rain-.03)/.12,0,1),lamp=Math.max(dark,rainy)
    const fogDay=mix3([.74,.813,.87],[.46,.51,.57],clamp(cloud*.55+rain*.55,0,1))
    const fogColor=mix3([.025,.035,.065],fogDay,day)
    const warmFog=dusk*(1-cloud*.65)*.55
    fogColor[0]+=warmFog*.24;fogColor[1]+=warmFog*.10;fogColor[2]+=warmFog*.015
    return {
      time,weather:current,label:WEATHER[current].label,
      cloud,rain,wind,wet,
      sunDir:[raw[0]/len,raw[1]/len,raw[2]/len],sunElevation:elev,
      day,night,dusk,lightLevel,skyTint:warm,
      sunIntensity:2.5*day*(1-.78*cloud)*(1-.25*rain),
      sunColor:mix3([1,.945,.867],[1,.58,.30],clamp(dusk*(1-.6*cloud),0,1)),
      hemiIntensity:(.25+.73*day)*(1-.22*cloud),
      hemiSky:mix3([.22,.30,.52],[.878,.925,1],day),
      hemiGround:mix3([.08,.09,.13],[.41,.37,.35],day),
      envIntensity:(.15+.75*day)*(1-.35*cloud),
      fogColor,fogFactor:1+.35*cloud+1.5*rain,
      sunPower:day*(1-.7*cloud)*(1-.2*rain),
      lamp,lightsOn:lamp>.04,
    }
  }
  env=measure()
  function advance(dt=0){
    if(dt>0){
      time=(time+dt/DAY_SECONDS)%1
      elapsed+=dt
      blend=Math.min(1,blend+dt/6)
      if(elapsed>=duration){
        from={cloud:env.cloud,rain:env.rain,wind:env.wind}
        current=pick(current);to={...WEATHER[current]}
        blend=0;elapsed=0;duration=WEATHER_MIN+random()*(WEATHER_MAX-WEATHER_MIN)
      }
      const targetRain=to.rain>0.08?1:0
      const targetWet=targetRain?1:to.cloud>.75?.25:0
      wet+=(targetWet-wet)*(1-Math.exp(-dt/(targetWet>wet?7:24)))
    }
    env=measure()
    return env
  }
  // Jump the clock to a clearly different random time. Time keeps flowing afterwards.
  function randomizeTime(){
    let next=random()
    for(let i=0;i<10;i++){
      const gap=Math.abs(next-time)
      if(Math.min(gap,1-gap)>=.08)break
      next=random()
    }
    const gap=Math.abs(next-time)
    if(Math.min(gap,1-gap)<.08)next=(time+.5)%1
    time=next
    env=measure()
    return env
  }
  // Start a fresh random weather state at once, then hold it for a new 3-5 min turn.
  function randomizeWeather(){
    from={cloud:env.cloud,rain:env.rain,wind:env.wind}
    current=pick(current);to={...WEATHER[current]}
    blend=0;elapsed=0;duration=WEATHER_MIN+random()*(WEATHER_MAX-WEATHER_MIN)
    env=measure()
    return env
  }
  return {advance,randomizeTime,randomizeWeather,get env(){return env}}
}
