import * as THREE from 'three';
import { AIR } from './air.js';
import { createMatinParticleCloud } from './third-party/matin-particle-cloud.js';

export const PRISM_DURATION=8.4;
export const PRISM_COOLDOWN=19;
const LAUNCH=2.65, TRAVEL=2.65, IMPACT=LAUNCH+TRAVEL, RANGE=60, BLAST=23;
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x);};
const pulse=(x,w)=>Math.exp(-Math.pow(x/w,2));

// Original survival projectile mechanics. The particle animation itself uses
// the MIT-licensed upstream renderer in third-party/matin-particle-cloud.js.
export function createPrism(scene,world,fx){
  const root=new THREE.Group();scene.add(root);root.visible=false;
  const cloud=createMatinParticleCloud(root);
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
  // Terrain-conforming terminal flash and an expanding atmospheric shock shell.
  const terrain=geo(new THREE.PlaneGeometry(BLAST*2.2,BLAST*2.2,36,36).rotateX(-Math.PI/2));
  const landing=mesh(terrain,material(`
    void main(){
      vec2 p=(vUv*2.-1.)*1.1;float r=length(p),a=atan(p.y,p.x);
      float d=abs(r-uShock);float edge=exp(-d*d*1500.),hot=exp(-d*d*15000.);
      float n=aNoise3(vec3(p*14.,uAge*.35));
      float scar=pow(1.-abs(sin(a*15.+n*4.+r*13.)),14.)*(1.-smoothstep(.75,1.,r))*uBlast;
      vec3 c=vec3(.55,.12,2.2)*edge+vec3(3.8,2.7,1.5)*hot+vec3(.75,.16,1.2)*scar;
      gl_FragColor=vec4(c,(edge+hot*.65+scar*.35)*uFade);
    }`),root,9);landing.visible=false;
  const hemisphere=geo(new THREE.SphereGeometry(1,48,20,0,Math.PI*2,0,Math.PI/2));
  const dome=mesh(hemisphere,material(`
    void main(){
      float e=max(0.,1.-abs(dot(normalize(vN),normalize(cameraPosition-vW))));
      float n=aNoise3(vP*12.+uAge*.5);
      float k=(e*.5+n*.13)*(1.-smoothstep(.13,.92,vP.y))*uFade;
      gl_FragColor=vec4(mix(vec3(.35,.12,2.4),vec3(1.9,.75,2.8),n),k*(1.-uBlast*.8));
    }`),root,12);dome.visible=false;

  const light=new THREE.PointLight(0x9762ff,0,65,1.7);scene.add(light);
  const lamp={x:0,y:0,z:0,r:48,c:[.72,.22,1.7],power:0};
  let active=false,age=0,hitCount=0,travel=0,shotYaw=0,detonated=false,shockP=0,shockR=0,launched=false,aligned=false,castCount=0;
  const victims=new Map(),struck=new Set(),cues=[];
  function begin(p,yaw,enemies){
    if(active||!enemies.some(e=>e.hp>0&&Math.hypot(e.x-p.x,e.z-p.z)<RANGE+BLAST))return false;
    origin.copy(p);shotYaw=yaw;forward.set(Math.sin(yaw),0,Math.cos(yaw));root.position.copy(origin);root.rotation.y=yaw;
    centre.copy(origin).addScaledVector(forward,4);centre.y+=3;previous.copy(centre);
    U.uCenter.value.set(0,3,4);cloud.reset();cloud.particles.position.copy(U.uCenter.value);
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
        life:.55+Math.random()*.85,size:i%8===0?[.85,.5]:[.2,.06],colour:i%3?[.68,.18,1.8]:[.25,.45,1.5],grav:-8,drag:1});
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
    U.uCenter.value.set(0,centre.y-origin.y,travel);cloud.particles.position.copy(U.uCenter.value);
    // Preserve the upstream convergence/collision phases; hold a compact plasma
    // formation during travel, then run its actual explosion phase at impact.
    const upstreamAge=age<LAUNCH?age/LAUNCH*2.05:age<IMPACT?2.37:2.37+(age-IMPACT)*1.55;
    const cloudScale=age<LAUNCH ? .28 : age<IMPACT ? .54 : .54-.12*smooth(b);
    cloud.update(dt,upstreamAge,fade,cloudScale);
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
    const f=clamp((age-LAUNCH)/TRAVEL),r=(28-10*smooth((age-LAUNCH)/.6)+21*smooth((age-IMPACT)/.9))*Math.max(1,1.2/camera.aspect);
    const a=shotYaw+Math.PI+.17+f*.65;
    eye.set(centre.x+Math.sin(a)*r,centre.y+4+8*f,centre.z+Math.cos(a)*r);
    focus.copy(centre).addScaledVector(forward,4*f);
    q.setFromRotationMatrix(look.lookAt(eye,focus,camera.up));camera.position.lerp(eye,k);camera.quaternion.slerp(q,k);return k;
  }
  function orient(){} // upstream uses world-space points, not a billboard mesh.
  function reset(){
    for(const [e,v] of victims)if(e.hp>0){e.x=v.x;e.y=v.y;e.z=v.z;e.airborne=false;}
    active=false;root.visible=false;cloud.hide();light.intensity=0;lamp.power=0;victims.clear();struck.clear();cues.length=0;shockP=shockR=0;
  }
  return {begin,update,frame,orient,reset,centre,lamp,holds:e=>victims.has(e),drainCues:()=>cues.splice(0),
    get active(){return active;},get locked(){return active&&age<6.9;},get strikes(){return hitCount;},get count(){return Math.max(castCount,hitCount);},
    get remaining(){return active?Math.max(0,PRISM_DURATION-age):0;},
    get phase(){return !active?'':age<LAUNCH?'PRISM CHARGING':age<IMPACT?'SPECTRAL LANCE':'PRISM RUPTURE';},
    get dark(){return active ? .48*smooth(age/.8)*(1-smooth((age-6)/2)):0;},
    get white(){return active ? .18*pulse(age-LAUNCH,.09)+.24*pulse(age-IMPACT,.12):0;},
    get shake(){return active ? .13*pulse(age-LAUNCH,.22)+.24*pulse(age-IMPACT,.34):0;},
    get shockP(){return shockP;},get shockR(){return shockR;},get bloom(){return active?cloud.bloom*(1-smooth((age-7.1)/1.3)):0;},
    dispose(){reset();root.removeFromParent();light.removeFromParent();cloud.dispose();geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());}
  };
}
