export const gridGap=8
export const localGridSize=20
export const raceLaps=[1,3,5,10,20,25]
// Only the host advances checkpoints. Unwrap centreline samples across the
// start seam, including reverse travel, and interpolate crossing timestamps.
export class Standings {
  constructor(length,line,green,laps,solid=false){
    this.length=length
    this.line=line
    this.green=green
    this.solid=solid
    this.laps=raceLaps.includes(laps)?laps:1
    this.entries=new Map()
  }
  initial(slot){return -10.8-(this.solid?slot*gridGap:0)}
  sample(id,s,now,slot=0,recovery=0){
    const L=this.length
    if(now<this.green||!Number.isFinite(s)||s<0||s>=L)return
    let row=this.entries.get(id)
    if(!row){
      row={id,d:this.initial(slot),time:this.green,next:0,marks:new Map(),splits:[],best:0,finish:0}
      this.entries.set(id,row)
    }
    if(row.finish||now<=row.time)return
    if(recovery>(row.recovery||0)&&s>=this.line-108&&s<=this.line-17){
      // Tow forfeits only the unfinished lap, never awards a checkpoint.
      const complete=Math.max(0,Math.floor((row.next-1)/3))
      row.d=complete*L+s-this.line;row.next=3*complete;row.time=now
      row.splits=[];row.recovery=recovery;row.restarting=true
      for(const mark of row.marks.keys())if(mark*25>row.d)row.marks.delete(mark)
      return
    }
    let delta=s-this.line-row.d
    delta-=L*Math.round(delta/L)
    if(Math.abs(delta)>Math.min(L/6,4+.125*(now-row.time)))return
    const d=row.d+delta,target=row.next*L/3
    if(delta>0&&row.d<target&&d>=target){
      const stamp=row.time+(now-row.time)*(target-row.d)/delta
      if(row.next===0||row.restarting){row.start=stamp;row.restarting=false}
      else{
        row.splits[(row.next-1)%3]=Math.round(stamp-row.previous)
        if(row.next%3===0){
          row.best=Math.min(row.best||Infinity,Math.round(stamp-row.start))
          row.start=stamp
          if(row.next===3*this.laps)row.finish=Math.round(stamp-this.green)
        }
      }
      row.previous=stamp
      row.next++
    }
    // Measure gaps at common 25 m timing points, even at different speeds.
    for(let m=Math.floor(row.d/25)+1;m*25<=d;m++){
      if(!row.marks.has(m))row.marks.set(m,row.time+(now-row.time)*(m*25-row.d)/delta)
    }
    row.d=d;row.time=now
  }
  table(players){
    const rows=players.map(({id,slot=0})=>this.entries.get(id)??{id,d:this.initial(slot),next:0,splits:[]})
    rows.sort((a,b)=>(a.finish||Infinity)-(b.finish||Infinity)||b.d-a.d)
    return rows.map(({id,d,next,finish,best,splits,marks},i)=>{
      const mark=Math.floor(d/25),ahead=rows[i-1]
      const elapsed=car=>{
        if(!car)return null
        if(finish&&car.finish)return finish-car.finish
        const gap=marks?.get(mark)-car.marks?.get(mark)
        return gap>=0?Math.round(gap):null
      }
      return {id,lap:Math.min(this.laps,1+Math.floor(Math.max(0,next-1)/3)),
        interval:i?elapsed(rows[0]):null,ahead:elapsed(ahead),
        gap:finish?finish-rows[0].finish:Math.round(rows[0].d-d),finish,best,splits}
    })
  }
}
