import * as THREE from 'three';
import { createEclipse, ECLIPSE_DURATION, ECLIPSE_COOLDOWN } from './eclipse.js';
import { MAX_ALIVE, SPELL_POWER as P, ULTIMATE_LOCK, UPGRADE_CAP, wavePlan, chooseEnemy, enemyStats, ascensionFor, damageMultiplier, maxHealth, energyForKill, killScore } from './survival-balance.js';
import { ARCANA, createArcana } from './arcana.js';
import { createCursedVFX } from './cursed-vfx.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// Optional survival prototype. All geometry is original and procedural.
export function createSurvival({ scene, world, walker, blast, hole, twister, air, fx }) {
  const enemies = [], limit = MAX_ALIVE;
  const eclipse=createEclipse(scene,world,air,fx);
  let colossus=null, colossusHits=0;
  function setColossus(giant){colossus=giant;}
  const vfx=createCursedVFX(scene,(x,z)=>world.ground(x,z));
  const arcana=createArcana(scene,world,fx,vfx,()=>powerScale());
  const rigs = [], loader = new GLTFLoader();
  let disposed = false;
  for (const name of ['Zombie_Basic','Zombie_Chubby']) loader.load(import.meta.env.BASE_URL+'zombies/'+name+'.gltf', gltf => { if (!disposed) rigs.push(gltf); }, undefined, err => console.warn('Zombie rig unavailable',err));
  function attach(e) {
    if(e.visual || !rigs.length) return;
    const src=rigs[(e.type==='titan'||e.type==='brute')?rigs.length-1:0], inner=clone(src.scene), root=new THREE.Group();
    root.add(inner); inner.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(inner), h=bounds.max.y-bounds.min.y;
    if(Number.isFinite(h)&&h>0.01){inner.scale.multiplyScalar(1.8/h);inner.position.y-=bounds.min.y*1.8/h;}
    inner.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}});
    const mixer=new THREE.AnimationMixer(inner), actions=Object.fromEntries(src.animations.map(c=>[c.name,mixer.clipAction(c)]));
    e.visual={root,inner,mixer,actions,current:null};scene.add(root);
  }
  function removeVisual(e){const v=e.visual;if(!v)return;v.mixer.stopAllAction();v.mixer.uncacheRoot(v.inner);v.root.removeFromParent();e.visual=null;}
  function animate(e,dt){if(!e.near){removeVisual(e);return false;}attach(e);const v=e.visual;if(!v)return false;v.root.position.set(e.x,e.y,e.z);v.root.rotation.set(e.airborne?Math.sin(e.phase+e.y*.7)*.65:0,e.yaw,e.airborne?Math.cos(e.phase+e.y*.8)*.8:0,'YXZ');v.root.scale.setScalar(e.scale);const name=e.airborne?'Jump_Idle':e.stun>0?'HitReact':e.attackWindup>0||e.hit>.65?'Idle_Attack':e.moving<.15?'Idle':e.type==='runner'?'Run':'Walk';const next=v.actions[name];if(next&&v.current!==name){const prev=v.actions[v.current];next.reset().play();if(prev)next.crossFadeFrom(prev,.18,false);v.current=name;}v.mixer.update(dt*(e.slow>0?.3:1));return true;}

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
  let energy=0, ultimate='', ultimateTime=0, ultimateLock=0, request='', meteorClock=0, upgradeRequest='';
  function key(e){if(e.repeat||e.ctrlKey||e.altKey||e.metaKey||/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName||''))return;const k=e.code;if(k in ARCANA||['KeyZ','KeyX','KeyC','KeyV','KeyB'].includes(k)){request=k;e.preventDefault();}else if(['KeyJ','KeyK','KeyL'].includes(k)){upgradeRequest=k;e.preventDefault();}}
  window.addEventListener('keydown',key);
  function effect(p,r,color,life=.7){
    if(effects.length>=48)return;
    const m=visualMesh(ringGeo,color,.85);m.rotation.x=-Math.PI/2;
    m.position.set(p.x,p.y,p.z);scene.add(m);effects.push({m,r,life,max:life});
  }
  function clearEffects(){for(const e of effects){e.m.removeFromParent();if(e.bolt)e.m.geometry.dispose();e.m.material.dispose();}effects.length=0;for(const m of meteors){m.mesh.removeFromParent();m.mesh.material.dispose();}meteors.length=0;}
  function tickUltimate(dt){
    if(request in ARCANA){const spec=ARCANA[request];if(energy>=100&&ultimateLock<=0&&ultimateTime<=0&&!colossus?.automatic&&!eclipse.active&&arcana.begin(spec,walker.feet,walker.yaw)){energy=0;ultimate=spec.name;ultimateTime=spec.duration;ultimateLock=spec.lock;playerInvuln=Math.max(playerInvuln,spec.duration);}request='';}
    if(request==='KeyB'){if(energy>=100&&ultimateLock<=0&&ultimateTime<=0&&colossus?.beginUltimate(walker.feet,walker.yaw)){energy=0;ultimate='COLOSSUS';ultimateTime=5.2;ultimateLock=16;playerInvuln=Math.max(playerInvuln,4.2);colossusHits=0;}request='';}
    if(request==='KeyV'){if(energy>=100&&ultimateLock<=0&&ultimateTime<=0&&!colossus?.automatic&&!eclipse.active&&eclipse.begin(walker.feet,enemies)){energy=0;ultimate='ECLIPSE VERDICT';ultimateTime=ECLIPSE_DURATION;ultimateLock=ECLIPSE_COOLDOWN;playerInvuln=Math.max(playerInvuln,10.6);}request='';}
    if(request&&energy>=100&&ultimateTime<=0&&ultimateLock<=0&&!colossus?.automatic){
      energy=0;ultimateLock=ULTIMATE_LOCK;ultimate=request==='KeyZ'?'METEOR JUDGMENT':request==='KeyX'?'GRAVITY REVERSAL':'CHAIN JUDGMENT';ultimateTime=ultimate==='GRAVITY REVERSAL'?4:ultimate==='METEOR JUDGMENT'?5:1.5;meteorClock=0;
      const p=walker.feet;
      if(ultimate==='CHAIN JUDGMENT'){
        let last={x:p.x,y:p.y+1,z:p.z};const remaining=new Set(enemies.filter(e=>e.hp>0&&distance(e,p)<45));
        for(let i=0;i<P.chain.maxTargets&&remaining.size;i++){let target=null,best=Infinity;for(const e of remaining){const d=distance(e,last);if(d<best){best=d;target=e;}}if(best>18)break;remaining.delete(target);target.hp-=(P.chain.base+i*P.chain.increment)*powerScale();target.stun=1;target.vy=8;target.airborne=true;effect({x:target.x,y:target.y+1,z:target.z},2.5,0x88ccff,.6);bolt(last,target);last=target;}
      }
    }
    request='';
    ultimateLock=Math.max(0,ultimateLock-dt);
    if(ultimateTime>0){
      ultimateTime=Math.max(0,ultimateTime-dt);
      if(ultimate==='METEOR JUDGMENT'){meteorClock-=dt;if(meteorClock<=0){meteorClock=.22;const p=walker.feet,a=Math.random()*6.283,r=5+Math.random()*23,x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,y=world.ground(x,z);if(Number.isFinite(y)){const mesh=visualMesh(meteorGeo,0xff7733);mesh.scale.set(1.1,3.2,1.1);mesh.position.set(x+6,y+24,z);scene.add(mesh);meteors.push({x,y,z,t:.65,mesh});effect({x,y:y+.08,z},9,0xff5522,.65);}}}
    }
    for(let i=meteors.length-1;i>=0;i--){const m=meteors[i];m.t-=dt;const k=Math.max(0,m.t/.65);m.mesh.position.set(m.x+6*k,m.y+24*k*k,m.z);m.mesh.rotation.y+=dt*5;if(m.t<=0){m.mesh.removeFromParent();m.mesh.material.dispose();area(m,P.meteor.radius,P.meteor.damage,0,5);vfx.impact(m,9,0xff9944);effect({...m,y:m.y+.12},12,0xff5522);effect({...m,y:m.y+.2},7,0xffdd88,.35);meteors.splice(i,1);}}
    for(let i=effects.length-1;i>=0;i--){const e=effects[i];e.life-=dt;if(e.life<=0){e.m.removeFromParent();if(e.bolt)e.m.geometry.dispose();e.m.material.dispose();effects.splice(i,1);}else{if(!e.bolt)e.m.scale.setScalar(.2+e.r*(1-e.life/e.max));e.m.material.opacity=.65*e.life/e.max;}}
  }
  let event='', eventTime=0, nextEvent=45, ascension=0, shattered=0;
  let combo=0, comboTime=0, fusion='', fusionTime=0;
  let wave=0, health=100, kills=0, pending=0, delay=2, spawnDelay=0, age=0, lastBlast=false;
  let plan=wavePlan(1), skillPoints=0, score=0, playerInvuln=0, waveRewarded=true, growthBudget=25, peakCombo=0;
  const upgrades={power:0,vitality:0,focus:0};
  const powerScale=()=>damageMultiplier(upgrades.power,ascension);
  const hpMax=()=>maxHealth(upgrades.vitality);
  function spendUpgrade(){
    const k={KeyJ:'power',KeyK:'vitality',KeyL:'focus'}[upgradeRequest];upgradeRequest='';
    if(!k||skillPoints<=0||upgrades[k]>=UPGRADE_CAP)return;
    upgrades[k]++;skillPoints--;if(k==='vitality')health=Math.min(hpMax(),health+20);
  }
  const distance = (e,p) => Math.hypot(e.x-p.x,e.z-p.z);
  function reset() { arcana.reset();eclipse.reset();colossus?.clear();colossusHits=0;event='';eventTime=0;nextEvent=45;ascension=0;shattered=0;vfx.reset();clearEffects();energy=0;ultimate='';ultimateTime=0;request='';combo=0;comboTime=0;fusion='';fusionTime=0; enemies.forEach(removeVisual); enemies.length=0; mesh.count=0; wave=0; health=100; kills=0; pending=0; delay=2; spawnDelay=0; age=0; lastBlast=false;ultimateLock=0;upgradeRequest='';plan=wavePlan(1);skillPoints=score=playerInvuln=peakCombo=0;waveRewarded=true;growthBudget=25;upgrades.power=upgrades.vitality=upgrades.focus=0; }
  function spawn() {
    const p=walker.feet, type=chooseEnemy(wave,pending,plan.total,Math.random()), stats=enemyStats(type,wave);
    let chosen=null,fallback=null;
    for(let i=0;i<14;i++){
      const a=Math.random()*Math.PI*2,r=18+Math.random()*12;
      const x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r,y=world.ground(x,z);
      if(!Number.isFinite(y))continue;
      fallback={x,y,z};
      if(!Number.isFinite(world.water)||y>world.water+.15){chosen=fallback;break;}
    }
    const point=chosen??fallback;if(!point)return false;
    enemies.push({...point,type,hp:stats.hp,speed:stats.speed,scale:stats.scale,damage:stats.damage,
      attackDuration:stats.windup,attackCooldown:stats.cooldown,attackWindup:0,
      yaw:0,phase:Math.random()*6.28,slow:0,vx:0,vy:0,vz:0,airborne:false,captured:false,stun:0,hit:0,stride:0,moving:0});
    return true;
  }
  function area(p,r,damage,slow=0,push=0) {
    for(const e of enemies) {
      const d=distance(e,p); if(d>r || e.hp<=0) continue;
      if(push>=3&&e.slow>0&&damage>=100){e.hp-=90*powerScale();shattered++;} e.hp-=damage*powerScale(); e.slow=Math.max(e.slow,slow);
      if(push && d>0.01) {e.vx+=(e.x-p.x)/d*push*5; e.vz+=(e.z-p.z)/d*push*5; if(push>1){e.vy=Math.max(e.vy,push*2);e.airborne=true;} } if(damage>=20)e.stun=.35;
    }
  }
  // Damage is triggered by the real staff impact, not an independent timer.
  function colossusHit({point,start,forward,ultimate:powered}){
    if(health<=0)return;
    const ax=start.x,az=start.z,dx=point.x-ax,dz=point.z-az,len2=dx*dx+dz*dz;
    let hits=0;
    for(const e of enemies){
      if(e.hp<=0||e.colossusDeath>0)continue;
      const x=e.x-point.x,z=e.z-point.z,dist=Math.hypot(x,z);
      const t=len2>1e-6?THREE.MathUtils.clamp(((e.x-ax)*dx+(e.z-az)*dz)/len2,0,1):0;
      const staffDist=Math.hypot(e.x-ax-t*dx,e.z-az-t*dz);
      const along=x*forward.x+z*forward.z,across=Math.abs(x*forward.z-z*forward.x);
      const radius=powered?24:15;
      const corridor=powered?7:4.5;
      const gash=along>=0&&along<=30&&across<corridor;
      if(dist>radius&&staffDist>corridor&&!gash)continue;
      const power=powered?1:.55;
      const damage=Math.max(dist<=radius?900*(1-.65*dist/radius):0,staffDist<=corridor?620:0,gash?510:0)*power*powerScale();
      const away=dist>.01?1/dist:0;
      e.vx=(dist>.01?x*away:forward.x)*18;e.vz=(dist>.01?z*away:forward.z)*18;
      e.vy=12+8*(1-Math.min(1,dist/radius));e.airborne=true;e.stun=1.1;e.attackWindup=0;
      if(damage>=e.hp){e.hp=1;e.colossusDeath=.52;}else e.hp-=damage;
      hits++;
    }
    if(powered)colossusHits=hits;
  }
  function fireHit(p,big) { area(p,P.fire.radius+big*P.fire.chargeRadius,P.fire.base+big*P.fire.charge,0,2+big*2); if(twister.phase==='live'&&distance(p,twister.base)<15){fusion='INFERNO VORTEX';fusionTime=5;} }
  function windHit(g,dt) { area(g, g.wide*0.65, P.wind.dps*dt,0,P.wind.push*dt); }
  function cutHit({eye,n,e1,e2,theta,reach}) {
    for(const e of enemies) {
      const v=new THREE.Vector3(e.x-eye.x,e.y+0.9-eye.y,e.z-eye.z);
      if(v.length()>reach || Math.abs(v.dot(n))>0.9*e.scale) continue;
      const a=Math.atan2(v.dot(e2),v.dot(e1));
      if(a>=Math.min(0,theta)-0.08 && a<=Math.max(0,theta)+0.08) {e.hp-=P.cleave.damage*powerScale();e.stun=.5;}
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
      const skin=e.slow>0?0x88c9dc:e.type==='runner'?0x938d72:0x75836a, cloth=e.type==='titan'?0x383137:e.type==='brute'?0x59434a:e.type==='runner'?0x534138:0x414a3c;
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
      spendUpgrade();playerInvuln=Math.max(0,playerInvuln-dt);tickUltimate(dt);eclipse.update(dt,enemies);arcana.update(dt,enemies);age+=dt;ascension=ascensionFor(kills);eventTime=Math.max(0,eventTime-dt);if(eventTime===0&&age>=nextEvent){event=['BLOOD MOON','GRAVITY STORM','CURSED SURGE'][Math.floor(Math.random()*3)];eventTime=18;nextEvent=age+55;}if(eventTime>0&&event==='CURSED SURGE'&&ultimateLock<=0)energy=Math.min(100,energy+dt*4);comboTime-=dt;if(comboTime<=0)combo=0;fusionTime=Math.max(0,fusionTime-dt);
      if(!enemies.length && !pending) {
        if(!waveRewarded){waveRewarded=true;skillPoints+=wave%5===0?2:1;score+=wave*100;health=Math.min(hpMax(),health+hpMax()*plan.recover);delay=plan.breakSeconds;}
        delay-=dt;if(delay<=0){wave++;plan=wavePlan(wave);pending=plan.total;waveRewarded=false;growthBudget=25+upgrades.vitality*2;spawnDelay=0;}
      }
      spawnDelay-=dt;
      if(pending && spawnDelay<=0 && enemies.length<plan.alive){const batch=Math.min(plan.batch,pending,plan.alive-enemies.length);for(let j=0;j<batch;j++){if(spawn())pending--;else break;}spawnDelay=plan.interval;}
      if(cast?.pour==='frost' && cast.target){area(cast.target,cast.spread,P.frost.dps*dt,P.frost.slow);if(twister.phase==='live'&&distance(cast.target,twister.base)<15){fusion='ABSOLUTE ZERO';fusionTime=5;}}
      if(cast?.pour==='growth'&&cast.target&&distance(cast.target,walker.feet)<cast.spread&&growthBudget>0){const heal=Math.min(8*dt,growthBudget,hpMax()-health);health+=heal;growthBudget-=heal;}
      const boom=blast.phase==='boom';
      if(boom&&!lastBlast){vfx.solar(blast.centre);const collapse=hole.phase==='open'||hole.phase==='shut'||hole.phase==='burst';area(blast.centre,collapse?P.explosion.fusionRadius:P.explosion.radius,collapse?P.explosion.fusionDamage:P.explosion.damage,0,collapse?7:3);if(collapse){fusion='VOID COLLAPSE';fusionTime=5;area(hole.centre,25,300,0,6);}}
      lastBlast=boom;
      for(const e of enemies){
        if(e.colossusDeath>0){e.colossusDeath-=dt;if(e.colossusDeath<=0){e.hp=0;continue;}}
        e.captured=false;
        if(eclipse.holds(e)||arcana.holds(e))continue;
        if(eventTime>0&&event==='GRAVITY STORM'&&Math.sin(age*2+e.phase)>.85){e.vy+=12*dt;e.airborne=true;}
        if(ultimate==='GRAVITY REVERSAL'&&ultimateTime>0&&distance(e,walker.feet)<35){e.gravityUlt=true;e.captured=true;e.airborne=true;e.vy+=24*dt;e.vy=Math.min(e.vy,10);e.stun=.5;e.hp-=25*powerScale()*dt;}
        else if(e.gravityUlt){e.gravityUlt=false;e.airborne=true;e.vy=-20;e.hp-=70*powerScale();e.stun=.65;}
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
          e.hp-=dt*powerScale()*(singular?P.singularity.dps:fusionTime>0&&fusion==='INFERNO VORTEX'?P.tornado.fireDps:fusionTime>0&&fusion==='ABSOLUTE ZERO'?P.tornado.frostDps:P.tornado.dps);if(tornado&&fusionTime>0&&fusion==='ABSOLUTE ZERO')e.slow=2;
          if(singular&&Math.hypot(dx,dz,e.y-c.y)<Math.max(.65,hole.radius*.55))e.hp-=P.singularity.core*dt*powerScale();
        }
      }
      const p=walker.feet;
      const cells=new Map(), cellSize=3;
      for(const e of enemies){const k=Math.floor(e.x/cellSize)+','+Math.floor(e.z/cellSize);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(e);}
      const nearest=enemies.filter(e=>e.hp>0).sort((a,b)=>distance(a,p)-distance(b,p)).slice(0,40);const near=new Set(nearest);for(const e of enemies)e.near=near.has(e);
      for(const e of enemies) {
        if(e.hp<=0) continue;
        if(eclipse.holds(e)||arcana.holds(e))continue;
        e.stun=Math.max(0,e.stun-dt);e.hit=Math.max(0,e.hit-dt);
        if(e.stun>0)e.attackWindup=0;
        if(e.airborne||e.captured||Math.hypot(e.vx,e.vz)>.25){
          e.attackWindup=0;const drag=Math.exp(-dt*(e.captured?1.7:3));e.vx*=drag;e.vz*=drag;
          e.vy=THREE.MathUtils.clamp(e.vy*Math.exp(-dt*(e.captured?1.8:.15))-(e.captured?0:18*dt),-28,18);
          e.x+=THREE.MathUtils.clamp(e.vx,-22,22)*dt;e.z+=THREE.MathUtils.clamp(e.vz,-22,22)*dt;e.y+=e.vy*dt;
          const floor=world.ground(e.x,e.z);
          if(Number.isFinite(floor)&&e.y<=floor){if(e.airborne&&!e.captured&&e.vy< -5){e.hp-=Math.min(100,-e.vy*4);e.stun=.65;}e.y=floor;e.vy=0;e.airborne=e.captured;}
          e.yaw+=dt*(e.captured?5:2);e.moving=0;continue;
        }
        e.slow=Math.max(0,e.slow-dt);
        const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
        e.yaw=Math.atan2(dx,dz);
        let vx=0,vz=0;
        if(d>1.1*e.scale && e.stun<=0 && e.attackWindup<=0){const speed=e.speed*(e.slow>0?.3:1)*(eventTime>0&&event==='BLOOD MOON'?1.35:1);vx=dx/d*speed;vz=dz/d*speed;}
        // Bounded local separation keeps the horde from occupying one point.
        for(let ix=-1;ix<=1;ix++)for(let iz=-1;iz<=1;iz++){
          const nearby=cells.get((Math.floor(e.x/cellSize)+ix)+','+(Math.floor(e.z/cellSize)+iz));if(!nearby)continue;
          const n=Math.min(18,nearby.length),offset=Math.floor(e.phase*13)%nearby.length;
          for(let j=0;j<n;j++){const other=nearby[(j+offset)%nearby.length];if(other===e||other.hp<=0)continue;const sx=e.x-other.x,sz=e.z-other.z,sd=Math.hypot(sx,sz),gap=.65*(e.scale+other.scale);if(sd>0.001&&sd<gap){const force=(1-sd/gap)*2.8;vx+=sx/sd*force;vz+=sz/sd*force;}}
        }
        const speed=Math.hypot(vx,vz),cap=e.speed*1.2;
        if(speed>cap){vx*=cap/speed;vz*=cap/speed;}
        const nx=e.x+vx*dt,nz=e.z+vz*dt;
        const ground=world.ground(nx,nz);
        if(Number.isFinite(ground)&&Math.abs(ground-e.y)<1.2){e.x=nx;e.z=nz;}
        e.moving=THREE.MathUtils.damp(e.moving,Math.min(1,speed/e.speed),8,dt);
        e.stride+=dt*speed*3.4;
        e.y=world.ground(e.x,e.z);
        const inReach=d<1.6*e.scale&&Math.abs(p.y-e.y)<2*e.scale;
        if(e.attackWindup>0){e.attackWindup-=dt;if(e.attackWindup<=0){e.attackWindup=0;e.hit=e.attackCooldown;if(inReach&&e.stun<=0&&playerInvuln<=0){health=Math.max(0,health-e.damage);playerInvuln=.45;}}}else if(e.stun<=0&&inReach&&e.hit<=0){e.attackWindup=e.attackDuration;}
      }
      for(let i=enemies.length-1;i>=0;i--) if(enemies[i].hp<=0){const e=enemies[i];removeVisual(e);enemies.splice(i,1);kills++;combo++;peakCombo=Math.max(peakCombo,combo);score+=killScore(e.type,combo);energy=Math.min(100,energy+energyForKill(wave,upgrades.focus,e.type,ultimateLock>0));comboTime=5;}
    }
    if(health<=0){if(arcana.active)arcana.reset();if(eclipse.active)eclipse.reset();if(colossus?.automatic)colossus.clear();}
    vfx.update(Math.max(0,dt));draw(health>0?dt:0);
    const phase=waveRewarded?'NEXT WAVE IN '+Math.ceil(Math.max(0,delay))+'s':'HORDE '+enemies.length+' / '+plan.alive;
    hud.textContent=health>0?'CURSED SURVIVAL\nWave '+wave+'  •  HP '+Math.ceil(health)+'/'+hpMax()+'  •  Kills '+kills+'\n'+phase+'  •  Remaining '+(pending+enemies.length)+'\nSCORE '+score.toLocaleString()+'  •  COMBO × '+combo+(fusionTime>0?'\n'+fusion:'')+'\nULTIMATE '+Math.floor(energy)+'% '+(ultimateLock>0?' • LOCK '+Math.ceil(ultimateLock)+'s':'')+'\n[Z] Meteor  [X] Gravity  [C] Chain  [V] Eclipse  [B] Colossus\n[Q] Rift  [E] Orbit  [T] Starfall  [Y] Void\n[U] Runes  [I] Storm  [O] Gravity'+(arcana.active?'\n'+arcana.name+' · '+arcana.remaining.toFixed(1)+'s | HITS '+arcana.strikes:'')+(eclipse.active?'\n'+eclipse.phase+' · '+eclipse.remaining.toFixed(1)+'s  |  HITS '+eclipse.strikes+'/'+eclipse.count:'')+(colossus?.automatic?'\nCOLOSSUS · '+colossus.phase.toUpperCase()+'  |  HITS '+colossusHits:'')+(ultimateTime>0?'\n'+ultimate:'')+'\n'+['DORMANT','AWAKENING','OVERDRIVE','GOD ASCENSION'][ascension]+'  •  SHATTERS '+shattered+'\nSKILL POINTS '+skillPoints+'\n[J] Power '+upgrades.power+'  [K] Vitality '+upgrades.vitality+'  [L] Focus '+upgrades.focus+(eventTime>0?'\n'+event+'  '+Math.ceil(eventTime)+'s':''):'YOU FELL\nWave '+wave+'  •  Kills '+kills+'\nScore '+score.toLocaleString()+'  •  Best combo '+peakCombo+'\nPress R to restart';
  }
  return {update,reset,fireHit,windHit,cutHit,colossusHit,setColossus,eclipse,get cinematic(){return arcana.active?arcana:eclipse;},dispose(){arcana.dispose();eclipse.dispose();vfx.dispose();window.removeEventListener('keydown',key);clearEffects();ringGeo.dispose();meteorGeo.dispose();disposed=true;enemies.forEach(removeVisual);mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();hud.remove();}};
}
