import {paintedTexture,type,sides} from './apx-livery.js'

const orange='#ff7800',ink='#101116',silver='#e5ecf6'
function fill(g,colour,path){
  g.fillStyle=colour
  if(path)g.fill(new Path2D(path))
  else g.fillRect(0,0,g.canvas.width,g.canvas.height)
}
function roundel(g,x,y,r){
  g.save();g.translate(x,y);g.scale(r/50,r/50)
  g.beginPath();g.arc(0,0,50,0,Math.PI*2);g.clip()
  g.fillStyle='#e42c21';g.fillRect(-50,-50,100,100)
  fill(g,'#22a35b','M-51 -40L-19 10L27 13L-1 55H-51Z')
  fill(g,'#ffcb05','M0 -21H54V52H-7L19 11Z')
  for(const [colour,radius] of [['white',23],['#147bea',19]]){
    g.fillStyle=colour;g.beginPath();g.arc(0,0,radius,0,Math.PI*2);g.fill()
  }
  g.restore()
}
function speedmark(g,x,y,w,colour){
  g.save();g.translate(x,y);g.scale(w/100,w/100)
  fill(g,colour,'M-50 9Q-5 -24 41 -18C57 -15 43 7 31 23Q34 5 22 2Q-3 -4 -50 9Z');g.restore()
}
function pixels(g,x,y){
  g.fillStyle=ink
  for(const [i,row] of ['11101010101','10101001010','11101010101'].entries()){
    for(let j=0;j<row.length;j++)if(row[j]==='1')g.fillRect(x+(j-5.5)*27,y+(i-1.5)*27,27,27)
  }
}

// Artwork is laid out in the loft's unrolled coordinates. The central strip
// is the dorsal surface, the outer quarters meet underneath the chassis.
export function papayaMap(part){
  if(part==='nose')return paintedTexture(1024,3072,g=>{
    fill(g,ink)
    const at=z=>3072*(2.1-z)/4.82
    fill(g,silver,'M198 100L826 100L788 1434L691 2050L650 2950L512 3000L374 2950L333 2050L236 1434Z')
    fill(g,orange,'M512 1590Q682 1680 699 1815L667 2755L512 2844L357 2755L325 1815Q342 1680 512 1590Z')
    for(const z of [-.91,-1.28,-1.86,-2.24]){
      g.strokeStyle='#321b0a66';g.lineWidth=2;g.beginPath();g.moveTo(310,at(z));g.quadraticCurveTo(512,at(z)+21,714,at(z));g.stroke()
    }
    type(g,'4',512,at(-1.06),176,153,ink)
    type(g,'McLaren',492,at(-1.32),172,26,ink);speedmark(g,606,at(-1.30),63,ink)
    for(const [label,z,w,h] of [['Hilton',-1.52,142,35],['vmware',-1.72,168,26],['DELL',-1.9,146,32],['FxPro',-2.06,130,28],['CNBC',-2.21,112,30],['PIRELLI',-2.32,127,21]])type(g,label,512,at(z),w,h,ink)
    roundel(g,512,at(-2.48),58);speedmark(g,512,at(-2.61),90,orange)
    sides(g,238,at(-1.22),()=>type(g,'DP WORLD',0,0,304,34))
    sides(g,207,at(-2.21),()=>type(g,'RICHARD MILLE',0,0,238,21))
  })
  if(part==='engine')return paintedTexture(1024,1536,g=>{
    fill(g,ink)
    fill(g,orange,'M122 0H902L856 1100L512 1536L168 1100Z')
    fill(g,silver,'M52 792L512 323L972 792V1536H52Z')
    fill(g,orange,'M393 1536L471 355L553 355L631 1536Z')
    sides(g,181,996,()=>roundel(g,0,0,62))
    sides(g,197,428,()=>type(g,'DELL',0,0,167,48,ink))
    sides(g,130,281,()=>type(g,'4',0,0,111,86,ink))
  })
  if(part==='pod')return paintedTexture(1024,1536,g=>{
    fill(g,ink)
    for(const sign of [-1,1]){
      g.save();g.translate(512,0);g.scale(sign,1)
      fill(g,orange,'M46 0H170L298 520Q367 1140 265 1536H150Q173 787 46 0Z')
      fill(g,silver,'M155 686L351 850V1336L134 1148Z')
      fill(g,silver,'M0 208L68 375Q186 855 95 1536H0Z')
      fill(g,'#28292e','M77 771L95 885Q134 1190 101 1536L89 1493Q122 1197 77 771Z')
      g.restore()
    }
    sides(g,238,1001,()=>{
      type(g,'Chr',-111,0,176,80,ink,'Arial',700);roundel(g,16,8,37)
      type(g,'me',136,10,151,58,ink,'Arial',700)
    })
    sides(g,126,1376,()=>type(g,'OKX',0,0,126,29))
    sides(g,53,1188,()=>roundel(g,0,0,32))
  })
  if(part==='front'||part==='flap')return paintedTexture(2048,192,g=>{
    fill(g,ink)
    for(const s of [-1,1]){
      g.save();g.translate(1024,0);g.scale(s,1)
      fill(g,silver,part==='front'?'M205 0H964L942 104Q698 159 203 132Z':'M211 0H976L944 176H225Z')
      fill(g,orange,'M987 0H1024V192H974Z');g.restore()
    }
  })
  if(part==='rear')return paintedTexture(1024,192,g=>{
    fill(g,ink);type(g,'D A R K T R A C E',512,98,898,102,silver,'Arial',600)
  })
  if(part==='inner')return paintedTexture(768,128,g=>{fill(g,silver);pixels(g,192,64);pixels(g,576,64)})
  if(part==='end')return paintedTexture(512,128,g=>{fill(g,ink);type(g,'ARROW',256,64,383,77)})
  return paintedTexture(2048,512,g=>{
    fill(g,ink);fill(g,silver,'M0 0H2048V390L1024 250L0 390Z')
    fill(g,orange,'M495 0H1553L1167 357H881Z')
    for(const s of [-1,1])roundel(g,1024+624*s,154,78)
    type(g,'McLaren',996,168,342,72,ink);speedmark(g,1214,139,128,ink)
  })
}

export function wheelCover(alloy){
  return paintedTexture(512,512,g=>{
    g.drawImage(alloy.image,0,0)
    for(const [i,colour] of ['#2480ec','#1eb851','#ffca00','#e93824'].entries()){
      const a=i*Math.PI/2
      g.strokeStyle=colour;g.lineWidth=87;g.beginPath();g.arc(256,256,143,a,a+Math.PI/2+.004);g.stroke()
      g.save();g.translate(256,256);g.rotate(a+.37)
      g.fillStyle=ink;g.beginPath();g.ellipse(158,0,10,6,0,0,Math.PI*2);g.fill();g.restore()
    }
    g.strokeStyle=orange;g.lineWidth=7;g.beginPath();g.arc(256,256,48,0,Math.PI*2);g.stroke()
  })
}
