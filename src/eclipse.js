import * as THREE from 'three';
import { AIR } from './air.js';
import { SIGIL } from './sigil.js';

// ECLIPSE VERDICT — an original celestial finisher.
// All timings are seconds, all dimensions are world metres.
export const ECLIPSE_DURATION=12;
export const ECLIPSE_COOLDOWN=22;
const RADIUS=54, IMPACT=5.25, HEIGHT=42;
const WAVES=[{at:IMPACT,r:29,duration:1.26},{at:6.9,r:42,duration:1.35},{at:8.7,r:54,duration:1.48}];
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(x,d)=>Math.exp(-Math.pow(x/d,2));

export function createEclipse(scene,world,air,fx){
  const root=new THREE.Group();root.visible=false;scene.add(root);
  const U={uAge:{value:0},uCharge:{value:0},uBeam:{value:0},uWave:{value:0},uAfter:{value:0},uFade:{value:0},uResidue:{value:0},uAlign:{value:0},uFlare:{value:0}};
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
        uniform float uAge,uCharge,uBeam,uWave,uAfter,uFade,uResidue,uAlign,uFlare;`+frag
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
      float edge=pow(max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld)))),2.3);
      float n=aNoise3(vP*7.+vec3(0.,uAge*.8,0.));
      vec3 c=mix(vec3(.005,.002,.015),vec3(.04,.012,.10),n);
      c+=vec3(1.8,.72,3.5)*edge*(.7+.3*n)+vec3(3.8,2.7,1.1)*pow(edge,5.);
      gl_FragColor=vec4(c,uCharge*uFade);
    }`,{blending:THREE.NormalBlending}),11);
  const shell=add(sphereGeo,mat(`
    void main(){
      float e=max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld))));
      float n=aNoise3(vP*8.+vec3(uAge*.7,0.,uAge*.3));
      float a=pow(max(0.,e),3.)*smoothstep(.18,.75,n)*uCharge*uFade;
      gl_FragColor=vec4(mix(vec3(.8,.14,2.7),vec3(2.6,1.3,.36),n),a*.75);
    }`),12);

  // Camera-facing coronal atmosphere. An annular dark centre keeps the silhouette
  // clear while long irregular magnetic streamers give it the appearance of a star.
  const coronaGeo=trackGeo(new THREE.PlaneGeometry(2,2));
  const corona=add(coronaGeo,mat(`
    void main(){
      vec2 p=vUv*2.-1.;float r=length(p),a=atan(p.y,p.x);
      float n=aNoise3(vec3(cos(a)*3.,sin(a)*3.,uAge*.19));
      float warp=aNoise3(vec3(cos(a)*9.,sin(a)*9.,r*8.-uAge*.4));
      float inner=.35+.015*sin(a*9.+uAge);
      float rim=exp(-pow((r-inner)*30.,2.));
      float lines=pow(.5+.5*cos(a*29.+warp*7.+r*7.),12.);
      float reach=.46+.31*n;
      float plume=smoothstep(inner,inner+.04,r)*(1.-smoothstep(reach-.12,reach+.12,r));
      float outer=exp(-pow((r-inner)*4.6,2.))*smoothstep(inner-.04,inner+.03,r);
      float k=(rim*.65+outer*.16+plume*lines*.55)*uCharge;
      vec3 c=mix(vec3(.42,.075,1.65),vec3(2.5,1.18,.29),smoothstep(.26,.72,n));
      c+=vec3(3.7,2.85,1.5)*rim*(.35+.65*uAlign);
      gl_FragColor=vec4(c,k*uFade);
    }`),10);
  // Floating ritual discs on both ends of the beam, drawn with the engine's rune atlas.
  const sigilGeo=trackGeo(new THREE.PlaneGeometry(2,2));
  const astralMat=mat(`
    uniform sampler2D tRunes;
    `+SIGIL+`
    void main(){
      vec2 p=vUv*2.-1.;float px=max(length(fwidth(p)),.001),r=length(p);
      float k=sigil(p,8.,uAge*.18,uCharge,px);
      k+=sgLine(abs(r-.97),.008,px)*uAlign;
      vec3 c=vec3(.85,.18,2.6)*k+vec3(2.9,1.7,.55)*max(0.,k-.8);
      gl_FragColor=vec4(c,clamp(k,0.,1.)*uCharge*uFade*.85);
    }`,{uniforms:{tRunes:air?.uniforms.tRunes??{value:null}}});
  const astralDiscs=[add(sigilGeo,astralMat,12),add(sigilGeo,astralMat,12)];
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
      float rim=pow(max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld)))),2.);
      float head=smoothstep(0.,.06,y)*(1.-smoothstep(.94,1.,y));
      float flow=pow(.5+.5*sin(y*100.+t*24.+n*4.),12.);
      float k=(.12+.53*braid+.25*stripe+.18*rim+.24*flow)*head*uBeam;
      vec3 c=mix(vec3(.74,.15,2.4),vec3(3.4,1.8,.36),n)+vec3(2.3,1.7,1.1)*(braid+flow*.5+uFlare*.25);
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
      float edge=pow(max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld)))),2.);
      float bands=pow(.5+.5*sin(a*4.+y*24.+uAge*12.+n*5.),6.);
      gl_FragColor=vec4(vec3(.58,.13,2.1)+vec3(1.4,.68,.2)*n,(edge*.15+bands*.18)*uBeam);
    }`),14);

  // Impact funnel and expanding plasma dome add actual volume to the beam's base.
  const funnelGeo=trackGeo(new THREE.CylinderGeometry(.22,1,1,72,8,true));
  const funnel=add(funnelGeo,mat(`
    void main(){
      float a=atan(vP.z,vP.x),y=vUv.y;
      float n=aNoise3(vec3(cos(a)*9.,sin(a)*9.,y*5.+uAge*5.));
      float wave=pow(.5+.5*sin(a*11.+y*30.+uAge*13.+n*5.),9.);
      float k=(1.-smoothstep(.05,.92,y))*(.13+.45*wave+.22*n);
      gl_FragColor=vec4(vec3(1.4,.38,2.0)+vec3(2.0,1.35,.4)*wave,k*uBeam);
    }`),13);
  const domeGeo=trackGeo(new THREE.SphereGeometry(1,64,24,0,Math.PI*2,0,Math.PI*.5));
  const dome=add(domeGeo,mat(`
    void main(){
      float f=pow(max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vWorld)))),3.);
      float n=aNoise3(vP*9.+vec3(0.,uAge*2.,0.));
      float fall=1.-smoothstep(.13,.8,vP.y);
      float k=(f*.38+n*.12)*fall*uAfter;
      gl_FragColor=vec4(mix(vec3(.50,.10,1.8),vec3(2.4,1.25,.3),n),k);
    }`),13);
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
      float a=atan(p.y,p.x),crack=pow(1.-abs(sin(a*15.+n*4.+r*7.)),19.)*smoothstep(.08,.23,r)*(1.-smoothstep(.88,1.,r))*uResidue;
      float scarGlow=(1.-smoothstep(.08,.86,r))*uResidue*(.35+.65*n);
      vec3 c=vec3(.65,.16,1.95)*(sig*.9+pre*.75)+vec3(1.6,.57,.12)*(front+heat+scar*n);
      c+=vec3(4.,2.9,1.7)*(hot+heat*.33)+vec3(1.6,.23,.70)*crack+vec3(.35,.045,.7)*scarGlow;
      float alpha=clamp((sig*.5+pre*.55+front*.95+heat*.8+scar+crack*.58+scarGlow*.22)*uFade,0.,1.);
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
  let active=false,age=0,heading=null,impacted=false,hitCount=0,total=0,particleClock=0,beamClock=0,shockPower=0,shockRadius=0;
  const announced=new Set(),cues=[];
  const victims=new Map(),struck=new Set();
  function begin(p,enemies){
    if(active||!enemies.some(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<=RADIUS))return false;
    const h=world.ground(p.x,p.z),y=Number.isFinite(h)?h:p.y;
    centre.set(p.x,y,p.z);sky.set(p.x,y+HEIGHT,p.z);root.position.copy(centre);
    const pos=groundGeo.attributes.position;
    for(let i=0;i<pos.count;i++){
      const g=world.ground(p.x+pos.getX(i),p.z+pos.getZ(i));pos.setY(i,(Number.isFinite(g)?g:y)-y+.13);
    }pos.needsUpdate=true;
    victims.clear();struck.clear();age=0;heading=null;impacted=false;hitCount=0;particleClock=0;beamClock=0;shockPower=0;shockRadius=0;announced.clear();cues.length=0;cues.push('awakening');
    total=enemies.filter(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<=RADIUS).length;
    active=true;root.visible=true;light.position.set(p.x,y+8,p.z);
    lamp.x=p.x;lamp.y=y+6;lamp.z=p.z;lamp.power=0;
    Object.values(U).forEach(u=>u.value=0);
    core.visible=shell.visible=beam.visible=spine.visible=sheath.visible=shock.visible=corona.visible=funnel.visible=dome.visible=false;
    astralDiscs.forEach(m=>m.visible=false);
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
  function detonate(scale=1){
    if(!fx)return;
    for(let i=0;i<Math.floor(220*scale);i++){
      const a=i*2.399963,s=12+Math.random()*48,y=2+Math.random()*11;
      fx.spawn({kind:i%6===0?0:1,x:centre.x,y:centre.y+1.5,z:centre.z,
        vx:Math.cos(a)*s,vy:y,vz:Math.sin(a)*s,life:.65+Math.random()*1.1,
        size:i%6===0?[1.4,.7]:[.21,.07],colour:i%3===0?[.62,.25,1.6]:[1.5,.85,.31],
        alpha:.85,grav:-8,drag:.7});
    }
    for(let i=0;i<Math.floor(56*scale);i++){
      const a=i*2.399963,r=2+Math.random()*7;
      fx.spawn({kind:5,x:centre.x+Math.cos(a)*r,y:centre.y+HEIGHT*.7,z:centre.z+Math.sin(a)*r,
        vx:Math.cos(a)*2,vy:-47,vz:Math.sin(a)*2,life:.45+Math.random()*.25,
        size:[.045,.045],rot:25,colour:[1.5,1.1,.6],alpha:.8});
    }
  }
  function update(dt,enemies){
    if(!active)return;
    age+=Math.max(0,dt);
    const charge=smooth(age/3.25), align=smooth((age-2.0)/2.45);
    const release=age-IMPACT;
    const firing=release>=0?smooth(release/.12)*(1-smooth((release-2.25)/1.5))*(.83+.17*Math.sin(release*10)**2):0;
    const fade=1-smooth((age-10.4)/1.6);
    const residue=smooth(release/.8)*(1-smooth((age-9.5)/2.5));
    const skyOn=charge*(1-smooth((age-8.6)/2));
    let currentWave=null,front=0,after=0;
    for(let j=0;j<WAVES.length;j++){
      const w=WAVES[j],t=age-w.at;
      if(t<0)continue;
      if(!announced.has(j)){announced.add(j);cues.push(j===0?'impact':j===1?'surge':'final');detonate(j===0?1:j===1 ? .58 : .72);}
      const x=clamp(t/w.duration),r=w.r*(1-Math.pow(1-x,1.55));
      if(t<=w.duration+.12){currentWave=w;front=r;after=(1-smooth((t-w.duration*.77)/.43))*smooth(t/.08);}
    }
    if(age>=2.2&&!announced.has('align')){announced.add('align');cues.push('alignment');}
    if(age>=4.72&&!announced.has('silence')){announced.add('silence');cues.push('silence');}
    if(release>=0)impacted=true;
    shockPower=.72*after;shockRadius=front;
    U.uAge.value=age;U.uCharge.value=skyOn;U.uAlign.value=align;U.uFlare.value=pulse(release,.18)+.65*pulse(age-8.7,.20);
    U.uBeam.value=firing;U.uWave.value=front/RADIUS;U.uAfter.value=after;U.uFade.value=fade;U.uResidue.value=residue;
    core.visible=shell.visible=corona.visible=skyOn>.005;
    core.position.set(0,HEIGHT,0);shell.position.copy(core.position);corona.position.copy(core.position);
    const orbSize=(.15+5.8*charge)*(1-.45*smooth((age-4.2)/.95))*(1-.42*smooth((age-8.65)/1.05));
    core.scale.setScalar(orbSize);shell.scale.setScalar(orbSize*1.25);corona.scale.setScalar(orbSize*2.85);
    orbits.forEach((m,i)=>{
      m.visible=core.visible;m.position.copy(core.position);
      m.rotation.set(Math.PI*.5+(i-1)*(.92-.64*align),age*(i%2?-.44:.38)+i*.95,i*.74*(1-align));
      m.scale.setScalar((11+i*3.1)*Math.max(.02,charge)*(1-.28*align)*(1-.32*smooth(release/.6)));
    });
    astralDiscs.forEach((m,i)=>{
      m.visible=core.visible;m.rotation.set(-Math.PI/2,0,(i?1:-1)*age*.13);
      m.position.set(0,HEIGHT+(i?8:-7),0);m.scale.setScalar((12+i*5)*Math.max(.02,charge)*(1-.24*align));
    });
    beam.visible=spine.visible=sheath.visible=funnel.visible=firing>.005;
    const radius=2.2+4.9*firing;
    for(const [m,r] of [[beam,radius],[spine,radius*.20],[sheath,radius*1.85]]){
      m.position.set(0,HEIGHT/2,0);m.scale.set(r,HEIGHT,r);
    }
    funnel.position.set(0,6,0);funnel.scale.set(13*firing,12,13*firing);
    shock.visible=dome.visible=after>.015;
    shock.position.set(0,2,0);shock.scale.set(Math.max(.05,front),4+3*(1-front/RADIUS),Math.max(.05,front));
    dome.position.set(0,.35,0);dome.scale.set(Math.max(.05,front),Math.max(.1,front*.22),Math.max(.05,front));
    lamp.power=fade*(.36*charge+1.15*firing+.35*after+.18*residue);
    light.intensity=110*lamp.power;
    if(!impacted)particles(dt,charge*(.65+align*.7));
    if(fx && firing>.01){
      beamClock+=dt*90*firing;const n=Math.floor(beamClock);beamClock-=n;
      for(let i=0;i<n;i++){
        const a=Math.random()*Math.PI*2,r=1.8+Math.random()*radius,y=HEIGHT*(.45+Math.random()*.5);
        fx.spawn({kind:1,x:centre.x+Math.cos(a)*r,y:centre.y+y,z:centre.z+Math.sin(a)*r,
          vx:Math.cos(a)*2,vy:-25-Math.random()*25,vz:Math.sin(a)*2,life:.45+Math.random()*.4,
          size:[.22,.06],colour:[1.45,.85,.42],drag:.3});
      }
    }
    if(currentWave){
      let sparkBudget=48;
      for(const e of enemies){
        if(e.hp<=0||struck.has(e))continue;
        const dx=e.x-centre.x,dz=e.z-centre.z,d=Math.hypot(dx,dz);
        if(d>front||d>currentWave.r)continue;
        struck.add(e);hitCount++;total=Math.max(total,hitCount);const angle=d>.01?Math.atan2(dz,dx):e.phase;
        victims.set(e,{x:e.x,y:e.y,z:e.z,a:angle,at:age});
        if(fx&&sparkBudget>0){sparkBudget--;fx.spawn({kind:1,x:e.x,y:e.y+1,z:e.z,
          vx:Math.cos(angle)*13,vy:12,vz:Math.sin(angle)*13,life:.7,size:[.26,.09],colour:[1.4,.65,.45],grav:-7});}
      }
    }
    for(const [e,v] of victims){
      if(e.hp<=0){victims.delete(e);continue;}
      const q=clamp((age-v.at)/.58);
      e.airborne=true;e.stun=.5;e.attackWindup=0;e.moving=0;e.vx=e.vy=e.vz=0;
      e.x=v.x+Math.cos(v.a)*6*q;e.z=v.z+Math.sin(v.a)*6*q;e.y=v.y+6.2*Math.sin(q*Math.PI*.74);
      e.yaw=v.a+q*4;
      if(q>=1){e.hp=0;victims.delete(e);}
    }
    if(age>=ECLIPSE_DURATION)reset();
  }
  function frame(camera){
    if(!active)return 0;
    const k=smooth(age/.95)*(1-smooth((age-9.9)/1.6));if(k<.001)return 0;
    if(heading===null){camera.getWorldDirection(eye);heading=Math.atan2(-eye.x,-eye.z)+.22;}
    // One continuous camera move with three distinct compositions: hero / sky / devastation.
    const ascend=smooth((age-.85)/2.15), wide=smooth((age-3.65)/1.55), sweep=smooth((age-6.75)/2.15);
    const a=heading+age*.055+sweep*.28;
    const r=(15+ascend*43+wide*18-sweep*14)*Math.max(1,1.12/camera.aspect);
    const y=6+ascend*44+wide*5-sweep*27;
    eye.set(centre.x+Math.sin(a)*r,centre.y+y,centre.z+Math.cos(a)*r);
    focus.copy(centre).setY(centre.y+3+ascend*27-wide*12-sweep*9);
    cameraQ.setFromRotationMatrix(cameraM.lookAt(eye,focus,camera.up));
    camera.position.lerp(eye,k);camera.quaternion.slerp(cameraQ,k);
    return k;
  }
  // The corona is a billboard and must be aligned even when reduced motion is on.
  function orient(camera){if(active&&corona.visible)corona.quaternion.copy(camera.quaternion);}
  function drainCues(){return cues.splice(0,cues.length);}

  function reset(){
    for(const [e,v] of victims)if(e.hp>0){e.x=v.x;e.y=v.y;e.z=v.z;e.airborne=false;}
    active=false;root.visible=false;light.intensity=0;lamp.power=0;victims.clear();struck.clear();cues.length=0;shockPower=0;shockRadius=0;
  }
  return {begin,update,reset,frame,orient,drainCues,centre,lamp,holds:e=>victims.has(e),
    get active(){return active;},get count(){return total;},get strikes(){return hitCount;},
    get locked(){return active&&age<10.2;},
    get phase(){return !active?'':age<2.2?'AWAKENING':age<4.72?'ALIGNMENT':age<IMPACT?'SILENCE':age<7.8?'CELESTIAL JUDGMENT':age<10.4?'FINAL SHOCK':'AFTERMATH';},
    get remaining(){return active?Math.max(0,ECLIPSE_DURATION-age):0;},
    get dark(){return active ? .68*smooth(age/1.2)*(1-smooth((age-9.5)/2.3)):0;},
    get white(){return active ? .23*pulse(age-IMPACT,.12)+.14*pulse(age-8.7,.13):0;},
    get shake(){return active ? .15*pulse(age-IMPACT,.34)+.09*pulse(age-6.9,.29)+.13*pulse(age-8.7,.35):0;},
    get shockP(){return shockPower;},get shockR(){return shockRadius;},
    dispose(){reset();root.removeFromParent();light.removeFromParent();renderGeo.forEach(g=>g.dispose());renderMat.forEach(m=>m.dispose());}
  };
}
