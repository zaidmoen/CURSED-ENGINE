import * as THREE from 'three';
import { AIR } from './air.js';

// Original procedural prison, using the singularity's atmospheric noise vocabulary.
export function createCoffin(scene,world){
 const group=new THREE.Group();scene.add(group);group.visible=false;
 const uniforms={uAge:{value:0},uReveal:{value:0},uFade:{value:1}};
 const geo=new THREE.BoxGeometry(1,1,1);
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.FrontSide,uniforms,
 vertexShader:'varying vec2 vUv; varying vec3 vP; void main(){vUv=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:AIR+`
 varying vec2 vUv;varying vec3 vP;uniform float uAge,uReveal,uFade;
 void main(){
 if(vP.y+.5>uReveal)discard;
 vec2 p=vUv;float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
 float n=aNoise3(vec3(p*5.,uAge*.38));float fine=aNoise3(vec3(p*vec2(19.,7.),uAge*.8));
 float veins=pow(max(0.,1.-abs(sin(p.x*32.+n*8.+p.y*9.-uAge*2.))),12.);
 float rim=exp(-edge*95.);float seam=exp(-abs(vP.y+.5-uReveal)*85.);
 vec3 c=vec3(.018,.006,.045)+vec3(.13,.025,.42)*n*n+vec3(.42,.08,1.7)*veins*fine;
 c+=vec3(1.1,.38,3.6)*(rim+seam*.8);
 gl_FragColor=vec4(c,uFade*(.77+.2*rim));
 }`});
 const wall=new THREE.Mesh(geo,mat);group.add(wall);wall.renderOrder=4;
 const bladeGeo=new THREE.CylinderGeometry(0,.075,1,5,1);
 const bladeMat=new THREE.MeshBasicMaterial({color:new THREE.Color(2.1,.65,5),transparent:true,opacity:.95,depthWrite:false,blending:THREE.AdditiveBlending});
 const blades=new THREE.InstancedMesh(bladeGeo,bladeMat,500);blades.frustumCulled=false;blades.renderOrder=6;group.add(blades);blades.count=0;
 const dummy=new THREE.Object3D(),up=new THREE.Vector3(0,1,0),dir=new THREE.Vector3(),a=new THREE.Vector3(),z=new THREE.Vector3();
 let targets=[],age=0,index=0,active=false,cx=0,cz=0,base=0,half=12,height=15;
 function begin(p,enemies){
 if(active)return false;
 cx=p.x;cz=p.z;half=18;targets=enemies.filter(e=>e.hp>0&&Math.abs(e.x-cx)<half-1&&Math.abs(e.z-cz)<half-1).slice(0,500).map((e,i)=>({e,angle:i*2.399963,hit:false}));
 if(!targets.length)return false;
 base=world.ground(cx,cz);for(const t of targets)base=Math.min(base,t.e.y);
 height=Math.max(15,...targets.map(t=>t.e.y-base+t.e.scale*2+3));
 group.position.set(cx,base,cz);wall.position.y=height/2;wall.scale.set(half*2,height,half*2);
 age=0;index=0;active=true;group.visible=true;uniforms.uReveal.value=0;uniforms.uFade.value=1;blades.count=0;return true;
 }
 function update(dt){
 if(!active)return;age+=dt;uniforms.uAge.value=age;uniforms.uReveal.value=Math.min(1,Math.max(0,(age-.4)/1.1));uniforms.uFade.value=1-Math.max(0,Math.min(1,(age-4.8)/.9));
 const due=Math.min(targets.length,Math.floor(Math.max(0,age-1.5)/3*targets.length));
 while(index<due){const t=targets[index++];t.hit=true;t.at=age;if(t.e.hp>0)t.e.hp=0;}
 let n=0;
 for(const t of targets){if(!t.hit)continue;const k=(age-t.at)/.42;if(k>=1)continue;
 const ex=t.e.x-cx,ez=t.e.z-cz,ey=t.e.y-base+t.e.scale*.95;
 const dx=Math.cos(t.angle),dz=Math.sin(t.angle),reach=half*1.65;
 a.set(ex+dx*reach,ey+3+Math.sin(t.angle*2)*2,ez+dz*reach);z.set(ex,ey,ez);
 const tip=a.clone().lerp(z,Math.min(1,k*4));dir.copy(tip).sub(a);const len=dir.length();if(len<.01)continue;
 dummy.position.copy(a).addScaledVector(dir,.5);dummy.quaternion.setFromUnitVectors(up,dir.normalize());dummy.scale.set(1-k*.7,len,1-k*.7);dummy.updateMatrix();blades.setMatrixAt(n++,dummy.matrix);
 }
 blades.count=n;blades.instanceMatrix.needsUpdate=true;
 if(age>=5.7)reset();
 }
 function holds(e){return active&&targets.some(t=>t.e===e&&!t.hit);}
 function reset(){active=false;targets=[];group.visible=false;blades.count=0;}
 return {begin,update,holds,reset,get active(){return active;},get count(){return targets.length;},get strikes(){return index;},dispose(){reset();group.removeFromParent();geo.dispose();mat.dispose();bladeGeo.dispose();bladeMat.dispose();blades.dispose();}};
}
