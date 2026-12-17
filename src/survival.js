import * as THREE from 'three';
import { createCoffin } from './coffin.js';
import { createCursedVFX } from './cursed-vfx.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Optional survival prototype. All geometry is original and procedural.
export function createSurvival({ scene, world, walker, blast, hole, twister, air, fx }) {
  const enemies = [], limit = 500;
  const coffin=createCoffin(scene,world,air,fx);
  const vfx=createCursedVFX(scene,(x,z)=>world.ground(x,z));
  const rigs = [], loader = new GLTFLoader();
  let disposed = false;
  for (const name of ['Zombie_Basic','Zombie_Chubby']) loader.load(import.meta.env.BASE_URL+'zombies/'+name+'.gltf', gltf => { if (!disposed) rigs.push(gltf); }, undefined, err => console.warn('Zombie rig unavailable',err));
  function attach(e) {
    if(e.visual || !rigs.length) return;
    const src=rigs[e.type==='titan'?rigs.length-1:0], inner=clone(src.scene), root=new THREE.Group();
    root.add(inner); inner.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(inner), h=bounds.max.y-bounds.min.y;
    if(Number.isFinite(h)&&h>0.01){inner.scale.multiplyScalar(1.8/h);inner.position.y-=bounds.min.y*1.8/h;}
    inner.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}});
    const mixer=new THREE.AnimationMixer(inner), actions=Object.fromEntries(src.animations.map(c=>[c.name,mixer.clipAction(c)]));
    e.visual={root,inner,mixer,actions,current:null};scene.add(root);
  }
  function removeVisual(e){const v=e.visual;if(!v)return;v.mixer.stopAllAction();v.mixer.uncacheRoot(v.inner);v.root.removeFromParent();e.visual=null;}
  function animate(e,dt){if(!e.near){removeVisual(e);return false;}attach(e);const v=e.visual;if(!v)return false;v.root.position.set(e.x,e.y,e.z);v.root.rotation.set(e.airborne?Math.sin(e.phase+e.y*.7)*.65:0,e.yaw,e.airborne?Math.cos(e.phase+e.y*.8)*.8:0,'YXZ');v.root.scale.setScalar(e.scale);const name=e.airborne?'Jump_Idle':e.stun>0?'HitReact':e.hit>.65?'Idle_Attack':e.moving<.15?'Idle':e.type==='runner'?'Run':'Walk';const next=v.actions[name];if(next&&v.current!==name){const prev=v.actions[v.current];next.reset().play();if(prev)next.crossFadeFrom(prev,.18,false);v.current=name;}v.mixer.update(dt*(e.slow>0?.3:1));return true;}

  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  const mesh = new THREE.InstancedMesh(geometry, material, limit * 12);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
  scene.add(mesh);
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  const hud = document.createElement('div');
  Object.assign(hud.style, {position:'fixed', top:'24px', left:'24px', zIndex:'8', pointerEvents:'none', color:'#fff', background:'#10141ddd', padding:'14px 20px', border:'1px solid #65736a', font:'bold 15px system-ui', whiteSpace:'pre-line'});
  document.body.append(hud);
  const effects=[], meteors=[];
  const ringGeo=new THREE.RingGeometry(.88,1,64), meteorGeo=new THREE.IcosahedronGeometry(1,2);
  function visualMesh(geo,color,opacity=1){return new THREE.Mesh(geo,new THREE.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending}));}
  function bolt(a,b){if(effects.length>=100)return;const points=[];const start=new THREE.Vector3(a.x,a.y+1,a.z),end=new THREE.Vector3(b.x,b.y+1,b.z);for(let i=0;i<=12;i++){const t=i/12,p=start.clone().lerp(end,t),j=Math.sin(Math.PI*t);p.x+=(Math.random()-.5)*1.5*j;p.y+=(Math.random()-.5)*2*j;p.z+=(Math.random()-.5)*1.5*j;points.push(p);}const m=new THREE.Line(new THREE.BufferGeometry().setFromPoints(points),new THREE.LineBasicMaterial({color:0xb9e5ff,transparent:true,opacity:1,blending:THREE.AdditiveBlending,depthWrite:false}));scene.add(m);effects.push({m,life:.28,max:.28,bolt:true});}
  let energy=0, ultimate='', ultimateTime=0, request='', meteorClock=0;
  function key(e){if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName||''))return;const k=e.code;if(['KeyZ','KeyX','KeyC','KeyV'].includes(k)){request=k;e.preventDefault();}}
  window.addEventListener('keydown',key);
  function effect(p,r,color,life=.7){
    if(effects.length>=48)return;
    const m=visualMesh(ringGeo,color,.85);m.rotation.x=-Math.PI/2;
    m.position.set(p.x,p.y,p.z);scene.add(m);effects.push({m,r,life,max:life});
  }
  function clearEffects(){for(const e of effects){e.m.removeFromParent();if(e.bolt)e.m.geometry.dispose();e.m.material.dispose();}effects.length=0;for(const m of meteors){m.mesh.removeFromParent();m.mesh.material.dispose();}meteors.length=0;}
  function tickUltimate(dt){
    if(request==='KeyV'){if(energy>=100&&ultimateTime<=0&&!coffin.active&&coffin.begin(walker.feet,enemies)){energy=0;ultimate='BLACK COFFIN';ultimateTime=5.7;}request='';}
    if(request&&energy>=100&&ultimateTime<=0){
      energy=0;ultimate=request==='KeyZ'?'METEOR JUDGMENT':request==='KeyX'?'GRAVITY REVERSAL':'CHAIN JUDGMENT';ultimateTime=ultimate==='GRAVITY REVERSAL'?4:ultimate==='METEOR JUDGMENT'?5:1.5;meteorClock=0;
      const p=walker.feet;
      if(ultimate==='CHAIN JUDGMENT'){
        let last={x:p.x,y:p.y+1,z:p.z};const remaining=new Set(enemies.filter(e=>e.hp>0&&distance(e,p)<45));
        for(let i=0;i<80&&remaining.size;i++){let target=null,best=Infinity;for(const e of remaining){const d=distance(e,last);if(d<best){best=d;target=e;}}if(best>18)break;remaining.delete(target);target.hp-=120+i*2;target.stun=1;target.vy=8;target.airborne=true;effect({x:target.x,y:target.y+1,z:target.z},2.5,0x88ccff,.6);bolt(last,target);last=target;}
      }
    }
    request='';
    if(ultimateTime>0){
      ultimateTime=Math.max(0,ultimateTime-dt);
      if(ultimate==='METEOR JUDGMENT'){meteorClock-=dt;if(meteorClock<=0){meteorClock=.22;const p=walker.feet,a=Math.random()*6.283,r=5+Math.random()*23,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,y=world.ground(x,z);if(Number.isFinite(y)){const mesh=visualMesh(meteorGeo,0xff7733);mesh.scale.set(1.1,3.2,1.1);mesh.position.set(x+6,y+24,z);scene.add(mesh);meteors.push({x,y,z,t:.65,mesh});effect({x,y:y+.08,z},9,0xff5522,.65);}}}
    }
    for(let i=meteors.length-1;i>=0;i--){const m=meteors[i];m.t-=dt;const k=Math.max(0,m.t/.65);m.mesh.position.set(m.x+6*k,m.y+24*k*k,m.z);m.mesh.rotation.y+=dt*5;if(m.t<=0){m.mesh.removeFromParent();m.mesh.material.dispose();area(m,9,180,0,5);vfx.impact(m,9,0xff9944);effect({...m,y:m.y+.12},12,0xff5522);effect({...m,y:m.y+.2},7,0xffdd88,.35);meteors.splice(i,1);}}
    for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;if(e.life<=0){e.m.removeFromParent();if(e.bolt)e.m.geometry.dispose();e.m.material.dispose();effects.splice(i,1);}else{if(!e.bolt)e.m.scale.setScalar(.2+e.r*(1-e.life/e.max));e.m.material.opacity=.65*e.life/e.max;}}
  }
  let event='', eventTime=0, nextEvent=45, ascension=0, shattered=0;
  let combo=0, comboTime=0, fusion='', fusionTime=0;
  let wave=0, health=100, kills=0, pending=0, delay=2, spawnDelay=0, age=0, lastBlast=false;
  const distance = (e,p) => Math.hypot(e.x-p.x,e.z-p.z);
  function reset() { coffin.reset();event='';eventTime=0;nextEvent=45;ascension=0;shattered=0;vfx.reset();clearEffects();energy=0;ultimate='';ultimateTime=0;request='';combo=0;comboTime=0;fusion='';fusionTime=0; enemies.forEach(removeVisual); enemies.length=0; mesh.count=0; wave=0; health=100; kills=0; pending=0; delay=2; spawnDelay=0; age=0; lastBlast=false; }
  function spawn() {
    const p=walker.feet, a=Math.random()*Math.PI*2, r=18+Math.random()*10;
    const type=wave%5===0 && pending===1?'titan':wave>1 && Math.random()<0.3?'runner':'walker';
    const x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r;
    enemies.push({x,z,y:world.ground(x,z),type,hp:type==='titan'?280:type==='runner'?55:90,speed:type==='runner'?4.3:type==='titan'?1.3:2.0,scale:type==='titan'?1.8:1, yaw:0, phase:Math.random()*6.28, slow:0, vx:0, vy:0, vz:0, airborne:false, captured:false, stun:0, hit:0, stride:0, moving:0});
  }
  function area(p,r,damage,slow=0,push=0) {
    for(const e of enemies) {
      const d=distance(e,p); if(d>r || e.hp<=0) continue;
      if(push>=3&&e.slow>0&&damage>=100){e.hp-=90;shattered++;} e.hp-=damage*(1+ascension*.15); e.slow=Math.max(e.slow,slow);
      if(push && d>0.01) {e.vx+=(e.x-p.x)/d*push*5; e.vz+=(e.z-p.z)/d*push*5; if(push>1){e.vy=Math.max(e.vy,push*2);e.airborne=true;} } if(damage>=20)e.stun=.35;
    }
  }
  function fireHit(p,big) { area(p,2.5+big*4,55+big*90,0,2); if(twister.phase==='live'&&distance(p,twister.base)<15){fusion='INFERNO VORTEX';fusionTime=5;} }
  function windHit(g,dt) { area(g, g.wide*0.65, 22*dt,0,7*dt); }
  function cutHit({eye,n,e1,e2,theta,reach}) {
    for(const e of enemies) {
      const v=new THREE.Vector3(e.x-eye.x,e.y+0.9-eye.y,e.z-eye.z);
      if(v.length()>reach || Math.abs(v.dot(n))>0.9*e.scale) continue;
      const a=Math.atan2(v.dot(e2),v.dot(e1));
      if(a>=Math.min(0,theta)-0.08 && a<=Math.max(0,theta)+0.08) {e.hp-=150;e.stun=.5;}
    }
  }
  function draw(dt) {
    let i=0;
    for(const e of enemies) {
      if(animate(e,dt)) continue;
      const s=e.scale, swing=Math.sin(e.stride+e.phase)*0.55*e.moving, c=Math.cos(e.yaw), t=Math.sin(e.yaw);
      const part=(x,y,z,w,h,d,rx,shade)=>{
        dummy.position.set(e.x+(x*c+z*t)*s,e.y+y*s,e.z+(-x*t+z*c)*s);
        dummy.rotation.set(rx,e.yaw,0,'YXZ'); dummy.scale.set(w*s,h*s,d*s); dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix); mesh.setColorAt(i++,color.set(shade));
      };
      const skin=e.slow>0?0x88c9dc:e.type==='runner'?0x938d72:0x75836a, cloth=e.type==='titan'?0x383137:e.type==='runner'?0x534138:0x414a3c;
      part(0,1.12,0,.56,.7,.32,.1,cloth);
      part(0,1.68,.04,.34,.38,.32,.1,skin);
      part(0,1.51,.13,.24,.12,.22,.18,0x4d5142);
      part(-.27,1.37,0,.22,.22,.35,.1,cloth);
      part(.27,1.37,0,.22,.22,.35,.1,cloth);
      part(0,.76,.025,.48,.13,.35,0,0x292b25);
      part(-.38,1.13,.19,.18,.64,.18,-1.0+swing*.3-(e.hit>.75?.45:0),skin);
      part(.38,1.13,.19,.18,.64,.18,-1.0-swing*.3-(e.hit>.75?.45:0),skin);
      part(-.15,.38,0,.23,.72,.24,swing,cloth);
      part(.15,.38,0,.23,.72,.24,-swing,cloth);
      part(-.08,1.72,.207,.055,.045,.025,0,0xf0c454);
      part(.08,1.72,.207,.055,.045,.025,0,0xf0c454);
    }
    mesh.count=i; mesh.instanceMatrix.needsUpdate=true; if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  }
  function update(dt,cast) {
    if(dt>0 && health>0) {
      tickUltimate(dt);coffin.update(dt);age+=dt;ascension=kills>=500?3:kills>=200?2:kills>=75?1:0;eventTime=Math.max(0,eventTime-dt);if(eventTime===0&&age>=nextEvent){event=['BLOOD MOON','GRAVITY STORM','CURSED SURGE'][Math.floor(Math.random()*3)];eventTime=18;nextEvent=age+55;}if(eventTime>0&&event==='CURSED SURGE')energy=Math.min(100,energy+dt*6);comboTime-=dt;if(comboTime<=0)combo=0;fusionTime=Math.max(0,fusionTime-dt);
      if(!enemies.length && !pending) {delay-=dt;if(delay<=0){wave++;pending=Math.floor(Math.min(2000,50*Math.pow(1.65,wave-1)));delay=3;}}
      spawnDelay-=dt;
      if(pending && spawnDelay<=0 && enemies.length<limit){const batch=Math.min(8,pending,limit-enemies.length);for(let j=0;j<batch;j++){spawn();pending--;}spawnDelay=Math.max(.035,.12*Math.pow(.85,wave-1));}
      if(cast?.pour==='frost' && cast.target){area(cast.target,cast.spread,45*dt,1.5);if(twister.phase==='live'&&distance(cast.target,twister.base)<15){fusion='ABSOLUTE ZERO';fusionTime=5;}}
      const boom=blast.phase==='boom';
      if(boom&&!lastBlast){vfx.solar(blast.centre);const collapse=hole.phase==='open'||hole.phase==='shut'||hole.phase==='burst';area(blast.centre,collapse?35:22,collapse?380:220,0,collapse?7:3);if(collapse){fusion='VOID COLLAPSE';fusionTime=5;area(hole.centre,25,300,0,6);}}
      lastBlast=boom;
      for(const e of enemies){
        e.captured=false;
        if(coffin.holds(e))continue;
        if(eventTime>0&&event==='GRAVITY STORM'&&Math.sin(age*2+e.phase)>.85){e.vy+=12*dt;e.airborne=true;}
        if(ultimate==='GRAVITY REVERSAL'&&ultimateTime>0&&distance(e,walker.feet)<35){e.captured=true;e.airborne=true;e.vy+=24*dt;e.vy=Math.min(e.vy,10);e.stun=.5;}
        const singular=hole.phase==='open'||hole.phase==='shut';
        const tornado=twister.phase==='live'||twister.phase==='slam';
        const c=singular?hole.centre:twister.base;
        const dx=c.x-e.x,dz=c.z-e.z,d=Math.hypot(dx,dz),range=singular?Math.max(3,hole.reach):14;
        if((singular||tornado)&&d<range){
          const strength=.35+.65*(1-d/range), inv=1/Math.max(.5,d);
          const targetY=singular?c.y: c.y+7+3*Math.sin(e.phase);
          const pull=singular?25:12, spin=singular?5:19;
          e.vx+=(dx*inv*pull-dz*inv*spin)*strength*dt;
          e.vz+=(dz*inv*pull+dx*inv*spin)*strength*dt;
          e.vy+=THREE.MathUtils.clamp((targetY-e.y)*5,-15,30)*dt;
          e.captured=true;e.airborne=true;e.stun=.25;
          e.hp-=dt*(singular?28:fusionTime>0&&fusion==='INFERNO VORTEX'?65:fusionTime>0&&fusion==='ABSOLUTE ZERO'?40:12);if(tornado&&fusionTime>0&&fusion==='ABSOLUTE ZERO')e.slow=2;
          if(singular&&Math.hypot(dx,dz,e.y-c.y)<Math.max(.65,hole.radius*.55))e.hp-=100*dt;
        }
      }
      const p=walker.feet;
      const cells=new Map(), cellSize=3;
      for(const e of enemies){const k=Math.floor(e.x/cellSize)+','+Math.floor(e.z/cellSize);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(e);}
      const nearest=enemies.filter(e=>e.hp>0).sort((a,b)=>distance(a,p)-distance(b,p)).slice(0,40);const near=new Set(nearest);for(const e of enemies)e.near=near.has(e);
      for(const e of enemies) {
        if(e.hp<=0) continue;
        if(coffin.holds(e)){e.vx=e.vy=e.vz=0;e.airborne=false;e.moving=0;e.stun=.3;continue;}
        e.stun=Math.max(0,e.stun-dt);
        if(e.airborne||e.captured||Math.hypot(e.vx,e.vz)>.25){
          const drag=Math.exp(-dt*(e.captured?1.7:3));e.vx*=drag;e.vz*=drag;
          e.vy=THREE.MathUtils.clamp(e.vy*Math.exp(-dt*(e.captured?1.8:.15))-(e.captured?0:18*dt),-28,18);
          e.x+=THREE.MathUtils.clamp(e.vx,-22,22)*dt;e.z+=THREE.MathUtils.clamp(e.vz,-22,22)*dt;e.y+=e.vy*dt;
          const floor=world.ground(e.x,e.z);
          if(Number.isFinite(floor)&&e.y<=floor){if(e.airborne&&!e.captured&&e.vy< -5){e.hp-=Math.min(100,-e.vy*4);e.stun=.65;}e.y=floor;e.vy=0;e.airborne=e.captured;}
          e.yaw+=dt*(e.captured?5:2);e.moving=0;continue;
        }
        e.slow=Math.max(0,e.slow-dt);e.hit=Math.max(0,e.hit-dt);
        const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
        e.yaw=Math.atan2(dx,dz);
        let vx=0,vz=0;
        if(d>1.1*e.scale && e.stun<=0){const speed=e.speed*(e.slow>0?.3:1)*(eventTime>0&&event==='BLOOD MOON'?1.35:1);vx=dx/d*speed;vz=dz/d*speed;}
        // Bounded local separation keeps the horde from occupying one point.
        for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++)for(const other of cells.get((Math.floor(e.x/cellSize)+ix)+','+(Math.floor(e.z/cellSize)+iz))||[]){if(other===e||other.hp<=0)continue;const sx=e.x-other.x,sz=e.z-other.z,sd=Math.hypot(sx,sz),gap=.65*(e.scale+other.scale);if(sd>0.001&&sd<gap){const force=(1-sd/gap)*2.8;vx+=sx/sd*force;vz+=sz/sd*force;}}
        const speed=Math.hypot(vx,vz),cap=e.speed*1.2;
        if(speed>cap){vx*=cap/speed;vz*=cap/speed;}
        const nx=e.x+vx*dt,nz=e.z+vz*dt;
        const ground=world.ground(nx,nz);
        if(Number.isFinite(ground)&&Math.abs(ground-e.y)<1.2){e.x=nx;e.z=nz;}
        e.moving=THREE.MathUtils.damp(e.moving,Math.min(1,speed/e.speed),8,dt);
        e.stride+=dt*speed*3.4;
        e.y=world.ground(e.x,e.z);
        if(e.stun<=0 && d<1.6*e.scale && Math.abs(p.y-e.y)<2*e.scale && e.hit===0){health=Math.max(0,health-(e.type==='titan'?18:7));e.hit=1.1;}
      }
      for(let i=enemies.length-1;i>=0;i--) if(enemies[i].hp<=0){removeVisual(enemies[i]);enemies.splice(i,1);kills++;energy=Math.min(100,energy+4);combo++;comboTime=5;}
    }
    if(health<=0 && coffin.active)coffin.reset();
    vfx.update(Math.max(0,dt));draw(health>0?dt:0);
    hud.textContent=health>0?'CURSED SURVIVAL\nWave '+wave+'  •  HP '+health+'  •  Kills '+kills+'\nRemaining '+(pending+enemies.length)+'\nCOMBO × '+combo+'  '+(combo>=100?'SSS':combo>=50?'S':combo>=20?'A':'')+(fusionTime>0?'\n'+fusion:'')+'\nULTIMATE '+energy+'%  [Z] Meteor  [X] Gravity  [C] Chain  [V] Coffin'+(coffin.active?'\nCOFFIN '+coffin.strikes+'/'+coffin.count:'')+(ultimateTime>0?'\n'+ultimate:'')+'\nASCENSION '+['DORMANT','AWAKENING','OVERDRIVE','GOD ASCENSION'][ascension]+'  •  SHATTERS '+shattered+(eventTime>0?'\n'+event+'  '+Math.ceil(eventTime)+'s':''):'YOU FELL\nWave '+wave+'  •  Kills '+kills+'\nPress R to restart';
  }
  return {update,reset,fireHit,windHit,cutHit,coffin,dispose(){coffin.dispose();vfx.dispose();window.removeEventListener('keydown',key);clearEffects();ringGeo.dispose();meteorGeo.dispose();disposed=true;enemies.forEach(removeVisual);mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();hud.remove();}};
}
