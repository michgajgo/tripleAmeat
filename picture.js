import * as T from 'three'
import {makeBloom} from './bloom.js'
import {temporalResolve} from './temporal.js'

// The 3D picture is drawn once into a multisampled target and resolved once.
// Glow, visor water and the enlargement all read that one texture, so the
// canvas is written in a single pass and never copied back mid-frame. Only the
// 3D picture shrinks under load. The canvas keeps the resolution of the screen.
export function makePicture(renderer,samples){
  const camera=new T.Camera(),scene=new T.Scene(),triangle=new T.BufferGeometry()
  triangle.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,3,-1,0,-1,3,0],3))
  const mesh=new T.Mesh(triangle);mesh.frustumCulled=false;scene.add(mesh)
  const image={value:null},near={value:null},wide={value:null},gain={value:0},rush={value:0},smoothEdges={value:0},grid={value:new T.Vector4()}
  const material=body=>new T.ShaderMaterial({depthTest:false,depthWrite:false,toneMapped:false,
    uniforms:{image,near,wide,gain,rush,smoothEdges,grid},
    vertexShader:'varying vec2 tc;void main(){tc=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader:`uniform sampler2D image,near,wide;uniform float gain,rush,smoothEdges;uniform vec4 grid;varying vec2 tc;
      ${body}
      void main(){
        vec3 col=frame();
        // Only blend across a high-contrast edge. Keep the wheel readout,
        // hands and road centre sharp when the scenery moves past the driver.
        if(smoothEdges>.5){
          vec2 px=grid.zw*.83;
          vec3 x0=texture2D(image,tc-vec2(px.x,0.)).rgb,x1=texture2D(image,tc+vec2(px.x,0.)).rgb;
          vec3 y0=texture2D(image,tc-vec2(0.,px.y)).rgb,y1=texture2D(image,tc+vec2(0.,px.y)).rgb;
          vec3 d=abs(x1-x0)+abs(y1-y0);
          float edge=smoothstep(.09,.47,dot(d,vec3(.21,.72,.07)));
          col=mix(col,(x0+x1+y0+y1)*.25,.63*edge);
        }
        float streak=rush*smoothstep(.24,.5,abs(tc.x-.5))*(1.-smoothstep(.11,.25,abs(tc.y-.56)));
        if(streak>.001){
          vec2 v=(tc-vec2(.5,.55))*.022*streak;
          col=mix(col,(texture2D(image,tc-v).rgb+texture2D(image,tc+v).rgb+
            texture2D(image,tc-.46*v).rgb+texture2D(image,tc+.46*v).rgb)*.25,.81*sqrt(streak));
        }
        if(gain>0.)col+=(texture2D(near,tc).rgb*.2+texture2D(wide,tc).rgb*.34)*gain;
        gl_FragColor=vec4(col,1.);
      }`})
  const same=material('vec3 frame(){return texelFetch(image,ivec2(gl_FragCoord.xy),0).rgb;}')
  // Catmull-Rom from five bilinear taps. Holding the result close to the four
  // nearest texels keeps edges crisp without a bright or dark outline.
  const larger=material(`
      vec3 frame(){
        vec2 at=tc*grid.xy,c=floor(at-.5)+.5,f=at-c;
        vec2 w0=f*(-.5+f*(1.-.5*f)),w1=1.+f*f*(-2.5+1.5*f),w2=f*(.5+f*(2.-1.5*f)),w3=f*f*(-.5+.5*f);
        vec2 w=w1+w2,m=(c+w2/w)*grid.zw,l=(c-1.)*grid.zw,r=(c+2.)*grid.zw;
        float a=w.x*w0.y,b=w0.x*w.y,d=w.x*w.y,e=w3.x*w.y,g=w.x*w3.y;
        vec3 sum=texture2D(image,vec2(m.x,l.y)).rgb*a+texture2D(image,vec2(l.x,m.y)).rgb*b+texture2D(image,m).rgb*d+
          texture2D(image,vec2(r.x,m.y)).rgb*e+texture2D(image,vec2(m.x,r.y)).rgb*g;
        sum/=a+b+d+e+g;
        ivec2 i=ivec2(c),end=ivec2(grid.xy)-1;
        vec3 p=texelFetch(image,clamp(i,ivec2(0),end),0).rgb,q=texelFetch(image,clamp(i+ivec2(1,0),ivec2(0),end),0).rgb;
        vec3 s=texelFetch(image,clamp(i+ivec2(0,1),ivec2(0),end),0).rgb,t=texelFetch(image,clamp(i+1,ivec2(0),end),0).rgb;
        vec3 lo=min(min(p,q),min(s,t)),hi=max(max(p,q),max(s,t)),slack=(hi-lo)*.08;
        return clamp(sum,lo-slack,hi+slack);
      }`)
  const bloom=makeBloom()
  let target,share=1,temporal
  function fit(){
    const canvas=renderer.domElement
    const w=Math.max(1,Math.round(canvas.width*share)),h=Math.max(1,Math.round(canvas.height*share))
    if(target?.width===w&&target.height===h)return target
    if(target)target.setSize(w,h)
    else{
      target=new T.WebGLRenderTarget(w,h,{samples:temporal?0:samples,depthBuffer:true,resolveDepthBuffer:!!temporal,colorSpace:T.SRGBColorSpace})
      if(temporal)target.depthTexture=new T.DepthTexture(w,h)
      // Same output transform and tone mapping as the canvas itself. The
      // explicit format stops a second sRGB conversion when it is sampled.
      target.isXRRenderTarget=true;target.texture.internalFormat='RGBA8'
      target.texture.name='Picture'
    }
    grid.value.set(w,h,1/w,1/h)
    return target
  }
  return {
    samples,bloom,
    get width(){return target?.width??renderer.domElement.width},
    get height(){return target?.height??renderer.domElement.height},
    // glow: strength of the light bleeding, glass: the visor. scale: share of
    // the canvas resolution, along each side, that the 3D picture gets.
    render(world,eye,{scale=1,glow=0,glass,resolve,smooth=false,rush:velocity=0}={}){
      if(!!resolve!==!!temporal){
        temporal?.dispose();temporal=resolve?temporalResolve():null
        target?.dispose();target=null
      }
      share=scale
      const visor=glass?.wet?glass:null
      smoothEdges.value=Number(smooth&&!temporal&&!samples)
      rush.value=velocity
      if(!temporal&&!samples&&scale===1&&!glow&&!visor&&!smooth&&!velocity)return renderer.render(world,eye)
      if(temporal)image.value=temporal.draw(renderer,world,eye,fit(),mesh,scene,camera,resolve)
      else{
        renderer.setRenderTarget(fit())
        try{renderer.render(world,eye)}finally{renderer.setRenderTarget(null)}
        image.value=target.texture
      }
      gain.value=glow
      if(glow)bloom.render(renderer,image.value,near,wide)
      renderer.setRenderTarget(null)
      mesh.material=temporal||target.width===renderer.domElement.width&&target.height===renderer.domElement.height?same:larger
      renderer.render(scene,camera)
      visor?.render(renderer,image.value,near.value,wide.value,glow)
    },
    // Compile and upload against the real framebuffer format, shading only a
    // tiny corner of it.
    async warm(work){
      const t=fit()
      t.scissor.set(0,0,2,2);t.scissorTest=true
      renderer.setRenderTarget(t)
      try{await work()}finally{
        t.scissorTest=false;t.scissor.set(0,0,t.width,t.height);renderer.setRenderTarget(null)
      }
    },
    dispose(){temporal?.dispose();target?.dispose();target=null;bloom.dispose();triangle.dispose();same.dispose();larger.dispose()}
  }
}
