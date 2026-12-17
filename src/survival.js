import * as THREE from 'three';

// Optional survival prototype. All geometry is original and procedural.
export function createSurvival({ scene, world, walker, blast, hole, twister }) {
  const enemies = [], limit = 50;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({ roughness: 0.92 });
  const mesh = new THREE.InstancedMesh(geometry, material, limit * 8);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.count = 0;
  scene.add(mesh);
  const dummy = new THREE.Object3D(), color = new THREE.Color();
  const hud = document.createElement('div');
  Object.assign(hud.style, {position:'fixed', top:'24px', left:'24px', zIndex:'8', pointerEvents:'none', color:'#fff', background:'#10141ddd', padding:'14px 20px', border:'1px solid #65736a', font:'bold 15px system-ui', whiteSpace:'pre-line'});
  document.body.append(hud);
  let wave=0, health=100, kills=0, pending=0, delay=2, spawnDelay=0, age=0, lastBlast=false;
  const distance = (e,p) => Math.hypot(e.x-p.x,e.z-p.z);
  function reset() { enemies.length=0; mesh.count=0; wave=0; health=100; kills=0; pending=0; delay=2; spawnDelay=0; age=0; lastBlast=false; }
  function spawn() {
    const p=walker.feet, a=Math.random()*Math.PI*2, r=18+Math.random()*10;
    const type=wave%5===0 && pending===1?'titan':wave>1 && Math.random()<0.3?'runner':'walker';
    const x=p.x+Math.cos(a)*r,z=p.z+Math.sin(a)*r;
    enemies.push({x,z,y:world.ground(x,z),type,hp:type==='titan'?280:type==='runner'?55:90,speed:type==='runner'?4.3:type==='titan'?1.3:2.0,scale:type==='titan'?1.8:1, yaw:0, phase:Math.random()*6.28, slow:0, hit:0});
  }
  function area(p,r,damage,slow=0,push=0) {
    for(const e of enemies) {
      const d=distance(e,p); if(d>r || e.hp<=0) continue;
      e.hp-=damage; e.slow=Math.max(e.slow,slow);
      if(push && d>0.01) {e.x+=(e.x-p.x)/d*push; e.z+=(e.z-p.z)/d*push;}
    }
  }
  function fireHit(p,big) { area(p,2.5+big*4,55+big*90); }
  function windHit(g,dt) { area(g, g.wide*0.65, 22*dt,0,7*dt); }
  function cutHit({eye,n,e1,e2,theta,reach}) {
    for(const e of enemies) {
      const v=new THREE.Vector3(e.x-eye.x,e.y+0.9-eye.y,e.z-eye.z);
      if(v.length()>reach || Math.abs(v.dot(n))>0.9*e.scale) continue;
      const a=Math.atan2(v.dot(e2),v.dot(e1));
      if(a>=Math.min(0,theta)-0.08 && a<=Math.max(0,theta)+0.08) e.hp-=150;
    }
  }
  function draw() {
    let i=0;
    for(const e of enemies) {
      const s=e.scale, swing=Math.sin(age*e.speed*3+e.phase)*0.42, c=Math.cos(e.yaw), t=Math.sin(e.yaw);
      const part=(x,y,z,w,h,d,rx,shade)=>{
        dummy.position.set(e.x+(x*c+z*t)*s,e.y+y*s,e.z+(-x*t+z*c)*s);
        dummy.rotation.set(rx,e.yaw,0,'YXZ'); dummy.scale.set(w*s,h*s,d*s); dummy.updateMatrix();
        mesh.setMatrixAt(i,dummy.matrix); mesh.setColorAt(i++,color.set(shade));
      };
      const skin=e.slow>0?0x88c9dc:0x75836a, cloth=e.type==='titan'?0x383137:0x414a3c;
      part(0,1.12,0,.56,.7,.32,.1,cloth);
      part(0,1.68,.04,.34,.38,.32,.1,skin);
      part(-.38,1.13,.19,.18,.64,.18,-1.0+swing*.3,skin);
      part(.38,1.13,.19,.18,.64,.18,-1.0-swing*.3,skin);
      part(-.15,.38,0,.23,.72,.24,swing,cloth);
      part(.15,.38,0,.23,.72,.24,-swing,cloth);
      part(-.08,1.72,.207,.055,.045,.025,0,0xf0c454);
      part(.08,1.72,.207,.055,.045,.025,0,0xf0c454);
    }
    mesh.count=i; mesh.instanceMatrix.needsUpdate=true; if(mesh.instanceColor) mesh.instanceColor.needsUpdate=true;
  }
  function update(dt,cast) {
    if(dt>0 && health>0) {
      age+=dt;
      if(!enemies.length && !pending) {delay-=dt;if(delay<=0){wave++;pending=Math.min(limit,6+wave*4);delay=3;}}
      spawnDelay-=dt;
      if(pending && spawnDelay<=0 && enemies.length<limit){spawn();pending--;spawnDelay=.22;}
      if(cast?.pour==='frost' && cast.target) area(cast.target,cast.spread,45*dt,1.5);
      const boom=blast.phase==='boom';
      if(boom&&!lastBlast) area(blast.centre,22,220,0,3);
      lastBlast=boom;
      if(hole.phase==='open'||hole.phase==='shut') area(hole.centre,Math.max(2,hole.reach),70*dt,0,-9*dt);
      if(twister.phase==='live') area(twister.base,9,45*dt,0.5,-3*dt);
      const p=walker.feet;
      for(const e of enemies) {
        if(e.hp<=0) continue;
        e.slow=Math.max(0,e.slow-dt);e.hit=Math.max(0,e.hit-dt);
        const dx=p.x-e.x,dz=p.z-e.z,d=Math.hypot(dx,dz);
        e.yaw=Math.atan2(dx,dz);
        if(d>1.1*e.scale){const step=Math.min(d-.9,e.speed*dt*(e.slow>0?.3:1));e.x+=dx/d*step;e.z+=dz/d*step;}
        e.y=world.ground(e.x,e.z);
        if(d<1.6*e.scale && Math.abs(p.y-e.y)<2*e.scale && e.hit===0){health=Math.max(0,health-(e.type==='titan'?18:7));e.hit=1.1;}
      }
      for(let i=enemies.length-1;i>=0;i--) if(enemies[i].hp<=0){enemies.splice(i,1);kills++;}
    }
    draw();
    hud.textContent=health>0?'CURSED SURVIVAL\nWave '+wave+'  •  HP '+health+'  •  Kills '+kills+'\nRemaining '+(pending+enemies.length):'YOU FELL\nWave '+wave+'  •  Kills '+kills+'\nPress R to restart';
  }
  return {update,reset,fireHit,windHit,cutHit,dispose(){mesh.removeFromParent();mesh.dispose();geometry.dispose();material.dispose();hud.remove();}};
}
