import * as THREE from 'three';
import { AIR } from './air.js';
import { SIGIL } from './sigil.js';

// ECLIPSE VERDICT — an original celestial finisher.
// All timings are seconds, all dimensions are world metres.
export const ECLIPSE_DURATION=5.4;
const RADIUS=42, IMPACT=1.75, WAVE_TIME=1.05, HEIGHT=36;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(x,d)=>Math.exp(-Math.pow(x/d,2));

export function createEclipse(scene,world,air,fx){
  const root=new THREE.Group();root.visible=false;scene.add(root);
  const U={uAge:{value:0},uCharge:{value:0},uBeam:{value:0},uWave:{value:0},uAfter:{value:0},uFade:{value:0}};
  const centre=new THREE.Vector3(), sky=new THREE.Vector3(), eye=new THREE.Vector3(), focus=new THREE.Vector3();
  const cameraQ=new THREE.Quaternion(),cameraM=new THREE.Matrix4();
  const renderGeo=[],renderMat=[];
  const trackGeo=g=>{renderGeo.push(g);return g;};
  const mat=(frag,options={})=>{
    const m=new THREE.ShaderMaterial({
      uniforms:{...U,...options.uniforms},transparent:true,depthWrite:false,side:THREE.DoubleSide,
      forceSinglePass:true,toneMapped:false,blending:options.blending??THREE.AdditiveBlending,
      vertexShader:`
        varying vec2 vUv;varying vec3 vP;varying vec3 vWorld;varying vec3 vN;
        void main(){vUv=uv;vP=position;vec4 w=modelMatrix*vec4(position,1.);
          vWorld=w.xyz;vN=normalize(mat3(modelMatrix)*normal);
          gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:AIR+`
        varying vec2 vUv;varying vec3 vP;varying vec3 vWorld;varying vec3 vN;
        uniform float uAge,uCharge,uBeam,uWave,uAfter,uFade;`+frag
    });
    renderMat.push(m);return m;
  };
  const add=(geo,material,order)=>{
    const m=new THREE.Mesh(geo,material);m.frustumCulled=false;m.renderOrder=order;root.add(m);return m;
  };
  // Dark celestial nucleus, bordered by a thin, hot gold-violet plasma rim.
  const sphereGeo=trackGeo(new THREE.SphereGeometry(1,48,32));
  const core=add(sphereGeo,mat(`
    void main(){
      float edge=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld))),2.3);
      float n=aNoise3(vP*7.+vec3(0.,uAge*.8,0.));
      vec3 c=mix(vec3(.005,.002,.015),vec3(.04,.012,.10),n);
      c+=vec3(1.8,.72,3.5)*edge*(.7+.3*n)+vec3(3.8,2.7,1.1)*pow(edge,5.);
      gl_FragColor=vec4(c,uCharge*uFade);
    }`,{blending:THREE.NormalBlending}),11);
  const shell=add(sphereGeo,mat(`
    void main(){
      float e=1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld)));
      float n=aNoise3(vP*8.+vec3(uAge*.7,0.,uAge*.3));
      float a=pow(max(0.,e),3.)*smoothstep(.18,.75,n)*uCharge*uFade;
      gl_FragColor=vec4(mix(vec3(.8,.14,2.7),vec3(2.6,1.3,.36),n),a*.75);
    }`),12);

  // Three tilted, rotating orbital coronas. Their light is painted with the same
  // atmospheric noise used by the project's singularity, not plain neon toruses.
  const orbitGeo=trackGeo(new THREE.RingGeometry(.60,1,128,5));
  const orbitMat=mat(`
    void main(){
      vec2 p=vP.xy;float r=length(p),a=atan(p.y,p.x),t=uAge;
      float n=aNoise3(vec3(cos(a+t*.42)*4.,sin(a+t*.42)*4.,r*14.));
      float lanes=exp(-pow((r-.68)*65.,2.))+exp(-pow((r-.91)*105.,2.))*.7;
      float filament=pow(.5+.5*sin(a*17.-r*28.+n*8.-t*4.),8.);
      float broken=smoothstep(.08,.30,fract(a/6.28318*7.+t*.18));
      float corona=exp(-pow((r-(.76+.035*sin(a*5.+t)))*12.,2.))*n;
      float k=(lanes*.8+corona*.63+filament*corona*.8)*broken;
      vec3 col=mix(vec3(.55,.12,1.9),vec3(3.2,1.65,.35),smoothstep(.4,.85,n));
      col+=vec3(3.8,3.1,2.1)*lanes*.65;
      gl_FragColor=vec4(col,k*uCharge*uFade);
    }`);
  const orbits=Array.from({length:3},()=>add(orbitGeo,orbitMat,13));

  // Full-height energy column: a thin white-hot spine, braided plasma and a
  // broader translucent ion sheath, all with moving energy flowing toward earth.
  const cylinder=trackGeo(new THREE.CylinderGeometry(1,1,1,64,12,true));
  const beam=add(cylinder,mat(`
    void main(){
      float a=atan(vP.z,vP.x),y=vUv.y,t=uAge;
      float n=aNoise3(vec3(cos(a)*3.,sin(a)*3.,y*10.+t*6.));
      float braid=pow(.5+.5*sin(a*7.+y*46.+t*17.+n*7.),11.);
      float stripe=pow(.5+.5*cos(a*13.-y*32.-t*14.),13.);
      float rim=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld))),2.);
      float head=smoothstep(0.,.06,y)*(1.-smoothstep(.94,1.,y));
      float k=(.17+.53*braid+.25*stripe+.18*rim)*head*uBeam;
      vec3 c=mix(vec3(.74,.15,2.4),vec3(3.4,1.8,.36),n)+vec3(2.3,1.7,1.1)*braid;
      gl_FragColor=vec4(c,k);
    }`),16);
  const spine=add(cylinder,mat(`
    void main(){
      float f=.8+.2*sin(vUv.y*70.+uAge*32.);
      gl_FragColor=vec4(vec3(4.,3.45,2.45)*f,uBeam*.95);
    }`),15);
  const sheath=add(cylinder,mat(`
    void main(){
      float a=atan(vP.z,vP.x),y=vUv.y;
      float n=aNoise3(vec3(cos(a)*4.,sin(a)*4.,y*8.+uAge*4.));
      float edge=pow(1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld))),2.);
      float bands=pow(.5+.5*sin(a*4.+y*24.+uAge*12.+n*5.),6.);
      gl_FragColor=vec4(vec3(.58,.13,2.1)+vec3(1.4,.68,.2)*n,(edge*.15+bands*.18)*uBeam);
    }`),14);

  // The ground seal and lethal shock front follow real terrain height.
  const groundGeo=trackGeo(new THREE.PlaneGeometry(RADIUS*2.24,RADIUS*2.24,60,60).rotateX(-Math.PI/2));
  const ground=add(groundGeo,mat(`
    uniform sampler2D tRunes;
    `+SIGIL+`
    void main(){
      vec2 p=(vUv*2.-1.)*1.12;float r=length(p);
      float px=max(.0007,length(fwidth(p)));
      float sig=sigil(p*1.04,8.,uAge*.48,uCharge,px);
      float pre=exp(-pow((r-.93)*90.,2.))*uCharge;
      float d=abs(r-uWave);
      float front=exp(-d*d*1400.)*uAfter;
      float hot=exp(-d*d*13000.)*uAfter;
      float heat=exp(-r*r*30.)*uBeam;
      float scar=(1.-smoothstep(uWave-.14,uWave+.04,r))*uAfter*.12;
      float n=aNoise3(vec3(p*17.,uAge*.4));
      vec3 c=vec3(.65,.16,1.95)*(sig*.9+pre*.75)+vec3(1.6,.57,.12)*(front+heat+scar*n);
      c+=vec3(4.,2.9,1.7)*(hot+heat*.33);
      float alpha=clamp((sig*.5+pre*.55+front*.95+heat*.8+scar)*uFade,0.,1.);
      gl_FragColor=vec4(c,alpha);
    }`,{uniforms:{tRunes:air?.uniforms.tRunes??{value:null}}}),8);

  // A rising ring wall makes the shock legible through distant hordes.
  const shock=add(cylinder,mat(`
    void main(){
      float a=atan(vP.z,vP.x),y=vUv.y;
      float n=aNoise3(vec3(cos(a)*20.,sin(a)*20.,y*5.+uAge*7.));
      float lower=exp(-y*4.5),rim=exp(-pow((y-.10)*16.,2.));
      vec3 c=mix(vec3(.65,.16,1.9),vec3(3.4,1.9,.45),n)+vec3(2.3,1.8,1.)*rim;
      gl_FragColor=vec4(c,lower*(.25+.5*n+rim*.35)*uAfter);
    }`),12);

  const light=new THREE.PointLight(0xffbc64,0,80,1.6);scene.add(light);
  const lamp={x:0,y:0,z:0,r:62,c:[1.45,.58,.36],power:0};
  let active=false,age=0,heading=null,impacted=false,hitCount=0,total=0,particleClock=0;
  const victims=new Map(),struck=new Set();
  function begin(p,enemies){
    if(active||!enemies.some(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<=RADIUS))return false;
    const h=world.ground(p.x,p.z),y=Number.isFinite(h)?h:p.y;
    centre.set(p.x,y,p.z);sky.set(p.x,y+HEIGHT,p.z);root.position.copy(centre);
    const pos=groundGeo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const g=world.ground(p.x+pos.getX(i),p.z+pos.getZ(i));pos.setY(i,(Number.isFinite(g)?g:y)-y+.13);
    }pos.needsUpdate=true;
    victims.clear();struck.clear();age=0;heading=null;impacted=false;hitCount=0;particleClock=0;
    total=enemies.filter(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<=RADIUS).length;
    active=true;root.visible=true;light.position.set(p.x,y+8,p.z);
    lamp.x=p.x;lamp.y=y+6;lamp.z=p.z;lamp.power=0;
    Object.values(U).forEach(u=>u.value=0);
    core.visible=shell.visible=beam.visible=spine.visible=sheath.visible=shock.visible=false;
    orbits.forEach(m=>m.visible=false);
    return true;
  }
  function particles(dt,charge){
    if(!fx)return;
    particleClock+=dt*(impacted?26:58)*charge;
    const n=Math.floor(particleClock);particleClock-=n;
    for(let i=0;i<n;i++){
      const a=Math.random()*Math.PI*2,r=8+16*Math.random(),y=HEIGHT-5+Math.random()*10;
      fx.spawn({kind:1,x:centre.x+Math.cos(a)*r,y:centre.y+y,z:centre.z+Math.sin(a)*r,
        vx:-Math.cos(a)*r*1.7,vy:(HEIGHT-y)*1.6,vz:-Math.sin(a)*r*1.7,life:.45+Math.random()*.6,
        size:[.16,.05],colour:[1.15,.65,1.7],drag:.5});
    }
  }
  function detonate(){
    if(!fx)return;
    for(let i=0;i<220;i++){
      const a=i*2.399963,s=12+Math.random()*48,y=2+Math.random()*11;
      fx.spawn({kind:i%6===0?0:1,x:centre.x,y:centre.y+1.5,z:centre.z,
        vx:Math.cos(a)*s,vy:y,vz:Math.sin(a)*s,life:.65+Math.random()*1.1,
        size:i%6===0?[1.4,.7]:[.21,.07],colour:i%3===0?[.62,.25,1.6]:[1.5,.85,.31],
        alpha:.85,grav:-8,drag:.7});
    }
    for(let i=0;i<56;i++){
      const a=i*2.399963,r=2+Math.random()*7;
      fx.spawn({kind:5,x:centre.x+Math.cos(a)*r,y:centre.y+HEIGHT*.7,z:centre.z+Math.sin(a)*r,
        vx:Math.cos(a)*2,vy:-47,vz:Math.sin(a)*2,life:.45+Math.random()*.25,
        size:[.045,.045],rot:25,colour:[1.5,1.1,.6],alpha:.8});
    }
  }
  function update(dt,enemies){
    if(!active)return;
    age+=Math.max(0,dt);
    const charge=smooth(age/1.25), release=age-IMPACT, wave=smooth(release/WAVE_TIME);
    const firing=release>=0?smooth(release/.075)*(1-smooth((release-.38)/.8)):0;
    const after=release>=0?smooth(release/.08)*(1-smooth((release-.78)/1.2)):0;
    const fade=1-smooth((age-4.2)/1.2);
    U.uAge.value=age;U.uCharge.value=charge*(1-smooth((release-.12)/.7));U.uBeam.value=firing;
    U.uWave.value=wave;U.uAfter.value=after;U.uFade.value=fade;
    core.visible=shell.visible=U.uCharge.value>.005;
    core.position.set(0,HEIGHT,0);shell.position.copy(core.position);
    const orbSize=(.1+5.1*charge)*(1-.22*smooth(release/.3));
    core.scale.setScalar(orbSize);shell.scale.setScalar(orbSize*1.22);
    orbits.forEach((m,i)=>{
      m.visible=core.visible;m.position.copy(core.position);
      m.rotation.set(Math.PI*.5+(i-1)*.47,age*(i%2?-.75:.5)+i*.95,i*.74);
      m.scale.setScalar((8.5+i*2.8)*Math.max(.02,charge));
    });
    beam.visible=spine.visible=sheath.visible=firing>.005;
    const radius=2.2+4.3*firing;
    for(const [m,r] of [[beam,radius],[spine,radius*.20],[sheath,radius*1.85]]){
      m.position.set(0,HEIGHT/2,0);m.scale.set(r,HEIGHT,r);
    }
    shock.visible=after>.015;
    const front=RADIUS*wave;
    shock.position.set(0,2,0);shock.scale.set(Math.max(.05,front),3.4+2.9*(1-wave),Math.max(.05,front));
    lamp.power=fade*(.36*charge+1.15*firing+.35*after);
    light.intensity=110*lamp.power;
    if(!impacted&&release>=0){impacted=true;detonate();}
    if(!impacted)particles(dt,charge);
    if(impacted&&release<=WAVE_TIME+.1){
      let sparkBudget=48;
      for(const e of enemies){
        if(e.hp<=0||struck.has(e))continue;
        const dx=e.x-centre.x,dz=e.z-centre.z,d=Math.hypot(dx,dz);
        if(d>front||d>RADIUS)continue;
        struck.add(e);hitCount++;total=Math.max(total,hitCount);const angle=d>.01?Math.atan2(dz,dx):e.phase;
        victims.set(e,{x:e.x,y:e.y,z:e.z,a:angle,at:age});
        if(fx&&sparkBudget>0){sparkBudget--;fx.spawn({kind:1,x:e.x,y:e.y+1,z:e.z,
          vx:Math.cos(angle)*10,vy:10,vz:Math.sin(angle)*10,life:.6,size:[.22,.08],colour:[1.4,.65,.45],grav:-7});}
      }
    }
    for(const [e,v] of victims){
      if(e.hp<=0){victims.delete(e);continue;}
      const q=clamp((age-v.at)/.35);
      e.airborne=true;e.stun=.5;e.attackWindup=0;e.moving=0;e.vx=e.vy=e.vz=0;
      e.x=v.x+Math.cos(v.a)*4*q;e.z=v.z+Math.sin(v.a)*4*q;e.y=v.y+3.2*Math.sin(q*Math.PI*.72);
      e.yaw=v.a+q*4;
      if(q>=1){e.hp=0;victims.delete(e);}
    }
    if(age>=ECLIPSE_DURATION)reset();
  }
  function frame(camera){
    if(!active)return 0;
    const k=smooth(age/.85)*(1-smooth((age-3.35)/1.4));if(k<.001)return 0;
    if(heading===null){camera.getWorldDirection(eye);heading=Math.atan2(-eye.x,-eye.z)+.25;}
    const a=heading+age*.075,r=(68-11*smooth((age-1.1)/1.05))*Math.max(1,1.12/camera.aspect);
    eye.set(centre.x+Math.sin(a)*r,centre.y+42,centre.z+Math.cos(a)*r);
    focus.copy(centre).setY(centre.y+14-7*smooth((age-IMPACT)/.65));
    cameraQ.setFromRotationMatrix(cameraM.lookAt(eye,focus,camera.up));
    camera.position.lerp(eye,k);camera.quaternion.slerp(cameraQ,k);return k;
  }
  function reset(){
    for(const [e,v] of victims)if(e.hp>0){e.x=v.x;e.y=v.y;e.z=v.z;e.airborne=false;}
    active=false;root.visible=false;light.intensity=0;lamp.power=0;victims.clear();struck.clear();
  }
  return {begin,update,reset,frame,centre,lamp,holds:e=>victims.has(e),
    get active(){return active;},get count(){return total;},get strikes(){return hitCount;},
    get dark(){return active ? .68*smooth(age/.8)*(1-smooth((age-3.2)/1.7)):0;},
    get white(){return active ? .28*pulse(age-IMPACT,.10):0;},
    get shockP(){return active&&age>=IMPACT ? .75*(1-smooth((age-IMPACT)/1.1)):0;},
    get shockR(){return RADIUS*smooth((age-IMPACT)/WAVE_TIME);},
    dispose(){reset();root.removeFromParent();light.removeFromParent();renderGeo.forEach(g=>g.dispose());renderMat.forEach(m=>m.dispose());}
  };
}
