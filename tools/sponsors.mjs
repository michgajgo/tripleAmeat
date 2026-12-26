// Bakes public/sponsors-<circuit>.webp: five 8 m x 1 m boards per circuit.
// PLAYWRIGHT_PATH=... SPONSOR_LIBS=<dir with node_modules> node tools/sponsors.mjs
// SPONSOR_LIBS needs simple-icons@9.21.0 and @fontsource cinzel, jost, montserrat,
// bitter and libre-bodoni. None of them ships with the game.
import fs from 'node:fs'
import path from 'node:path'
import {createRequire} from 'node:module'
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH||'playwright')
const libs=path.resolve(process.env.SPONSOR_LIBS,'node_modules')
const icon=name=>fs.readFileSync(path.join(libs,'simple-icons/icons',name+'.svg'),'utf8').match(/ d="([^"]+)"/)[1]
const face=(family,weight)=>fs.readFileSync(path.join(libs,'@fontsource',family,'files',`${family}-latin-${weight}-normal.woff2`),'base64')
const icons=Object.fromEntries(['dhl','lenovo','qatarairways','etihadairways','amazonaws'].map(n=>[n,icon(n)]))
const fonts=[['cinzel',600],['jost',500],['jost',700],['montserrat',800],['bitter',800],['libre-bodoni',500]].map(([f,w])=>[f,w,face(f,w)])
// Row 4 is the 2025 title partner; Omega is the owner's own choice.
export const boards={
  spa:['dhl','pirelli','omega','msc','moet'],
  monaco:['vuitton','pirelli','omega','msc','tag'],
  yas:['aramco','pirelli','omega','dhl','etihad'],
  suzuka:['aramco','pirelli','omega','dhl','lenovo'],
  silverstone:['aws','pirelli','omega','heineken','qatar']
}

async function paint({icons,fonts,rows}){
  for(const [f,w,data] of fonts){
    const loaded=new FontFace(f,`url(data:font/woff2;base64,${data})`,{weight:String(w)})
    document.fonts.add(await loaded.load())
  }
  const c=document.createElement('canvas');c.width=2048;c.height=256*rows.length
  const g=c.getContext('2d')
  const text=(s,x,y,font,size,ink,spacing=0,width)=>{
    g.font=font.replace('@',size+'px');g.letterSpacing=spacing+'px';g.fillStyle=ink
    g.textAlign='center';g.textBaseline='alphabetic';g.fillText(s,x+spacing/2,y,width)
  }
  const shape=(ink,...pts)=>{g.fillStyle=ink;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
  // Fit the drawn outline, not the 24-unit artboard, to the board.
  function mark(name,x,y,w,h,ink){
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path')
    p.setAttribute('d',icons[name]);svg.append(p);document.body.append(svg)
    const b=p.getBBox(),k=Math.min(w/b.width,h/b.height);svg.remove()
    g.save();g.translate(x-(b.x+b.width/2)*k,y-(b.y+b.height/2)*k);g.scale(k,k)
    g.fillStyle=ink;g.fill(new Path2D(icons[name]));g.restore()
  }
  function star(x,y,r,q,n,ink,turn=0){
    g.fillStyle=ink;g.beginPath()
    for(let i=0;i<n*2;i++){
      const a=turn-Math.PI/2+i*Math.PI/n,d=i%2?q:Array.isArray(r)?r[i/2%r.length]:r
      g.lineTo(x+d*Math.cos(a),y+d*Math.sin(a))
    }
    g.closePath();g.fill()
  }
  const art={
    // Each brand paints one 1024 x 256 tile around x=0.
    pirelli:['#ffd400',()=>{
      const red='#d8131e',left=-340,right=340
      g.fillStyle=red;g.fillRect(left,38,74,182)
      g.beginPath();g.roundRect(left,38,right-left,78,[0,39,39,0]);g.fill()
      g.fillStyle='#ffd400';g.beginPath();g.roundRect(left+74,64,right-left-106,25,[0,12,12,0]);g.fill()
      const stem=(x,w=39)=>{g.fillStyle=red;g.fillRect(x,128,w,92)}
      let x=left+98
      stem(x);x+=62
      // R
      stem(x);g.beginPath();g.roundRect(x,128,104,59,[0,29,29,0]);g.fill()
      shape(red,[x+48,180],[x+88,180],[x+118,220],[x+72,220])
      g.fillStyle='#ffd400';g.beginPath();g.roundRect(x+39,147,30,20,[0,10,10,0]);g.fill();x+=132
      // E
      stem(x);g.fillStyle=red;for(const y of [128,164,199])g.fillRect(x,y,y===164?88:98,21);x+=116
      for(let i=0;i<2;i++){stem(x);g.fillRect(x,196,94,24);x+=108}
      stem(right-39)
    }],
    omega:['#fbfaf7',()=>{
      const red='#c4161c'
      g.strokeStyle=red;g.lineWidth=19;g.beginPath();g.arc(-352,104,55,Math.PI*.68,Math.PI*2.32);g.stroke()
      for(const s of [-1,1])shape(red,[-352+s*21,143],[-352+s*39,136],[-352+s*42,184],[-352+s*83,184],[-352+s*83,160],[-352+s*92,160],[-352+s*92,205],[-352+s*21,205])
      text('OMEGA',104,192,'600 @ cinzel',176,red,10,640)
    }],
    msc:['#0b1740',()=>{
      const x=-275,y=128
      star(x,y,[108,66,82,66],38,16,'#f4f6fb')
      g.fillStyle='#0b1740';g.beginPath();g.arc(x,y,48,0,7);g.fill()
      g.strokeStyle='#f4f6fb';g.lineWidth=5;g.beginPath();g.arc(x,y,41,0,7);g.stroke()
      text('m',x,y+20,'700 @ jost',65,'#f4f6fb')
      text('MSC',60,170,'600 @ cinzel',150,'#f4f6fb',8)
      text('CRUISES',57,219,'500 @ jost',39,'#d5ddf0',22)
    }],
    vuitton:['#10204f',()=>{
      g.save();g.translate(-398,128)
      text('L',-12,43,'500 @ libre-bodoni',112,'#f0d9a4');text('V',18,22,'500 @ libre-bodoni',112,'#f0d9a4');g.restore()
      text('LOUIS VUITTON',62,154,'500 @ jost',78,'#fbf6e9',14,760)
    }],
    tag:['#101214',()=>{
      const x=-300
      shape('#fff',[x-116,34],[x+116,34],[x+116,132],[x,228],[x-116,132])
      shape('#00724d',[x-103,46],[x+103,46],[x+103,103],[x-103,103])
      shape('#d8121c',[x-103,111],[x+103,111],[x+103,127],[x,212],[x-103,127])
      text('TAG',x,98,'700 @ jost',61,'#fff',4);text('HEUER',x,151,'700 @ jost',38,'#fff',1)
      text('TAG',-35,171,'700 @ jost',130,'#fff',0,255);text('Heuer',270,171,'500 @ jost',130,'#fff',0,342)
    }],
    moet:['#14130f',()=>{
      text('MOËT & CHANDON',0,143,'500 @ libre-bodoni',96,'#e9cf92',7,840)
      g.fillStyle='#e9cf92';g.fillRect(-330,181,160,3);g.fillRect(170,181,160,3)
      text('CHAMPAGNE',0,194,'500 @ jost',34,'#e9cf92',11)
      star(0,40,17,7,5,'#e9cf92')
    }],
    heineken:['#00752f',()=>{
      star(-372,122,70,28,5,'#fff');star(-372,122,59,23,5,'#e30613')
      text('Heineken',70,172,'800 @ bitter',158,'#fff',-3,720)
    }],
    aramco:['#ffffff',()=>{
      const petals=['#00a3e0','#0077c8','#00843d','#84bd00'],x=-312
      for(let i=0;i<16;i++){
        g.save();g.translate(x,128);g.rotate(i*Math.PI/8);g.fillStyle=petals[i%4]
        g.beginPath();g.moveTo(0,-24);g.lineTo(17,-60);g.lineTo(0,-96);g.lineTo(-17,-60);g.closePath();g.fill();g.restore()
      }
      text('aramco',112,171,'500 @ jost',178,'#00843d',2)
    }],
    dhl:['#ffcc00',()=>mark('dhl',0,128,840,150,'#d40511')],
    lenovo:['#ffffff',()=>mark('lenovo',0,128,760,206,'#e2231a')],
    qatar:['#5c0d34',()=>{
      mark('qatarairways',330,128,200,190,'#fff')
      text('QATAR',-95,131,'600 @ cinzel',112,'#fff',10);text('AIRWAYS',-95,203,'600 @ cinzel',62,'#e6d9df',17)
    }],
    etihad:['#f7f1e4',()=>mark('etihadairways',0,128,760,196,'#a5780f')],
    aws:['#232f3e',()=>mark('amazonaws',0,128,360,176,'#fff')]
  }
  rows.forEach((name,i)=>{
    const [bg,draw]=art[name]
    g.save();g.translate(0,i*256);g.beginPath();g.rect(0,0,2048,256);g.clip();g.fillStyle=bg;g.fillRect(0,0,2048,256)
    for(const x of [512,1536]){g.save();g.translate(x,0);draw();g.restore()}
    g.restore()
  })
  return c.toDataURL('image/webp',.9)
}

const browser=await chromium.launch(),page=await browser.newPage()
for(const [circuit,rows] of Object.entries(boards)){
  const data=await page.evaluate(paint,{icons,fonts,rows})
  const file=`public/sponsors-${circuit}.webp`
  fs.writeFileSync(file,Buffer.from(data.split(',')[1],'base64'));console.log(file,fs.statSync(file).size)
}
await browser.close()
