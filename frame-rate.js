export const MAX_FPS=240
const frameMs=1000/MAX_FPS
const floor=.48
// High quality first gives up work a driver barely sees: how often the
// surroundings are captured, then far crowd and flakes, then daytime glow.
// Only then does the 3D picture shrink, and never below this share.
export const HIGH_FLOOR=.7,STEPS=3

export function createFrameRate(){
  let next,callback,fast=0,fastDisplay=false,start,count=0,misses=0,changed=-Infinity
  let scale=1,target=120,raised=-Infinity,patience=8000,pressure=0
  let level=0,load=0,before=0,ceiling=0,proven=1
  function resetSample(){start=undefined;count=0;misses=0;load=0}
  return {
    get scale(){return scale},
    get target(){return target},
    get pressure(){return pressure},
    get level(){return level},
    get capped(){return ceiling>0},
    reset(fresh=false){
      next=callback=undefined;fast=pressure=0;resetSample()
      if(fresh){scale=1;target=120;fastDisplay=false;changed=raised=-Infinity;patience=8000;level=before=ceiling=0}
    },
    restore(value,steps=0){
      if(Number.isFinite(value))scale=Math.max(floor,Math.min(1,value))
      level=Math.max(0,Math.min(STEPS,Math.round(steps)||0))
    },
    allow(now){
      const gap=now-callback
      callback=now
      // Learn from native callbacks, including the cheap parked start grid.
      if(gap>0&&gap<=9.5){if(++fast>=6)fastDisplay=true}
      else fast=gap>50?0:Math.max(0,fast-1)
      if(next!==undefined&&now<next-.08)return false
      // Keep the fractional deadline on fast panels (e.g. 360 Hz), but
      // never try to catch up missed frames after a slow frame or a tab switch.
      next=(next===undefined||now-next>=frameMs?now:next)+frameMs
      return true
    },
    // mode: false keeps the picture fixed, 'high' takes the ordered steps and
    // 'auto' only resizes. work: milliseconds of physics and AI this frame,
    // which a smaller picture cannot bring back.
    sample(now,moving,mode,work=0){
      if(!moving||now-start>5000){resetSample();if(!moving)return}
      if(start===undefined){start=now;return}
      count++;load+=work
      const span=now-start
      if(span<400||count<3&&span<1200)return
      const fps=Math.max(1,Math.min(MAX_FPS,Math.round(count*1000/span))),cpu=load/count
      start=now;count=load=0
      if(!mode){pressure=0;return fps}
      const high=mode==='high',lowest=high?HIGH_FLOOR:floor
      // A busy grid can mask an otherwise 120 Hz panel. Once identified,
      // keep targeting it; falling back to 60 would mask recurrent misses.
      // High quality favours a steady 60 over chasing 120.
      target=fastDisplay&&!high?120:60
      // Low Power Mode caps callbacks at 30. Fewer pixels can't raise that, so
      // leave the picture alone until the rate itself moves.
      if(ceiling&&(fps<ceiling*.8||fps>ceiling*1.25))ceiling=0
      if(fps<target*.96){
        pressure=Math.min(3,pressure+1)
        if(ceiling)return fps
        if(++misses>=2||fps<target*.7){
          if(now-changed>=840){
            const spare=high&&level<STEPS,shrink=scale>lowest&&cpu<1000/target*.75
            if(spare||shrink){
              // A raise that immediately costs frames was one step too many.
              // Wait longer each time instead of resizing back and forth.
              const undo=now-raised<12000
              if(undo)patience=Math.min(120000,patience*2)
              raised=-Infinity;before||=fps
              if(spare)level++
              else if(undo&&proven<scale)scale=Math.max(lowest,proven)
              else scale=Math.max(lowest,scale*Math.max(.88,Math.min(.955,Math.sqrt(fps/target))))
              changed=now
            }else if(before&&now-changed>9000){
              // Everything was given up and nothing came back. Displays cap at
              // 30 or more; a slower machine keeps its lighter picture.
              if(fps>=24&&fps<before*1.08){ceiling=fps;level=0;scale=1;changed=now}
              before=0
            }
          }
          misses=0
        }
      }else{
        misses=0;before=0
        if(now-changed>4000&&fps>=target*.99)pressure=Math.max(0,pressure-1)
        if((scale<1||level)&&fps>=target*.99&&now-changed>patience){
          proven=scale
          if(scale<1)scale=Math.min(1,scale+.06)
          else level--
          changed=raised=now
        }
      }
      return fps
    }
  }
}
