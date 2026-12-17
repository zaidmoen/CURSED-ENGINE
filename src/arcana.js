import * as THREE from 'three';

// Original survival abilities, implemented independently. No upstream game code/assets.
export const ARCANA = Object.freeze({
  KeyQ:{id:'rift',name:'RIFT FUSION',duration:8.2,lock:17,color:0xa568ff,radius:8},
  KeyE:{id:'orbit',name:'ORBITAL CRUSH',duration:9.4,lock:20,color:0xe6b27b,radius:34},
  KeyT:{id:'solar',name:'STARFALL',duration:9.0,lock:19,color:0xffb43b,radius:30},
  KeyY:{id:'void',name:'VOID MAW',duration:9.5,lock:21,color:0x77b8ff,radius:40},
  KeyU:{id:'runes',name:'RUNE TEMPEST',duration:8.6,lock:18,color:0xff697a,radius:34},
  KeyI:{id:'storm',name:'STORM LANCE',duration:7.6,lock:16,color:0x9aefff,radius:24},
  KeyO:{id:'gravity',name:'GRAVITY WELL',duration:8.8,lock:18,color:0x559bff,radius:37}
});
const TAU=Math.PI*2, clamp=x=>Math.max(0,Math.min(1,x)), ease=x=>{x=clamp(x);return x*x*(3-2*x);};
const V=()=>new THREE.Vector3();
export function createArcana(scene,world,fx,vfx,powerScale){
  const root=new THREE.Group();root.visible=false;scene.add(root);
  const geo={sphere:new THREE.SphereGeometry(1,48,32),ring:new THREE.TorusGeometry(1,.012,8,128),shard:new THREE.IcosahedronGeometry(1,0),rod:new THREE.CylinderGeometry(.08,.32,1,10)};
  const tint=new THREE.Color(), centre=V(), origin=V(), target=V(), focus=V(), forward=V(), orbPos=V(), prev=V(), eye=V(), viewTarget=V(), temp=V(), dummy=new THREE.Object3D();
  const cameraQ=new THREE.Quaternion(), cameraM=new THREE.Matrix4(), beamDir=V(), up=new THREE.Vector3(0,1,0);
  const mats=[];
  function basic(color,opacity=1,add=true){const m=new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:!add,blending:add?THREE.AdditiveBlending:THREE.NormalBlending,side:THREE.DoubleSide});mats.push(m);return m;}
  function plasma(){const m=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{t:{value:0},tint:{value:new THREE.Color()},alpha:{value:1}},
    vertexShader:'varying vec3 n; varying vec3 p; varying vec3 v; void main(){p=position;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}',
    fragmentShader:'varying vec3 n;varying vec3 p;varying vec3 v;uniform float t,alpha;uniform vec3 tint;void main(){float rim=pow(1.-abs(dot(normalize(n),normalize(v))),2.);float w=.5+.5*sin(p.y*23.+sin(p.x*17.+t*3.)*2.+p.z*11.-t*6.);float f=pow(w,9.);gl_FragColor=vec4(tint*(.65+rim*2.+f*2.),alpha*(.16+rim*.7+f*.22));}'
  });mats.push(m);return m;}
  function mesh(g,m){const o=new THREE.Mesh(g,m);root.add(o);return o;}
  const core=mesh(geo.sphere,basic(0x11131f,.96,false)), shell=mesh(geo.sphere,plasma()), corona=mesh(geo.sphere,plasma());
  const red=mesh(geo.sphere,plasma()),blue=mesh(geo.sphere,plasma());red.material.uniforms.tint.value.set(0xff5038);blue.material.uniforms.tint.value.set(0x42cfff);
  const rings=Array.from({length:8},()=>mesh(geo.ring,basic(0xffffff,.8)));
  const rod=mesh(geo.rod,basic(0xffffff,.9)), rodGlow=mesh(geo.rod,basic(0xffffff,.25));
  const debris=new THREE.InstancedMesh(geo.shard,new THREE.MeshStandardMaterial({color:0xffffff,roughness:.92}),220);root.add(debris);debris.frustumCulled=false;
  const sparks=new THREE.InstancedMesh(geo.shard,basic(0xffffff,.85),360);root.add(sparks);sparks.frustumCulled=false;
  const trailGeo=new THREE.BufferGeometry(), trailArray=new Float32Array(6*256);trailGeo.setAttribute('position',new THREE.BufferAttribute(trailArray,3));trailGeo.setDrawRange(0,0);
  const lines=new THREE.LineSegments(trailGeo,new THREE.LineBasicMaterial({color:0xffffff,transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending}));root.add(lines);lines.frustumCulled=false;mats.push(lines.material);
  const light=new THREE.PointLight(0xffffff,0,75,1.5);scene.add(light);
  const lamp={x:0,y:0,z:0,r:65,c:[1,1,1],power:0};
  const seed=Array.from({length:360},()=>({a:Math.random()*TAU,r:Math.random(),h:Math.random(),s:.2+Math.random()*.8,w:.6+Math.random()*1.8}));
  const seen=new Set(), victims=new Map(), slashes=[];let spec=null,age=0,heading=null,hitCount=0,impactAt=-99,pulseIndex=0,sparkClock=0,lastTravel=0;
  const ground=(x,z)=>{const y=world.ground(x,z);return Number.isFinite(y)?y:origin.y;};
  const alive=e=>e.hp>0&&!e.colossusDeath;
  function begin(s,feet,yaw){
    if(spec||!s)return false;spec=s;age=0;hitCount=0;heading=null;impactAt=-99;pulseIndex=0;sparkClock=0;lastTravel=0;seen.clear();victims.clear();slashes.length=0;
    origin.copy(feet);forward.set(Math.sin(yaw),0,Math.cos(yaw));target.copy(origin).addScaledVector(forward,s.id==='storm'?22:s.id==='rift'?58:s.id==='solar'?20:0);target.y=ground(target.x,target.z);centre.copy(s.id==='rift'?origin:target);focus.copy(centre);prev.copy(origin).addScaledVector(forward,3);prev.y+=4;orbPos.copy(prev);
    tint.set(s.color);lamp.c=[tint.r,tint.g,tint.b];light.color.copy(tint);lines.material.color.copy(tint);
    for(const m of [shell,corona])m.material.uniforms.tint.value.copy(tint);
    for(const o of [...rings,rod,rodGlow])o.material.color.copy(tint);
    for(let i=0;i<seed.length;i++){const c=new THREE.Color(s.color).lerp(new THREE.Color(0xffffff),seed[i].h*.72);sparks.setColorAt(i,c);if(i<220)debris.setColorAt(i,new THREE.Color(0x554638).lerp(new THREE.Color(0xc2a27b),seed[i].r));}
    sparks.instanceColor.needsUpdate=debris.instanceColor.needsUpdate=true;root.visible=true;return true;
  }
  function throwHit(e,p,damage,force=1){
    if(!alive(e))return;
    if(!seen.has(e)){seen.add(e);hitCount++;}
    const dx=e.x-p.x,dz=e.z-p.z,d=Math.hypot(dx,dz),x=d>.01?dx/d:forward.x,z=d>.01?dz/d:forward.z;
    e.hp-=damage*powerScale();e.stun=.95;e.attackWindup=0;e.airborne=true;e.vx=x*17*force;e.vz=z*17*force;e.vy=17*force;
    if(e.hp<=0){e.hp=1;e.colossusDeath=.55;}
  }
  function blast(enemies,p,r,damage,force=1){
    impactAt=age;vfx.impact(p,r*.6,spec.color);
    for(const e of enemies){const d=Math.hypot(e.x-p.x,e.z-p.z);if(d<=r)throwHit(e,p,damage*(1-.43*d/r),force);}
  }
  function pull(enemies,p,r,height,strength,dt){
    for(const e of enemies){
      if(!alive(e)||Math.hypot(e.x-p.x,e.z-p.z)>r)continue;
      if(!victims.has(e))victims.set(e,{x:e.x,y:e.y,z:e.z,angle:e.phase});
      const v=victims.get(e),a=v.angle+age*(spec.id==='gravity'?2.1:.55),rr=spec.id==='void'?Math.max(.4,6-age*.8):2+5*(.5+.5*Math.sin(v.angle*3));
      e.x=THREE.MathUtils.damp(e.x,p.x+Math.cos(a)*rr,strength,dt);
      e.z=THREE.MathUtils.damp(e.z,p.z+Math.sin(a)*rr,strength,dt);
      e.y=THREE.MathUtils.damp(e.y,p.y+height+Math.sin(a*3)*2,strength,dt);
      e.vx=e.vy=e.vz=0;e.airborne=true;e.stun=.8;e.attackWindup=0;e.yaw+=dt*4;
    }
  }
  function release(enemies,p,r,damage){victims.clear();blast(enemies,p,r,damage,1.05);}
  function ring(o,p,r,tilt,a,opacity){o.visible=r>.05;o.position.copy(p);o.rotation.set(tilt,a,a*.3);o.scale.setScalar(Math.max(.01,r));o.material.opacity=opacity;}
  function ball(p,r,alpha,dark=false){core.visible=dark&&r>.05;core.position.copy(p);core.scale.setScalar(Math.max(.03,r*.87));shell.visible=r>.05;shell.position.copy(p);shell.scale.setScalar(Math.max(.03,r));corona.visible=shell.visible;corona.position.copy(p);corona.scale.setScalar(Math.max(.03,r*1.2));shell.material.uniforms.alpha.value=alpha;corona.material.uniforms.alpha.value=alpha*.42;}
  function particles(p,r,h,count,collapse=false){
    sparks.count=count;for(let i=0;i<count;i++){const s=seed[i],a=s.a+age*s.w*(collapse?2:1),rr=r*(.2+.8*s.r)*(collapse?(.65+.35*Math.sin(age*2+s.a)):1);
      dummy.position.set(p.x+Math.cos(a)*rr,p.y+(s.h-.32)*h+Math.sin(age*3+s.a)*h*.1,p.z+Math.sin(a)*rr);
      dummy.rotation.set(a,age+s.a,s.h*TAU);dummy.scale.set(.045+s.s*.12,.12+s.s*.48,.045+s.s*.12);dummy.updateMatrix();sparks.setMatrixAt(i,dummy.matrix);}
    sparks.instanceMatrix.needsUpdate=true;
  }
  function rocks(p,r,h,f){debris.count=160;for(let i=0;i<160;i++){const s=seed[i],a=s.a+age*.55*s.w,rr=(3+r*s.r)*(1-.72*f);dummy.position.set(p.x+Math.cos(a)*rr,p.y+(.5+s.h*h)*f,p.z+Math.sin(a)*rr);dummy.rotation.set(a,age*s.w,a*.3);dummy.scale.setScalar(.23+s.s*.9);dummy.updateMatrix();debris.setMatrixAt(i,dummy.matrix);}debris.instanceMatrix.needsUpdate=true;}
  function beam(a,b,w){beamDir.copy(b).sub(a);const len=beamDir.length();if(len<.01)return;beamDir.multiplyScalar(1/len);for(const [o,k] of [[rod,1],[rodGlow,3.4]]){o.visible=true;o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(up,beamDir);o.scale.set(w*k,len,w*k);}}
  function slash(e){
    if(slashes.length>=256)slashes.shift();
    const a=e.phase+age*2,dx=Math.cos(a)*3,dz=Math.sin(a)*3;
    slashes.push({a:[e.x-dx,e.y+.3,e.z-dz],b:[e.x+dx,e.y+3,e.z+dz],at:age});
  }
  function lightning(p){
    for(let k=0;k<5;k++){let a=[p.x+(k-2)*.7,p.y+.8,p.z];for(let j=1;j<=12;j++){const h=j*5,fade=Math.sin(j/12*Math.PI),b=[p.x+(Math.random()-.5)*7*fade,p.y+h,p.z+(Math.random()-.5)*7*fade];if(slashes.length>=256)slashes.shift();slashes.push({a,b,at:age});a=b;}}
  }
  function terrain(p,r){if(world.digs&&ground(p.x,p.z)>world.water+.5)world.dig(p.x,p.z,r,Math.min(2.5,r*.22));}
  function update(dt,enemies){
    if(!spec)return;age+=dt;const id=spec.id;
    for(const o of [core,shell,corona,red,blue,rod,rodGlow,...rings])o.visible=false;
    debris.count=sparks.count=0;
    for(const o of [shell,corona,red,blue])o.material.uniforms.t.value=age;
    const charge=ease(age/2.5),fade=1-ease((age-spec.duration+1.3)/1.3),p=orbPos;
    if(id==='rift'){
      const f=ease((age-2.7)/3.2), r=2.5+3.2*charge;
      if(age<2.7){p.copy(origin).addScaledVector(forward,4);p.y+=5;const d=5*(1-ease(age/2.7))+.25;
        for(const [o,k] of [[red,1],[blue,-1]]){o.visible=true;o.position.copy(p);o.position.x+=forward.z*d*k;o.position.z-=forward.x*d*k;o.scale.setScalar(1+charge*1.1);}
        ball(p,Math.max(.1,r*ease((age-1.5)/1.2)),fade,false);
      }else{p.copy(origin).lerp(target,f);p.y=ground(p.x,p.z)+4;ball(p,r*fade,fade,true);
        for(const e of enemies){if(seen.has(e)||!alive(e))continue;const dx=p.x-prev.x,dz=p.z-prev.z,len=dx*dx+dz*dz,t=len>0?clamp(((e.x-prev.x)*dx+(e.z-prev.z)*dz)/len):0;if(Math.hypot(e.x-prev.x-t*dx,e.z-prev.z-t*dz)<spec.radius)throwHit(e,p,650,1);}
        prev.copy(p);
        if(f-lastTravel>.08){lastTravel=f;terrain(p,2.7);}
        if(age>=5.9&&pulseIndex===0){pulseIndex++;blast(enemies,p,17,420);terrain(p,5);}
      }
      for(let i=0;i<4;i++)ring(rings[i],p,r*(1.2+i*.25),age*.5+i*.9,age*.9+i,fade*.65);
      particles(p,8,9,240,true);focus.copy(p);
    }else if(id==='orbit'||id==='void'||id==='gravity'){
      const isOrbit=id==='orbit',isVoid=id==='void',releaseAt=isOrbit?6.1:isVoid?6.5:6.2;
      p.copy(centre);p.y+=isOrbit?12+22*charge:isVoid?21:4+5*charge;
      const before=age<releaseAt,collapse=ease((age-2.2)/3.8);
      if(before){pull(enemies,centre,spec.radius,isOrbit?17:isVoid?13:6,1.7,dt);}
      if(!before&&pulseIndex===0){pulseIndex++;release(enemies,centre,spec.radius,isVoid?750:isOrbit?610:490);terrain(centre,isVoid?12:8);}
      const drop=isOrbit?ease((age-releaseAt)/.72):0;if(isOrbit)p.y=THREE.MathUtils.lerp(p.y,centre.y+2,drop);
      const size=(isOrbit?7:isVoid?10:4)*(charge*.8+.2)*(before?1:Math.max(0,1-(age-releaseAt)/1.5));
      ball(p,size,fade,true);
      for(let i=0;i<7;i++)ring(rings[i],p,(size+3+i*2.5)*Math.max(.1,fade),Math.PI*.5+i*.29,age*(i%2?-.7:.8)+i,fade*.68);
      if(isOrbit||isVoid)rocks(p,isOrbit?18:24,isOrbit?12:25,charge*(before?1:fade));
      particles(p,(isVoid?30:spec.radius*.65)*(1-.6*collapse),isOrbit?29:20,320,true);focus.copy(p).lerp(centre,.28);
    }else if(id==='solar'){
      const launch=ease((age-4.1)/1.9);p.copy(origin).lerp(target,launch);p.y=ground(p.x,p.z)+(10+25*charge)*(1-launch)+2;
      const size=(3+9*charge)*(age<6?1:1-ease((age-6)/1.5));ball(p,size,fade,false);
      for(let i=0;i<5;i++)ring(rings[i],p,size*(1.3+i*.33),age*.25+i*.7,age*.37+i,fade*.55);
      particles(p,Math.max(2,size*2),Math.max(4,size*3),280);
      if(age>=6&&pulseIndex===0){pulseIndex++;blast(enemies,target,spec.radius,870,1.2);vfx.solar(target);terrain(target,11);}
      focus.copy(p).lerp(target,.25);
    }else if(id==='runes'){
      p.copy(centre);p.y+=.4;const radius=spec.radius*charge;
      for(let i=0;i<8;i++){temp.copy(p);temp.y+=i*.48;ring(rings[i],temp,radius*(1-i*.055),Math.PI/2,age*.45*(i%2?1:-1),fade*(.4+i*.06));}
      particles(p,radius,13,260);
      const tick=Math.floor((age-2.2)/.52);
      if(tick>=0&&tick<9&&tick>=pulseIndex){pulseIndex=tick+1;impactAt=age;
        for(const e of enemies){if(!alive(e)||Math.hypot(e.x-centre.x,e.z-centre.z)>spec.radius)continue;slash(e);throwHit(e,centre,100,.14);e.vy=3;}
      }
      focus.copy(centre);focus.y+=4;
    }else if(id==='storm'){
      p.copy(target);p.y+=30*(1-ease((age-2.7)/1.1))+2;
      temp.copy(p);temp.y+=10+9*charge;beam(p,temp,1.6*charge);ball(p,1.4+charge,fade,false);
      for(let i=0;i<5;i++){temp.copy(target);temp.y+=i*.35;ring(rings[i],temp,(3+i*4)*charge,Math.PI/2,age*.6+i,fade*.8);}
      if(age>=3.85){temp.copy(target);temp.y+=65;beam(target,temp,2.6*(1-ease((age-4.2)/2.2))+.15);
        const tick=Math.floor((age-3.85)/.65);if(tick>=pulseIndex&&tick<4){pulseIndex=tick+1;blast(enemies,target,spec.radius, tick===0?440:160,1);for(const e of enemies){if(alive(e)&&Math.hypot(e.x-target.x,e.z-target.z)<spec.radius)slash(e);}lightning(target);if(tick===0)terrain(target,6);}
      }
      particles(target,20,35,300);focus.copy(target);focus.y+=12;
    }
    const impact=age-impactAt;if(impact>=0&&impact<1.25){temp.copy(id==='rift'?p:target);temp.y=ground(temp.x,temp.z)+.4;ring(rings[7],temp,2+spec.radius*1.5*ease(impact/1.25),Math.PI/2,age,.95*(1-impact/1.25));}
    let n=0;while(slashes.length&&age-slashes[0].at>.35)slashes.shift();
    for(const l of slashes){trailArray.set(l.a,n*6);trailArray.set(l.b,n*6+3);n++;}
    trailGeo.setDrawRange(0,n*2);trailGeo.attributes.position.needsUpdate=true;
    lines.material.opacity=fade*.85;lamp.x=p.x;lamp.y=p.y;lamp.z=p.z;lamp.power=fade*(.3+charge*.8);light.position.copy(p);light.intensity=75*lamp.power;
    if(fx){sparkClock+=dt*36;while(sparkClock>=1){sparkClock--;const a=Math.random()*TAU,r=2+Math.random()*7;fx.spawn({kind:1,x:p.x+Math.cos(a)*r,y:p.y,z:p.z+Math.sin(a)*r,vx:Math.cos(a)*5,vy:4+Math.random()*8,vz:Math.sin(a)*5,life:.5+Math.random()*.5,size:[.15,.08],colour:lamp.c,grav:-5});}}
    if(age>=spec.duration)reset();
  }
  function reset(){for(const e of victims.keys()){e.vy=0;e.airborne=true;}victims.clear();seen.clear();slashes.length=0;spec=null;root.visible=false;lamp.power=0;light.intensity=0;trailGeo.setDrawRange(0,0);}
  function frame(camera){if(!spec)return 0;const k=ease(age/.85)*(1-ease((age-spec.duration+1.15)/1.15));if(heading===null){camera.getWorldDirection(eye);heading=Math.atan2(-eye.x,-eye.z)+.4;}
    const a=heading+age*.095, r=(spec.id==='rift'?22:31)+13*ease(age/3),y=12+15*ease(age/3);
    eye.set(focus.x+Math.sin(a)*r,Math.max(focus.y+y,ground(focus.x,focus.z)+8),focus.z+Math.cos(a)*r);viewTarget.copy(focus);
    cameraQ.setFromRotationMatrix(cameraM.lookAt(eye,viewTarget,camera.up));camera.position.lerp(eye,k);camera.quaternion.slerp(cameraQ,k);return k;
  }
  return {begin,update,reset,frame,orient(){},drainCues(){return [];},holds:e=>victims.has(e),centre:focus,lamp,
    get active(){return !!spec;},get locked(){return !!spec&&age<spec.duration-1.1;},get name(){return spec?.name??'';},get remaining(){return spec?Math.max(0,spec.duration-age):0;},get strikes(){return hitCount;},
    get dark(){return spec ? (spec.id==='void' ? .65 : spec.id==='runes' ? .37 : 0)*ease(age/1.5)*(1-ease((age-spec.duration+1.3)/1.3)) : 0;},
    get white(){return spec && age-impactAt<.22 ? .2*(1-clamp((age-impactAt)/.22)) : 0;},
    get shake(){return spec?.id?Math.max(0,.2*(1-clamp((age-impactAt)/.6))):0;},
    get shockP(){return spec?.id?Math.max(0,.35*(1-clamp((age-impactAt)/1.1))):0;},get shockR(){return spec?Math.max(0,age-impactAt)*spec.radius:0;},
    dispose(){reset();root.removeFromParent();light.removeFromParent();Object.values(geo).forEach(g=>g.dispose());mats.forEach(m=>m.dispose());trailGeo.dispose();sparks.dispose();debris.dispose();debris.material.dispose();}
  };
}
