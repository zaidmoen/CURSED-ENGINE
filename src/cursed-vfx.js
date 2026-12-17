import * as THREE from 'three';
export function createCursedVFX(scene, ground) {
  const capacity=1024, particles=[], free=[];
  const geo=new THREE.IcosahedronGeometry(1,0), mat=new THREE.MeshBasicMaterial({color:0xffffff});
  const mesh=new THREE.InstancedMesh(geo,mat,capacity);mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);
  const dummy=new THREE.Object3D(), tint=new THREE.Color();
  for(let i=0;i<capacity;i++)free.push({});
  function impact(p,r=8,color=0xff7733){
    for(let i=0;i<64&&free.length;i++){
      const q=free.pop(),a=Math.random()*Math.PI*2,v=(.3+Math.random()*.7)*r*2;
      Object.assign(q,{x:p.x,y:p.y+.3,z:p.z,vx:Math.cos(a)*v,vy:2+Math.random()*r,vz:Math.sin(a)*v,life:.35+Math.random()*.8,size:.07+Math.random()*.25,color,spin:Math.random()*8});
      q.max=q.life;particles.push(q);
    }
  }
  function update(dt){
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;if(p.life<=0){free.push(p);particles[i]=particles[particles.length-1];particles.pop();continue;}
      p.vy-=18*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;const y=ground(p.x,p.z);if(Number.isFinite(y)&&p.y<y){p.y=y;p.vy=Math.abs(p.vy)*.25;p.vx*=.6;p.vz*=.6;}
      const fade=p.life/p.max;dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.life*p.spin,p.life*3,0);dummy.scale.setScalar(p.size*Math.sqrt(fade));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,tint.set(p.color).multiplyScalar(.35+.65*fade));
    }
    mesh.count=particles.length;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  function reset(){free.push(...particles);particles.length=0;mesh.count=0;}
  return {impact,update,reset,dispose(){reset();mesh.removeFromParent();mesh.dispose();geo.dispose();mat.dispose();}};
}
