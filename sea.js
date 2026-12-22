import * as T from 'three'

// Harbour water. Three drifting wave layers bend one lookup of the sky, so the
// surface costs a single flat quad. All conditions are shared with the circuit.
export function makeSea(shared,noise,tint,height){
  const pick=['fogColor','skyTint','sunDir','lightLevel','sunPower','uTime','uRain','haze','rainFog','skyCube','cubeOn']
  const uniforms=Object.fromEntries(pick.map(key=>[key,shared[key]]))
  uniforms.tint={value:new T.Color(tint)}
  const mesh=new T.Mesh(new T.PlaneGeometry(2800,2800),new T.ShaderMaterial({uniforms,
    vertexShader:'varying vec3 world;void main(){world=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}',
    fragmentShader:`
      uniform vec3 fogColor,skyTint,sunDir,tint;
      uniform float lightLevel,sunPower,uTime,uRain,haze,rainFog,cubeOn;
      uniform samplerCube skyCube;
      varying vec3 world;
      ${noise}
      vec2 slope(vec2 p,float t){
        const float e=.35;
        float h=noise2(p+t);
        return vec2(noise2(p+t+vec2(e,0.))-h,noise2(p+t+vec2(0.,e))-h)/e;
      }
      void main(){
        vec3 eye=world-cameraPosition;float dist=length(eye);vec3 dir=eye/dist;
        vec2 p=world.xz;
        float calm=1./(1.+dist*.011);
        vec2 g=slope(p*.13,uTime*.21)*.55+slope(p.yx*.47+7.,-uTime*.44)*.36*calm+slope(p*1.7+3.,uTime*.83)*.24*calm*calm;
        vec3 n=normalize(vec3(-g.x*.34,1.,-g.y*.34));
        vec3 d=reflect(dir,n);d.y=abs(d.y)+.01;
        float fresnel=.025+.975*pow(1.-max(0.,dot(n,-dir)),5.);
        vec3 sky=mix(fogColor,vec3(.15,.39,.7)*skyTint*lightLevel,smoothstep(0.,.65,d.y));
        if(cubeOn>.5)sky=mix(sky,sRGBTransferOETF(vec4(min(textureLod(skyCube,d,2.2).rgb,vec3(1.)),1.)).rgb,.7);
        vec3 deep=tint*skyTint*lightLevel*(.62+.55*noise2(p*.021+uTime*.01));
        // Light scattered through the steep faces of the small waves.
        deep+=vec3(.05,.2,.19)*lightLevel*clamp(dot(g,sunDir.xz)*.9+.1,0.,.5)*sunPower;
        vec3 col=mix(deep,sky,fresnel*.94);
        float glint=pow(max(0.,dot(d,sunDir)),340.)*1.9+pow(max(0.,dot(d,sunDir)),38.)*.17;
        col+=vec3(1.,.87,.66)*glint*sunPower;
        col+=vec3(.55,.62,.68)*uRain*step(.93,noise2(p*7.+uTime*3.))*calm*.35;
        float fog=1.-exp(-dist*dist*(haze*.35+rainFog*rainFog));
        col=mix(col,fogColor,fog);
        gl_FragColor=vec4(sRGBTransferEOTF(vec4(max(col,vec3(0.)),1.)).rgb,1.);
        #include <colorspace_fragment>
      }`}))
  mesh.rotation.x=-Math.PI/2;mesh.position.set(380,height,0)
  // Seen by the live reflection capture, never by the wet-road mirror.
  mesh.layers.enable(3)
  return mesh
}
