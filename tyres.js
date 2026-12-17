export const tyres=[
  {name:'소프트',code:'S',color:'#ff3549',grip:1.03,drag:1,wear:.018},
  {name:'미디엄',code:'M',color:'#ffd428',grip:1,drag:.995,wear:.009},
  {name:'하드',code:'H',color:'#f2f5fd',grip:.975,drag:.99,wear:.004},
  {name:'인터미디어트',code:'I',color:'#21de79',grip:.875,drag:1.07,wear:.029},
  {name:'웨트',code:'W',color:'#288eff',grip:.78,drag:1.125,wear:.042},
]

// Target window, thermal time constant, tread life in dry laps and scrub pitch.
const profiles=[[85,105,12,6,1.16,1.024,.93],[90,110,18,10,1,1,.87],[95,115,26,17,.94,.988,.82],[55,78,10,4,.83,1.012,.91],[40,62,8,3,.72,1.026,.98]]
tyres.forEach((t,i)=>{
  const [low,high,tau,life,tone,traction,slipThreshold]=profiles[i]
  Object.assign(t,{low,high,tau,life,tone,traction,slipThreshold,grooved:i>=3})
})
