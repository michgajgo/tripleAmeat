import * as T from 'three'

// Cross-sections of the coveralls, in metres. Bake the sewn bands and
// creases into one coloured buffer per garment, shared by the whole crew.
export function uniforms(){
  const orange=0xe64509,shadow=0x932508,light=0xff671d,reflector=0xe9eadc,navy=0x252931
  function cut(rows,segments=12){
    const positions=[],tints=[],indices=[],tint=new T.Color()
    rows.forEach(([y,w,d,material,offset=0],i)=>{
      for(let j=0;j<segments;j++){
        const a=j*2*Math.PI/segments,k=i*segments+j,next=i*segments+(j+1)%segments
        const fold=1+.025*Math.sin(5*a+i*.8)
        positions.push(w*Math.sin(a)*fold,y,offset+d*Math.cos(a)*fold)
        tint.set(material).multiplyScalar(.92+.08*Math.cos(a*5+i*.63)).toArray(tints,k*3)
        if(i)indices.push(k-segments,next-segments,k,k,next-segments,next)
      }
    })
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(positions,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    geo.setIndex(indices);geo.computeVertexNormals()
    return geo
  }
  const torso=cut([
    [-.5,.11,.095,shadow],[-.43,.194,.134,orange],[-.35,.205,.142,light],
    [-.29,.19,.13,shadow],[-.28,.187,.131,navy],[-.205,.184,.13,navy],
    [-.2,.193,.139,orange],[-.15,.194,.14,light],[-.14,.196,.14,reflector],
    [-.069,.198,.143,reflector],[-.06,.196,.142,orange],[.025,.195,.148,light],
    [.11,.21,.141,orange],[.14,.212,.147,light],[.15,.215,.148,reflector],
    [.218,.218,.146,reflector],[.23,.22,.142,orange],[.31,.232,.133,light],
    [.385,.217,.119,light],[.45,.117,.097,shadow],[.487,.105,.102,navy],[.5,0,0,navy]
  ],18)
  // Sleeves and trouser legs run from the cuff to the proximal joint.
  const cuff=cut([
    [-.5,0,0,navy],[-.49,.35,.36,navy],[-.415,.38,.39,navy],[-.4,.43,.43,shadow],
    [-.34,.45,.44,orange],[-.285,.42,.42,orange],[-.27,.435,.445,reflector],
    [-.16,.46,.455,reflector],[-.145,.46,.46,light],[.035,.465,.49,orange],
    [.19,.485,.48,light],[.24,.45,.47,shadow],[.31,.5,.51,orange],[.43,.455,.47,orange],[.5,.28,.3,shadow]
  ],10)
  const upper=cut([
    [-.5,.25,.24,shadow],[-.43,.388,.39,orange],[-.35,.405,.42,shadow],[-.28,.452,.464,orange],
    [-.07,.46,.49,orange],[.13,.49,.52,light],[.32,.5,.51,orange],[.4,.44,.465,orange],[.5,.21,.24,shadow]
  ],10)
  const helmet=cut([
    [-.13,.057,.074,navy,.016],[-.096,.087,.095,navy,.014],[-.022,.103,.11,0x151a21,.007],
    [.008,.108,.118,0x303846],[.012,.112,.121,0xf7f5ed],[.025,.112,.128,0xe8eae6],
    [.07,.103,.111,0xfffcf3],[.104,.082,.088,0xf6f7f5],[.12,.047,.055,0xe6e7df],[.123,0,0,0xffffff]
  ],16)
  return {torso,cuff,upper,helmet}
}

export function yellowCloth(){
  const geometry=new T.PlaneGeometry(.74,.53,16,6).translate(.37,-.265,0)
  const time={value:0},material=new T.ShaderMaterial({side:T.DoubleSide,uniforms:{time},
    vertexShader:`uniform float time;varying float light;
      void main(){
        vec3 p=position;float u=uv.x;
        float phase=u*9.-time*12.+uv.y*1.6+instanceMatrix[3].x*2.;
        p.z+=u*(.102*sin(phase)+.028*sin(phase*2.14));
        p.y+=u*(.095*cos(phase*.59)-.054*u);
        p.x-=u*.056*(1.-cos(phase*.57));
        light=.8+.17*cos(phase)+.07*sin(phase*2.)-.17*step(.486,abs(uv.y-.5));
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
      }`,
    fragmentShader:`varying float light;
      void main(){gl_FragColor=vec4(vec3(1.22,.8,.007)*light,1.);
        #include <colorspace_fragment>
      }`})
  return {geometry,material,time}
}
