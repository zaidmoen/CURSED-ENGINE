import * as THREE from 'three';
import { AIR } from './air.js';

export const PRISM_DURATION=8.4;
export const PRISM_COOLDOWN=19;
const LAUNCH=2.65, TRAVEL=2.65, IMPACT=LAUNCH+TRAVEL, RANGE=60, BLAST=23;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(x,w)=>Math.exp(-Math.pow(x/w,2));

// Original spectral accelerator: two broad helical currents compress a moving
// plasma nucleus. All point motion is procedural in the GPU; no per-frame
// animation of thousands of JS objects, and no assets borrowed from other games.
export function createPrism(scene,world,fx){
  const root=new THREE.Group();scene.add(root);root.visible=false;
  const nucleus=new THREE.Group();root.add(nucleus);
  const U={uAge:{value:0},uCharge:{value:0},uFlight:{value:0},uBlast:{value:0},
    uFade:{value:0},uCenter:{value:new THREE.Vector3()},uShock:{value:0}};
  const centre=new THREE.Vector3(),origin=new THREE.Vector3(),forward=new THREE.Vector3(),previous=new THREE.Vector3();
  const eye=new THREE.Vector3(),focus=new THREE.Vector3(),q=new THREE.Quaternion(),look=new THREE.Matrix4();
  const geometry=[],materials=[];
  const geo=g=>{geometry.push(g);return g;};
  const material=(shader,extra={})=>{
    const m=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,side:THREE.DoubleSide,
      forceSinglePass:true,toneMapped:false,blending:THREE.AdditiveBlending,
      vertexShader:`varying vec3 vP,vN,vW;varying vec2 vUv;void main(){vP=position;vUv=uv;vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;vN=normalize(mat3(modelMatrix)*normal);gl_Position=projectionMatrix*viewMatrix*w;}`,
      fragmentShader:AIR+`varying vec3 vP,vN,vW;varying vec2 vUv;uniform float uAge,uCharge,uFlight,uBlast,uFade,uShock; `+shader,...extra});
    materials.push(m);return m;
  };
  const mesh=(g,m,parent,order)=>{const o=new THREE.Mesh(g,m);o.renderOrder=order;o.frustumCulled=false;parent.add(o);return o;};
  const sphere=geo(new THREE.SphereGeometry(1,48,32));
  const core=mesh(sphere,material(`
    void main(){
      float e=max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))));
      vec3 p=vP*6.;float n=.63*aNoise3(p+vec3(uAge*1.2,0.,0.))+.37*aNoise3(p*2.7-uAge*.7);
      float f=pow(1.-abs(2.*n-1.),12.);
      vec3 c=mix(vec3(.012,.07,.13),vec3(.68,.52,.32),smoothstep(.18,.8,n));
      c+=vec3(.35,1.7,2.9)*f*(1.-uFlight*.35)+vec3(2.7,1.6,.48)*pow(n,3.);
      c+=vec3(3.9,3.1,2.4)*pow(e,4.);
      gl_FragColor=vec4(c,uCharge*uFade*(1.-uBlast));
    }`,{blending:THREE.NormalBlending}),nucleus,11);
  const skin=mesh(sphere,material(`
    void main(){
      float e=max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))));
      float n=aNoise3(vP*9.+vec3(0.,uAge*2.,uAge*.2));
      float ridge=pow(1.-abs(2.*n-1.),13.);
      vec3 c=mix(vec3(.13,.9,2.8),vec3(3.2,1.7,.4),n);
      gl_FragColor=vec4(c,(pow(e,3.)*.5+ridge*.22)*uCharge*uFade*(1.-uBlast));
    }`),nucleus,12);skin.scale.setScalar(1.25);
  const halo=mesh(geo(new THREE.PlaneGeometry(2,2)),material(`
    void main(){
      vec2 p=vUv*2.-1.;float r=length(p),a=atan(p.y,p.x);
      float n=aNoise3(vec3(cos(a)*8.,sin(a)*8.,uAge*.8));
      float ring=exp(-pow((r-.37)*27.,2.)),broad=exp(-pow((r-.39)*6.,2.));
      float rays=pow(.5+.5*cos(a*13.+n*8.),9.)*(1.-smoothstep(.45,.96,r))*smoothstep(.35,.42,r);
      vec3 c=mix(vec3(.12,.78,2.),vec3(2.9,1.6,.36),n)+vec3(2.7,2.3,1.6)*ring;
      gl_FragColor=vec4(c,(ring*.55+broad*.2+rays*.45)*uCharge*uFade*(1.-uBlast));
    }`),nucleus,10);
  halo.scale.setScalar(3.2);
  const ringGeo=geo(new THREE.RingGeometry(.68,1,96,3));
  const ringMat=material(`
    void main(){
      float r=length(vP.xy),a=atan(vP.y,vP.x);
      float n=aNoise3(vec3(cos(a)*5.,sin(a)*5.,uAge*.8));
      float lane=exp(-pow((r-.81)*52.,2.));
      float arc=smoothstep(.08,.27,fract(a/6.28318*12.-uAge*.75+n*.2));
      vec3 c=mix(vec3(.2,.8,2.4),vec3(2.8,1.4,.25),n);
      gl_FragColor=vec4(c,(lane+exp(-pow((r-.91)*80.,2.))*.4)*arc*uCharge*uFade*(1.-uBlast));
    }`);
  const rings=Array.from({length:3},()=>mesh(ringGeo,ringMat,nucleus,13));

  // Static random seeds, 13,824 GPU points. The vertex shader constructs two
  // incoming streams, a comet-like wake, and the final spherical outburst.
  const count=13824,seeds=new Float32Array(count*3);
  for(let i=0;i<count;i++){seeds[i*3]=(i*.61803398875)%1;seeds[i*3+1]=(i*.754877666)%1;seeds[i*3+2]=(i*.569840291)%1;}
  const pointsGeo=geo(new THREE.BufferGeometry());pointsGeo.setAttribute('position',new THREE.BufferAttribute(seeds,3));
  const pointsMat=new THREE.ShaderMaterial({uniforms:U,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,
    vertexShader:`
      uniform float uAge,uCharge,uFlight,uBlast,uFade;uniform vec3 uCenter;
      varying vec3 vColor;varying float vOpacity;
      void main(){
        vec3 s=position;float signX=s.z<.5?-1.:1.;
        float a=s.x*6.28318+uAge*(2.5+2.*s.y)*signX;
        float lane=fract(s.y-uAge*.36);
        float radius=(1.5+pow(lane,1.8)*7.)*(1.-.72*uCharge);
        vec3 gather=vec3(signX*(radius+1.8*lane),sin(a)*radius*.76,cos(a)*radius+.8*sin(a*2.));
        float tail=pow(s.y,1.9)*25.;
        vec3 comet=vec3(cos(a)*(.3+tail*.17),sin(a)*(.3+tail*.13),-tail);
        if(s.z>.78)comet=vec3(cos(a)*2.6*sin(s.y*3.14159),sin(a)*2.6*sin(s.y*3.14159),cos(s.y*3.14159)*2.6);
        float launchMix=smoothstep(0.,.10,uFlight);
        vec3 p=mix(gather,comet,launchMix);
        float burstR=pow(uBlast,.63)*(4.+s.y*23.);
        vec3 burst=vec3(cos(a)*burstR,(s.z-.3)*burstR*.65,sin(a)*burstR);
        p=mix(p,burst,smoothstep(0.,.08,uBlast));p+=uCenter;
        vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;
        float pointScale=mix(.65,2.2,pow(s.z,5.));gl_PointSize=clamp(76.*pointScale/max(1.,-mv.z),1.,9.);
        vec3 cool=vec3(.13,.95,2.6),warm=vec3(2.9,1.32,.24);
        vColor=mix(cool,warm,step(.5,s.z));vColor=mix(vColor,vec3(1.45,1.8,3.2),launchMix*.68);
        vColor=mix(vColor,warm,uBlast*.54);
        vOpacity=uCharge*uFade*(.15+.48*pow(1.-s.y,1.8))*(1.-smoothstep(.55,1.,uBlast));
      }`,
    fragmentShader:`varying vec3 vColor;varying float vOpacity;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float soft=exp(-d*d*4.);float hot=exp(-d*d*29.);gl_FragColor=vec4(vColor*soft+vec3(2.3,2.,1.65)*hot,vOpacity*soft);}`
  });materials.push(pointsMat);
  const points=new THREE.Points(pointsGeo,pointsMat);points.frustumCulled=false;points.renderOrder=14;root.add(points);

  // Terrain-conforming terminal flash and an expanding atmospheric shock shell.
  const terrain=geo(new THREE.PlaneGeometry(BLAST*2.2,BLAST*2.2,36,36).rotateX(-Math.PI/2));
  const landing=mesh(terrain,material(`
    void main(){
      vec2 p=(vUv*2.-1.)*1.1;float r=length(p),a=atan(p.y,p.x);
      float d=abs(r-uShock);float edge=exp(-d*d*1500.),hot=exp(-d*d*15000.);
      float n=aNoise3(vec3(p*14.,uAge*.35));
      float scar=pow(1.-abs(sin(a*15.+n*4.+r*13.)),14.)*(1.-smoothstep(.75,1.,r))*uBlast;
      vec3 c=vec3(.25,.8,2.2)*edge+vec3(3.8,2.7,1.5)*hot+vec3(1.2,.45,.3)*scar;
      gl_FragColor=vec4(c,(edge+hot*.65+scar*.35)*uFade);
    }`),root,9);landing.visible=false;
  const hemisphere=geo(new THREE.SphereGeometry(1,48,20,0,Math.PI*2,0,Math.PI/2));
  const dome=mesh(hemisphere,material(`
    void main(){
      float e=max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))));
      float n=aNoise3(vP*12.+uAge*.5);
      float k=(e*.5+n*.13)*(1.-smoothstep(.13,.92,vP.y))*uFade;
      gl_FragColor=vec4(mix(vec3(.2,.64,2.4),vec3(2.8,1.65,.4),n),k*(1.-uBlast*.8));
    }`),root,12);dome.visible=false;

  const light=new THREE.PointLight(0x78d8ff,0,65,1.7);scene.add(light);
  const lamp={x:0,y:0,z:0,r:48,c:[.28,.85,1.6],power:0};
  let active=false,age=0,hitCount=0,travel=0,shotYaw=0,detonated=false,shockP=0,shockR=0,launched=false,aligned=false,castCount=0;
  const victims=new Map(),struck=new Set(),cues=[];
  function begin(p,yaw,enemies){
    if(active||!enemies.some(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<RANGE+BLAST))return false;
    origin.copy(p);shotYaw=yaw;forward.set(Math.sin(yaw),0,Math.cos(yaw));root.position.copy(origin);root.rotation.y=yaw;
    centre.copy(origin).addScaledVector(forward,4);centre.y+=3;previous.copy(centre);
    U.uCenter.value.set(0,3,4);nucleus.position.copy(U.uCenter.value);
    active=true;root.visible=true;age=0;hitCount=0;travel=0;detonated=launched=aligned=false;shockP=shockR=0;
    victims.clear();struck.clear();cues.length=0;cues.push('awakening');castCount=enemies.filter(e=>{const dx=e.x-origin.x,dz=e.z-origin.z,along=dx*forward.x+dz*forward.z,side=Math.abs(dx*forward.z-dz*forward.x);return e.hp>0&&((along>=0&&along<=RANGE+4&&side<=10)||Math.hypot(dx-forward.x*(RANGE+4),dz-forward.z*(RANGE+4))<=BLAST);}).length;
    U.uAge.value=U.uCharge.value=U.uFlight.value=U.uBlast.value=U.uShock.value=U.uFade.value=0;
    landing.visible=dome.visible=false;lamp.power=0;light.intensity=0;return true;
  }
  function strike(e,angle){
    if(struck.has(e)||e.hp<=0)return;
    struck.add(e);hitCount++;victims.set(e,{x:e.x,y:e.y,z:e.z,a:angle,at:age});
  }
  function impactParticles(){
    if(!fx)return;
    for(let i=0;i<150;i++){
      const a=i*2.399963,s=15+Math.random()*35;
      fx.spawn({kind:i%8===0?0:1,x:centre.x,y:centre.y,z:centre.z,vx:Math.cos(a)*s,vy:3+Math.random()*13,vz:Math.sin(a)*s,
        life:.55+Math.random()*.85,size:i%8===0?[.85,.5]:[.2,.06],colour:i%3?[.38,1.0,1.8]:[1.4,.7,.25],grav:-8,drag:1});
    }
  }
  function update(dt,enemies){
    if(!active)return;
    age+=Math.max(0,dt);const charge=smooth(age/2.2),f=clamp((age-LAUNCH)/TRAVEL),b=clamp((age-IMPACT)/1.9),fade=1-smooth((age-7.1)/1.3);
    U.uAge.value=age;U.uCharge.value=charge;U.uFlight.value=f;U.uBlast.value=b;U.uFade.value=fade;U.uShock.value=smooth(b);
    if(age>=1.65&&!aligned){aligned=true;cues.push('alignment');}
    if(age>=LAUNCH&&!launched){launched=true;cues.push('surge');}
    previous.copy(centre);
    travel=4+RANGE*f;
    centre.copy(origin).addScaledVector(forward,travel);
    const ground=world.ground(centre.x,centre.z);centre.y=Number.isFinite(ground)?ground+3:origin.y+3;
    U.uCenter.value.set(0,centre.y-origin.y,travel);nucleus.position.copy(U.uCenter.value);
    const size=(.12+2.75*charge)*(1+.23*Math.sin(f*Math.PI))*(1-.85*smooth(b));
    nucleus.scale.setScalar(size);nucleus.visible=b<.93;
    rings.forEach((r,i)=>{r.rotation.set(i*.83+age*.7,i*.92,age*(i%2?-1.1:.8));r.scale.setScalar(1.8+i*.37);});
    if(launched&&!detonated){
      // Swept segment in XZ avoids tunnelling through enemies at low FPS.
      const dx=centre.x-previous.x,dz=centre.z-previous.z,l2=dx*dx+dz*dz,r=7+2.5*f;
      for(const e of enemies){if(e.hp<=0||struck.has(e))continue;const t=l2>1e-8?clamp(((e.x-previous.x)*dx+(e.z-previous.z)*dz)/l2):0;
        if(Math.hypot(e.x-previous.x-t*dx,e.z-previous.z-t*dz)<=r)strike(e,shotYaw+Math.PI/2*(Math.random()<.5?-1:1));}
    }
    if(age>=IMPACT&&!detonated){
      detonated=true;cues.push('impact');impactParticles();landing.visible=dome.visible=true;
      landing.position.set(0,0,travel);const pos=terrain.attributes.position;
      const a=Math.sin(shotYaw),co=Math.cos(shotYaw);
      for(let i=0;i<pos.count;i++){const x=pos.getX(i),z=pos.getZ(i),g=world.ground(centre.x+x*co+z*a,centre.z-x*a+z*co);pos.setY(i,(Number.isFinite(g)?g:centre.y-3)-origin.y+.13);}
      pos.needsUpdate=true;dome.position.set(0,centre.y-origin.y-3,travel);
    }
    if(detonated){
      shockR=BLAST*smooth(b);shockP=.68*(1-smooth(b));dome.scale.set(Math.max(.01,shockR),Math.max(.01,shockR*.42),Math.max(.01,shockR));
      for(const e of enemies){if(e.hp<=0||struck.has(e))continue;const dx=e.x-centre.x,dz=e.z-centre.z;if(Math.hypot(dx,dz)<=shockR)strike(e,Math.atan2(dx,dz));}
    }
    for(const [e,v] of victims){
      if(e.hp<=0){victims.delete(e);continue;}
      const k=clamp((age-v.at)/.48);e.airborne=true;e.stun=.5;e.attackWindup=0;e.moving=0;e.vx=e.vy=e.vz=0;
      e.x=v.x+Math.sin(v.a)*5*k;e.z=v.z+Math.cos(v.a)*5*k;e.y=v.y+4.5*Math.sin(k*Math.PI*.8);e.yaw=v.a+k*5;
      if(k>=1){e.hp=0;victims.delete(e);}
    }
    lamp.x=centre.x;lamp.y=centre.y;lamp.z=centre.z;lamp.power=(.4*charge+.65*f+.8*pulse(age-IMPACT,.45))*fade;
    light.position.copy(centre);light.intensity=95*lamp.power;
    if(age>=PRISM_DURATION)reset();
  }
  function frame(camera){
    if(!active)return 0;
    const k=smooth(age/.6)*(1-smooth((age-6.5)/1.5));if(k<.001)return 0;
    const f=clamp((age-LAUNCH)/TRAVEL),r=(12+17*f)*Math.max(1,1.05/camera.aspect);
    const a=shotYaw+Math.PI+.8+f*.7;
    eye.set(centre.x+Math.sin(a)*r,centre.y+4+8*f,centre.z+Math.cos(a)*r);
    focus.copy(centre).addScaledVector(forward,4*f);
    q.setFromRotationMatrix(look.lookAt(eye,focus,camera.up));camera.position.lerp(eye,k);camera.quaternion.slerp(q,k);return k;
  }
  function orient(camera){
    if(!active)return;
    // Billboard quaternion in nucleus-local coordinates.
    halo.quaternion.copy(root.quaternion).invert().multiply(camera.quaternion);
  }
  function reset(){
    for(const [e,v] of victims)if(e.hp>0){e.x=v.x;e.y=v.y;e.z=v.z;e.airborne=false;}
    active=false;root.visible=false;light.intensity=0;lamp.power=0;victims.clear();struck.clear();cues.length=0;shockP=shockR=0;
  }
  return {begin,update,frame,orient,reset,centre,lamp,holds:e=>victims.has(e),drainCues:()=>cues.splice(0),
    get active(){return active;},get locked(){return active&&age<6.9;},get strikes(){return hitCount;},get count(){return Math.max(castCount,hitCount);},
    get remaining(){return active?Math.max(0,PRISM_DURATION-age):0;},
    get phase(){return !active?'':age<LAUNCH?'PRISM CHARGING':age<IMPACT?'SPECTRAL LANCE':'PRISM RUPTURE';},
    get dark(){return active ? .48*smooth(age/.8)*(1-smooth((age-6)/2)):0;},
    get white(){return active ? .18*pulse(age-LAUNCH,.09)+.24*pulse(age-IMPACT,.12):0;},
    get shake(){return active ? .13*pulse(age-LAUNCH,.22)+.24*pulse(age-IMPACT,.34):0;},
    get shockP(){return shockP;},get shockR(){return shockR;},
    dispose(){reset();root.removeFromParent();light.removeFromParent();geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}
  };
}
