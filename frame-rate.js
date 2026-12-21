export const MAX_FPS=240
const frameMs=1000/MAX_FPS
const floor=.48

export function createFrameRate(){
  let next,callback,fast=0,fastDisplay=false,start,count=0,misses=0,changed=-Infinity
  let scale=1,target=120
  function resetSample(){start=undefined;count=0;misses=0}
  return {
    get scale(){return scale},
    get target(){return target},
    reset(fresh=false){
      next=callback=undefined;fast=0;resetSample()
      if(fresh){scale=1;target=120;fastDisplay=false;changed=-Infinity}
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
    sample(now,moving,automatic){
      if(!moving||now-start>5000){resetSample();if(!moving)return}
      if(start===undefined){start=now;return}
      count++
      const span=now-start
      if(span<400||count<3&&span<1200)return
      const fps=Math.max(1,Math.min(MAX_FPS,Math.round(count*1000/span)))
      start=now;count=0
      if(!automatic)return fps
      // A busy grid can mask an otherwise 120 Hz panel. Once identified,
      // keep targeting it; falling back to 60 would mask recurrent misses.
      target=fastDisplay?120:60
      if(fps<target*.96){
        if(++misses>=2||fps<target*.7){
          if(scale>floor){
            const factor=Math.max(.68,Math.min(.92,Math.sqrt(fps/target)))
            scale=Math.max(floor,scale*factor);changed=now
          }
          misses=0
        }
      }else{
        misses=0
        if(scale<1&&fps>=target*.99&&now-changed>8000){
          scale=Math.min(1,scale+.06);changed=now
        }
      }
      return fps
    }
  }
}
