// Lit materials for the circuit shader: galvanised rails, belted tyre walls,
// masonry, roof tiles and window walls with real depth. Colours stay in the
// display units used by scenery.js. Every function gets the face normal and
// the along-wall tangent, so nothing here needs an extra vertex attribute.
export const surfaceUniforms=`
uniform samplerCube skyCube;
uniform float cubeOn;`

export const surfaces=`
// Sky and surroundings in one direction. The live cube is captured around
// the car. Without it, fall back to the analytic sky gradient.
vec3 mirrorSky(vec3 d,float lod){
  vec3 sky=mix(fogColor,vec3(.16,.36,.64)*skyTint*lightLevel,smoothstep(0.,.7,d.y));
  sky=mix(fogColor*.45,sky,smoothstep(-.12,.05,d.y));
  if(cubeOn>.5)sky=mix(sky,sRGBTransferOETF(vec4(min(textureLod(skyCube,d,lod).rgb,vec3(1.)),1.)).rgb,.82);
  return sky;
}
// Sun and sky on a solid face. Overcast light has almost no direction.
float relight(vec3 n){
  float direct=max(0.,dot(n,sunDir));
  return mix(.96+.06*n.y,.76+.1*n.y+.5*direct,smoothstep(.04,.6,sunPower));
}
vec3 railing(vec3 tint,vec2 p,vec3 n,vec3 dir,float dist){
  vec3 base=tint*skyTint*lightLevel;
  float near=1.-smoothstep(38.,120.,dist);
  if(p.y>1.3){
    // Tall profiled sheet at the back of the stands.
    float rib=smoothstep(.28,.5,abs(fract(p.x*2.6)-.5));
    return base*relight(n)*(.8+.2*mix(.6,rib,near));
  }
  float row=p.y*3.12,h=fract(row);
  vec3 m=normalize(n+vec3(0.,sin(h*12.566)*.8*near,0.));
  float dirt=noise2(vec2(p.x*.62,p.y*7.)),wear=noise2(vec2(p.x*2.7,p.y*21.));
  vec3 c=base*(.66+.15*dirt+.07*wear)*relight(m);
  c+=mirrorSky(reflect(dir,m),3.2)*(.17+.42*pow(1.-min(1.,abs(dot(m,dir))),3.));
  float px=max(.004,fwidth(p.x)),gap=1.-smoothstep(.015,.075,min(h,1.-h));
  c*=1.-.62*gap*near;
  // Overlapping lengths every four metres, bolted twice on every rail.
  float lap=abs(fract(p.x*.25)-.5)*4.;
  c*=1.-.34*(1.-smoothstep(.008,.02+px,abs(lap-.12)))*near;
  vec2 bolt=vec2(lap-.24,(abs(h-.5)-.25)*.32);
  float head=1.-smoothstep(.014,.022+px,length(bolt));
  c=mix(c,base*.4,head*near);
  return c*(1.-.4*exp(-max(0.,p.y)*7.));
}
// Stacked tyres with a painted conveyor belt bolted across the front.
vec3 tyreWall(vec3 tint,vec2 p,vec3 n,vec3 t,float dist){
  float u=p.x/.62,blur=smoothstep(.22,.7,fwidth(u));
  float cx=(fract(u)*2.-1.)*(1.-blur),ry=(fract(p.y/.2)*2.-1.)*(1.-smoothstep(28.,80.,dist));
  float belt=smoothstep(.33,.345,p.y)*(1.-smoothstep(.89,.905,p.y));
  vec3 m=normalize(n*sqrt(max(.1,1.-cx*cx))+t*cx*(.95-.42*belt)+vec3(0.,-ry*.62*(1.-belt),0.));
  float scuff=noise2(vec2(p.x*3.1,p.y*13.)),id=hash21(vec2(floor(u),floor(p.y/.2)));
  vec3 rubber=vec3(.125,.128,.138)*(.72+.42*id+.3*scuff);
  rubber*=1.-.5*smoothstep(.62,1.,abs(ry));
  vec3 paint=tint*(.74+.2*scuff)*(1.-.24*smoothstep(.62,.9,noise2(vec2(p.x*.9,p.y*4.))));
  float edge=min(abs(p.y-.4),abs(p.y-.835));
  float bolt=(1.-smoothstep(.016,.03,length(vec2(cx*.31,edge))))*(1.-blur);
  vec3 c=mix(rubber,paint,belt)*(1.-.55*bolt*belt);
  c*=1.-.6*smoothstep(.7,1.,abs(cx))*(1.-.5*belt);
  return c*relight(m)*(1.-.5*exp(-max(0.,p.y)*6.))*skyTint*lightLevel;
}
// Coursed stone for retaining walls and foundations, in world metres.
vec3 masonry(vec3 tint,vec3 n,vec3 t,float dist){
  vec2 q=vec2(dot(world,t)/1.35,world.y/.58);
  q.x+=.5*mod(floor(q.y),2.)+.21*hash21(vec2(floor(q.y),3.7));
  vec2 id=floor(q),f=fract(q);
  float aa=max(fwidth(q.x),fwidth(q.y)),near=1.-smoothstep(.12,.6,aa);
  float stone=hash21(id+.37);
  vec2 e=min(f,1.-f)*vec2(1.35,.58);
  float joint=1.-smoothstep(.012,.032+aa*.4,min(e.x,e.y));
  vec3 m=normalize(n+near*(t*(smoothstep(.1,0.,f.x)-smoothstep(.9,1.,f.x))+vec3(0.,smoothstep(.82,1.,f.y)-smoothstep(.18,0.,f.y),0.))*-.2);
  float grain=.22*detailMaps.y+texture2D(concrete,vec2(dot(world,t),world.y)*.31).r;
  vec3 c=tint*(.8+.24*grain+near*.13*(stone-.5));
  c=mix(c,c*vec3(1.07,1.,.9),stone);
  c*=1.-.3*joint*near;
  c*=.92+.12*noise2(vec2(dot(world,t)*.35,world.y*.12));
  return c*relight(m)*skyTint*lightLevel;
}
vec3 roofing(vec3 tint,vec2 p,vec3 n,float dist){
  float row=p.y*2.7,near=1.-smoothstep(.2,.7,fwidth(row));
  float column=p.x*3.3+.5*mod(floor(row),2.);
  float lap=fract(row),pan=abs(fract(column)*2.-1.);
  float tone=hash21(vec2(floor(column),floor(row)));
  vec3 c=tint*(.8+near*(.3*(tone-.5)+.2*(1.-pan*pan)-.34*(1.-smoothstep(0.,.2,lap)))+.14*noise2(p*.4));
  return c*relight(n)*skyTint*lightLevel;
}
// Ray through a pane into a furnished box behind it. The view shifts as the
// car passes, for a few arithmetic operations and no additional geometry.
vec3 room(vec2 f,vec3 size,vec3 v,float seed,float lamp){
  vec3 inv=1./max(abs(v),vec3(.004));
  vec3 k=vec3((v.x>0.?1.-f.x:f.x)*size.x,(v.y>0.?1.-f.y:f.y)*size.y,size.z)*inv;
  float hit=min(k.x,min(k.y,k.z));
  vec3 q=vec3(f*size.xy,0.)+v*hit;
  float depth=clamp(q.z/size.z,0.,1.);
  vec3 paint=mix(vec3(.74,.66,.55),vec3(.56,.62,.66),step(.5,fract(seed*7.3)));
  vec3 c=paint;
  if(hit==k.z){
    float unit=hash21(vec2(floor(q.x*1.35),floor(seed*91.)));
    float tall=size.y*(.2+.42*unit);
    if(q.y<tall)c=mix(vec3(.3,.21,.15),vec3(.2,.22,.27),step(.5,unit))*(.8+.3*unit);
  }else if(hit==k.y)c=v.y>0.?vec3(.82,.81,.78):vec3(.37,.29,.22);
  else c*=.78;
  float day=lightLevel*(.4*exp(-depth*1.9)+.055);
  return c*(vec3(day)+vec3(1.,.78,.5)*lamp*(1.05-.42*depth));
}
vec3 glassPane(vec3 inside,vec3 n,vec3 t,vec3 dir,vec2 id,float sharp){
  // Panes are never perfectly coplanar. Their reflections break at each frame.
  vec2 tilt=vec2(hash21(id+.3),hash21(id+8.1))-.5;
  vec3 m=normalize(n+t*tilt.x*.05+vec3(0.,tilt.y*.035,0.)),d=reflect(dir,m);
  float fresnel=.17+.83*pow(1.-min(1.,abs(dot(m,dir))),4.);
  vec3 c=mix(inside,mirrorSky(d,sharp)*vec3(.88,.95,1.),fresnel);
  return c+vec3(1.,.86,.64)*pow(max(0.,dot(d,sunDir)),420.)*sunPower*1.5;
}
vec3 inward(vec3 dir,vec3 n,vec3 t){return vec3(dot(dir,t),dir.y,max(.03,-dot(dir,n)));}
// Office and hospitality curtain wall. UV: metres along, storeys up.
vec3 curtainWall(vec3 tint,vec2 p,vec3 n,vec3 t,vec3 dir,float dist){
  vec2 q=p*vec2(.5,1.),id=floor(q),f=fract(q);
  float seed=hash21(id+.376),ax=clamp(fwidth(q.x),.003,.4),ay=clamp(fwidth(q.y),.003,.4);
  vec3 light=skyTint*lightLevel;
  float lamp=uLamp*step(.42,seed)*(.5+.5*fract(seed*13.));
  vec3 inside=vec3(.1,.115,.13)*light+vec3(.42,.31,.18)*lamp;
  if(dist<130.)inside=mix(room(f,vec3(2.,3.4,4.6),inward(dir,n,t),seed,lamp),inside,smoothstep(70.,130.,dist));
  vec3 c=glassPane(inside*mix(vec3(1.),tint*1.6,.5),n,t,dir,id,1.2);
  // Recessed venetian blinds in a subset of the bays. The same seed
  // closes a blind across neighbouring panes. Fade slats at subpixel scale.
  float zone=hash21(vec2(floor(id.x*.5),id.y)+.414);
  float lowered=step(.68,zone)*smoothstep(.18+.55*fract(zone*17.),.78,f.y);
  float slats=.5+.5*cos(f.y*113.1)*(1.-smoothstep(.012,.054,ay));
  c=mix(c,(vec3(.26,.28,.29)+.19*slats)*light+.16*lamp,lowered*.61);
  // Slab edge with a shadow gap below, then slim protruding fins.
  float slab=smoothstep(.885-ay,.885+ay,f.y);
  vec3 metal=(vec3(.4,.43,.47)+mirrorSky(reflect(dir,n),4.)*.16)*relight(n);
  c*=1.-.45*smoothstep(.79,.885,f.y);
  c=mix(c,metal*light*(.72+.4*tint),slab);
  float x=min(f.x,1.-f.x),fin=1.-smoothstep(.02,.02+ax,x);
  c*=1.-.24*(1.-smoothstep(.02,.07+ax,x))*(1.-slab);
  c=mix(c,metal*light*.92,fin*(1.-smoothstep(.3,.8,ax)*.7));
  float transom=1.-smoothstep(.007,.007+ay,abs(f.y-.27));
  return mix(c,metal*light*.7,transom*.85);
}
// Plastered street front. Cell: three metres square. Openings are recessed:
// the sun draws the shadow of the reveal onto the glass.
vec3 streetFront(vec3 tint,vec2 p,vec3 n,vec3 t,vec3 dir,float dist){
  vec2 id=floor(p),f=fract(p),aa=clamp(fwidth(p),vec2(.003),vec2(.5));
  float style=fract(tint.r/max(.01,tint.b)*7.31),seed=hash21(id+.658);
  bool shutters=style<.55;
  vec2 half_=shutters?vec2(.185,.34):vec2(.345,.27),c0=vec2(.5,shutters?.46:.5);
  vec2 q=f-c0,a=abs(q);
  vec3 light=skyTint*lightLevel;
  float plaster=.22*detailMaps.y+texture2D(concrete,p*.62).r,shine=relight(n);
  // Rain streaks start below the sills and fade before the next floor.
  float streak=noise2(vec2(p.x*9.,p.y*.7))*smoothstep(.5,.1,f.y)*smoothstep(half_.x+.08,half_.x-.05,a.x);
  vec3 wall=tint*(.72+.32*plaster)*(.93+.11*noise2(p*.31))*(1.-.17*streak);
  float course=smoothstep(.055+aa.y,.055,f.y);
  wall=mix(wall,tint*1.1+.03,course);
  wall*=1.-.3*smoothstep(.93,1.,f.y);
  wall*=light*shine;
  float sill=smoothstep(aa.y,0.,abs(q.y+half_.y+.022)-.022)*smoothstep(aa.x,0.,a.x-half_.x-.035);
  wall=mix(wall,(tint*.5+.47)*light*shine,sill);
  wall*=1.-.3*smoothstep(.085,.0,-(q.y+half_.y+.044))*step(q.y,-half_.y-.044)*smoothstep(aa.x,0.,a.x-half_.x-.035);
  if(shutters){
    float leaf=smoothstep(aa.x,0.,abs(a.x-half_.x-.075)-.07)*smoothstep(aa.y,0.,a.y-half_.y);
    vec3 paint=mix(vec3(.2,.34,.3),vec3(.36,.44,.52),step(.27,style))*(.82+.24*sin(f.y*118.)*(1.-smoothstep(.01,.05,aa.y)));
    wall=mix(wall,paint*light*shine,leaf*.94);
  }
  float open=smoothstep(aa.x,0.,a.x-half_.x)*smoothstep(aa.y,0.,a.y-half_.y);
  if(open<.004)return wall;
  vec3 v=inward(dir,n,t);
  // Slide the pane .2 m behind the wall face.
  vec2 back=q+v.xy/v.z*(.2/3.),b=abs(back);
  vec2 sun=-vec2(dot(sunDir,t),sunDir.y)/max(.12,dot(sunDir,n))*(.2/3.);
  vec2 reach=abs(back-sun);
  float lit=step(.02,dot(sunDir,n))*step(reach.x,half_.x)*step(reach.y,half_.y)*sunPower;
  if(b.x>half_.x||b.y>half_.y)return mix(wall,tint*light*(.44+.3*step(half_.y,-back.y)),open);
  float frame=max(smoothstep(half_.x-.026,half_.x-.02,b.x),smoothstep(half_.y-.026,half_.y-.02,b.y));
  frame=max(frame,1.-smoothstep(.011,.011+aa.x,b.x));
  frame=max(frame,(1.-smoothstep(.009,.009+aa.y,abs(back.y-half_.y*.42)))*.9);
  float lamp=uLamp*step(.5,seed)*(.45+.55*fract(seed*17.));
  vec3 inside=vec3(.115,.11,.105)*light+vec3(.46,.33,.18)*lamp;
  if(dist<120.)inside=mix(room(clamp(f+(back-q),0.,1.),vec3(3.,3.,4.2),v,seed,lamp),inside,smoothstep(60.,120.,dist));
  float cloth=smoothstep(half_.x*(.95-.75*fract(seed*5.7)),half_.x,b.x)*step(.34,seed);
  inside=mix(inside,vec3(.74,.71,.65)*(.85+.15*sin(back.x*260.))*(light*(.3+.35*lit)+vec3(.55,.4,.23)*lamp),cloth*.8);
  vec3 pane=glassPane(inside,n,t,dir,id,1.6)*(.78+.22*lit);
  vec3 joinery=mix(vec3(.82,.81,.78),vec3(.2,.22,.25),step(.62,fract(style*3.7)));
  pane=mix(pane,joinery*light*(.55+.45*lit)*shine,frame*(1.-smoothstep(.05,.22,aa.x)));
  return mix(wall,pane,open);
}`
