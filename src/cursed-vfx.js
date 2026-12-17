import * as THREE from 'three';
export function createCursedVFX(scene, ground) {
  const capacity=1024, particles=[], free=[];
  const geo=new THREE.IcosahedronGeometry(1,0), mat=new THREE.MeshBasicMaterial({color:0xffffff});
  const mesh=new THREE.InstancedMesh(geo,mat,capacity);mesh.count=0;mesh.frustumCulled=false;scene.add(mesh);
  const bursts=[], ringGeo=new THREE.RingGeometry(.72,1,96), columnGeo=new THREE.CylinderGeometry(.15,1,1,32,1,true);
  const shader=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,uniforms:{t:{value:0},alpha:{value:1},tint:{value:new THREE.Color(0xffaa44)}},vertexShader:'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec2 vUv; uniform float t; uniform float alpha; uniform vec3 tint; void main(){float n=.65+.35*sin(vUv.x*48.+sin(vUv.y*32.-t*12.)*2.);float edge=sin(clamp(vUv.y,0.,1.)*3.14159);gl_FragColor=vec4(tint*(1.5+n),alpha*n*(.25+.75*edge));}'});
  function layer(p,delay,duration,r,color,column=false){
    if(bursts.length>=48)return;
    const m=new THREE.Mesh(column?columnGeo:ringGeo,shader.clone());m.material.uniforms.tint.value.set(color);m.position.set(p.x,p.y+.12,p.z);if(!column)m.rotation.x=-Math.PI/2;m.visible=false;scene.add(m);bursts.push({m,age:-delay,duration,r,column});
  }
  function solar(p){
    impact(p,16,0xffbb55);
    layer(p,0,.32,20,0xffffff);layer(p,.07,.65,34,0xffad32);layer(p,.19,1.05,48,0xff5511);layer(p,.04,.65,13,0xffdd88,true);layer(p,.15,.9,8,0xff6611,true);
  }
  function clearBursts(){for(const b of bursts){b.m.removeFromParent();b.m.material.dispose();}bursts.length=0;}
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
    for(let i=bursts.length-1;i>=0;i--){const b=bursts[i];b.age+=dt;if(b.age<0)continue;const t=b.age/b.duration;if(t>=1){b.m.removeFromParent();b.m.material.dispose();bursts.splice(i,1);continue;}b.m.visible=true;const k=1-Math.pow(1-t,3);if(b.column){b.m.scale.set(b.r*(.2+.8*k),b.r*2*k+.1,b.r*(.2+.8*k));}else b.m.scale.setScalar(.3+b.r*k);b.m.material.uniforms.t.value=b.age;b.m.material.uniforms.alpha.value=Math.min(1,t*20)*Math.pow(1-t,1.4);}

    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=dt;if(p.life<=0){free.push(p);particles[i]=particles[particles.length-1];particles.pop();continue;}
      p.vy-=18*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;const y=ground(p.x,p.z);if(Number.isFinite(y)&&p.y<y){p.y=y;p.vy=Math.abs(p.vy)*.25;p.vx*=.6;p.vz*=.6;}
      const fade=p.life/p.max;dummy.position.set(p.x,p.y,p.z);dummy.rotation.set(p.life*p.spin,p.life*3,0);dummy.scale.setScalar(p.size*Math.sqrt(fade));dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,tint.set(p.color).multiplyScalar(.35+.65*fade));
    }
    mesh.count=particles.length;mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  }
  function reset(){clearBursts();free.push(...particles);particles.length=0;mesh.count=0;}
  return {impact,solar,update,reset,dispose(){reset();ringGeo.dispose();columnGeo.dispose();shader.dispose();mesh.removeFromParent();mesh.dispose();geo.dispose();mat.dispose();}};
}
