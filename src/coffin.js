import * as THREE from 'three';
import { AIR } from './air.js';

const CAPACITY = 500, HALF = 18, STRIKE_START = 1.75, STRIKE_END = 4.55, FLIGHT = .24, END = 5.7;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => { v = clamp(v); return v*v*(3-2*v); };

// A solid-looking void prison, readable from BOTH inside and outside.
// Walls have a dark storm volume, moving violet filaments and white-hot structural seams.
export function createCoffin(scene, world) {
  const group = new THREE.Group();
  scene.add(group); group.visible = false;
  const own = {
    uAge: { value: 0 }, uReveal: { value: 0 }, uFade: { value: 1 },
    uPulse: { value: 0 }, uRoof: { value: 0 }
  };
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const makePanel = roof => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true,
    depthWrite: false, toneMapped: false,
    uniforms: { ...own, uRoof: { value: roof ? 1 : 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
    `,
    fragmentShader: AIR + /* glsl */ `
      varying vec2 vUv;
      uniform float uAge, uReveal, uFade, uPulse, uRoof;
      void main() {
        vec2 p = vUv;
        if (uRoof < .5 && p.y > uReveal) discard;
        float edgeX = min(p.x, 1.-p.x), edgeY = min(p.y,1.-p.y);
        float edge = min(edgeX, edgeY);
        float t = uAge;
        float cloud = .56*aNoise3(vec3(p*vec2(5.,3.),t*.33))
                    + .29*aNoise3(vec3(p*vec2(12.,7.),-t*.44))
                    + .15*aNoise3(vec3(p*vec2(25.,14.),t*.71));
        float stream = aNoise3(vec3(p*vec2(24.,3.)+vec2(cloud*3.,-t*.55),t*.24));
        float veins = pow(max(0.,1.-abs(sin(p.x*39.+p.y*13.+cloud*13.-t*2.))),11.);
        float arc = pow(max(0.,1.-abs(sin(p.y*25.-p.x*17.+cloud*15.+t*2.5))),20.)*smoothstep(.33,.73,stream);
        float rib = exp(-abs(fract(p.x*8.)-.5)*55.);
        float band = exp(-abs(p.y-.12)*54.) + exp(-abs(p.y-.88)*54.);
        float front = (1.-step(.5,uRoof))*exp(-abs(p.y-uReveal)*42.);
        float rim = exp(-edge*52.), core = exp(-edge*225.);
        float glare = rim*.75 + front*1.5 + rib*.32 + band*.44;
        vec3 col = mix(vec3(.035,.008,.085),vec3(.25,.035,.65),smoothstep(.15,.8,cloud));
        col += vec3(.55,.035,1.45)*stream*stream;
        col += vec3(1.1,.12,3.0)*(veins*.62+arc*.8);
        col += vec3(.95,.22,2.6)*(glare+uPulse*.2);
        col += vec3(2.8,1.7,4.8)*core;
        // Back faces are seen from inside. Outside faces allow the trapped crowd to remain visible.
        float alpha = (gl_FrontFacing ? .46 : .79) + .14*cloud + .13*rim;
        if (uRoof > .5) alpha *= .64*smoothstep(.88,1.,uReveal);
        gl_FragColor = vec4(col, min(.96,alpha)*uFade);
      }
    `
  });
  const wallMat = makePanel(false), roofMat = makePanel(true);
  const walls = Array.from({length:4}, (_,i) => {
    const m = new THREE.Mesh(panelGeo, wallMat);
    m.rotation.y = i*Math.PI/2;
    m.renderOrder = 10; m.frustumCulled = false; group.add(m);
    return m;
  });
  const roof = new THREE.Mesh(panelGeo,roofMat);
  roof.rotation.x = -Math.PI/2; roof.renderOrder = 10; roof.frustumCulled = false; group.add(roof);

  // Actual 3D beams rather than relying on an almost invisible shader outline.
  const beamGeo = new THREE.BoxGeometry(1,1,1);
  const coreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.9,.55,3.8), transparent: true, depthWrite: false, toneMapped: false
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(.95,.08,2.4), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, opacity: .24
  });
  const beam = () => {
    const core = new THREE.Mesh(beamGeo,coreMat), halo = new THREE.Mesh(beamGeo,haloMat);
    core.renderOrder = 12; halo.renderOrder = 11;
    group.add(core,halo); return {core,halo};
  };
  const columns = Array.from({length:4},beam), rails = Array.from({length:4},beam);
  const floorBeam = {core:new THREE.Object3D(),halo:new THREE.Object3D()};
  const corners = [[-HALF,-HALF],[HALF,-HALF],[HALF,HALF],[-HALF,HALF]];
  const dummy = new THREE.Object3D(), up = new THREE.Vector3(0,1,0);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), delta = new THREE.Vector3();
  const setBeam = (b,a,z,w) => {
    delta.subVectors(z,a); const l = delta.length();
    b.core.position.copy(a).addScaledVector(delta,.5);
    b.core.quaternion.setFromUnitVectors(up,delta.normalize());
    b.core.scale.set(w,Math.max(.01,l),w);
    b.halo.position.copy(b.core.position); b.halo.quaternion.copy(b.core.quaternion);
    b.halo.scale.set(w*3.2,Math.max(.01,l),w*3.2);
  };

  // A long tapered energy blade with a bright core and a larger violet sheath.
  const bladeGeo = new THREE.CylinderGeometry(0,1,1,4,1);
  const bladeCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.5,2.2,5),transparent:true,depthWrite:false,toneMapped:false,
    blending:THREE.AdditiveBlending
  });
  const bladeHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.7,.12,4.8),transparent:true,opacity:.65,depthWrite:false,toneMapped:false,
    blending:THREE.AdditiveBlending
  });
  const flashGeo = new THREE.SphereGeometry(1,8,5);
  const ringGeo = new THREE.TorusGeometry(1,.055,5,24);
  const flashMat = new THREE.MeshBasicMaterial({
    color:new THREE.Color(3.2,1.5,5),transparent:true,depthWrite:false,toneMapped:false,
    blending:THREE.AdditiveBlending
  });
  function pool(geo,mat,capacity,order) {
    const m = new THREE.InstancedMesh(geo,mat,capacity);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled=false;
    m.renderOrder=order; m.count=0; group.add(m); return m;
  }
  const floorCore = pool(beamGeo,coreMat,48,12), floorHalo = pool(beamGeo,haloMat,48,11);
  const blades = pool(bladeGeo,bladeCoreMat,CAPACITY,15);
  const halos = pool(bladeGeo,bladeHaloMat,CAPACITY,14);
  const flashes = pool(flashGeo,flashMat,CAPACITY,16);
  const rings = pool(ringGeo,flashMat,CAPACITY,16);
  const sparks = pool(bladeGeo,bladeCoreMat,CAPACITY*4,16);
  const pools = [blades,halos,flashes,rings,sparks];
  let targets=[], held=new Set(), age=0, index=0, active=false, cx=0,cz=0,base=0,height=15;
  const floorPoints = [];
  function begin(p,enemies) {
    if(active)return false;
    cx=p.x; cz=p.z;
    const caught=enemies.filter(e=>e.hp>0&&Math.abs(e.x-cx)<HALF-1&&Math.abs(e.z-cz)<HALF-1).slice(0,CAPACITY);
    if(!caught.length)return false;
    base=world.ground(cx,cz); if(!Number.isFinite(base))base=p.y;
    let top=base;
    floorPoints.length=0;
    for(let i=0;i<4;i++) {
      const a=corners[i], b=corners[(i+1)%4];
      for(let j=0;j<=12;j++) {
        const x=a[0]+(b[0]-a[0])*j/12, z=a[1]+(b[1]-a[1])*j/12;
        const g=world.ground(cx+x,cz+z), y=Number.isFinite(g)?g:base;
        floorPoints.push(new THREE.Vector3(x,y+.22,z));
        base=Math.min(base,y);top=Math.max(top,y);
      }
    }
    for(const e of caught) {base=Math.min(base,e.y);top=Math.max(top,e.y+e.scale*2);}
    base-=.45; height=Math.max(18,top-base+12);
    group.position.set(cx,base,cz);
    walls.forEach((m,i)=>{
      const a=i*Math.PI/2; m.position.set(Math.sin(a)*HALF,height/2,Math.cos(a)*HALF);
      m.scale.set(HALF*2,height,1);
    });
    roof.position.set(0,height,0);roof.scale.set(HALF*2,HALF*2,1);
    floorPoints.forEach(v=>v.y-=base);
    for(let i=0;i<4;i++)for(let j=0;j<12;j++) {
      setBeam(floorBeam,floorPoints[i*13+j],floorPoints[i*13+j+1],.18);
      floorBeam.core.updateMatrix();floorBeam.halo.updateMatrix();
      floorCore.setMatrixAt(i*12+j,floorBeam.core.matrix);floorHalo.setMatrixAt(i*12+j,floorBeam.halo.matrix);
    }
    floorCore.count=floorHalo.count=48;floorCore.instanceMatrix.needsUpdate=floorHalo.instanceMatrix.needsUpdate=true;
    targets=caught.map((e,i)=>{
      const angle=i*2.399963, dx=Math.cos(angle), dz=Math.sin(angle);
      const x=e.x-cx,z=e.z-cz;
      // Trace backwards from the enemy until the ray reaches a wall.
      const tx=Math.abs(dx)<1e-6?Infinity:((dx>0?-HALF:HALF)-x)/-dx;
      const tz=Math.abs(dz)<1e-6?Infinity:((dz>0?-HALF:HALF)-z)/-dz;
      const reach=Math.min(tx,tz);
      const y=e.y-base+e.scale;
      return {e,angle,hit:false,
        at:STRIKE_START+(STRIKE_END-STRIKE_START)*(caught.length===1?0:i/(caught.length-1)),
        origin:new THREE.Vector3(x-dx*reach,Math.min(height-.4,y+2.5+2*Math.sin(angle*1.7)**2),z-dz*reach),
        end:new THREE.Vector3(x,y,z)};
    });
    held=new Set(caught);age=0;index=0;active=true;group.visible=true;
    own.uAge.value=0;own.uReveal.value=0;own.uFade.value=1;own.uPulse.value=0;
    coreMat.opacity=0;haloMat.opacity=0;roof.visible=false;
    pools.forEach(m=>m.count=0);
    return true;
  }
  const tip=new THREE.Vector3(), tail=new THREE.Vector3(), direction=new THREE.Vector3();
  function bladeAt(mesh,n,a,b,width) {
    direction.subVectors(b,a); const l=direction.length();
    if(l<.001)return;
    dummy.position.copy(a).addScaledVector(direction,.5);
    dummy.quaternion.setFromUnitVectors(up,direction.normalize());
    dummy.scale.set(width,l,width);
    dummy.updateMatrix();mesh.setMatrixAt(n,dummy.matrix);
  }
  function update(dt) {
    if(!active)return;
    age+=Math.max(0,dt);
    const reveal=smooth((age-.15)/1.12), fade=1-smooth((age-4.95)/.75);
    own.uAge.value=age;own.uReveal.value=reveal;own.uFade.value=fade;
    coreMat.opacity=fade*smooth(age/.18);haloMat.opacity=.3*coreMat.opacity;
    roof.visible=reveal>.88;
    for(let i=0;i<4;i++) {
      const [x,z]=corners[i], [nx,nz]=corners[(i+1)%4];
      setBeam(columns[i],from.set(x,0,z),to.set(x,height*reveal,z),.23);
      setBeam(rails[i],from.set(x,height*reveal,z),to.set(nx,height*reveal,nz),.24);
    }
    let flying=0,impacts=0,particles=0,newHits=0;
    for(const t of targets) {
      const k=age-t.at;
      if(k < -FLIGHT)continue;
      if(!t.hit && k>=0) {
        t.hit=true;held.delete(t.e);index++;newHits++;
        t.e.hp=0;
      }
      if(k<.09) {
        const progress=clamp(1+k/FLIGHT);
        tip.copy(t.origin).lerp(t.end,progress);
        tail.copy(t.origin).lerp(t.end,Math.max(0,progress-.48));
        if(tip.distanceToSquared(tail)>.0001) {
          const w=.16*(1-.6*smooth(k/.09));
          bladeAt(blades,flying,tail,tip,w);bladeAt(halos,flying,tail,tip,w*2.8);flying++;
        }
      }
      if(k>=0&&k<.48) {
        const q=k/.48, s=(1-q)*(1-q), radius=.35+2.5*q;
        dummy.position.copy(t.end);dummy.quaternion.identity();dummy.scale.setScalar(.15+1.0*s);
        dummy.updateMatrix();flashes.setMatrixAt(impacts,dummy.matrix);
        dummy.rotation.set(t.angle*.7,t.angle,0);dummy.scale.set(radius,radius,Math.max(.02,s));
        dummy.updateMatrix();rings.setMatrixAt(impacts,dummy.matrix);impacts++;
        for(let j=0;j<4;j++) {
          const a=t.angle+j*1.570796, r=.2+q*3;
          tail.copy(t.end).add(from.set(Math.cos(a)*r, q*1.9, Math.sin(a)*r));
          tip.copy(tail).add(to.set(Math.cos(a)*(.3+s),.5*s,Math.sin(a)*(.3+s)));
          bladeAt(sparks,particles++,tail,tip,.07*s+.01);
        }
      }
    }
    own.uPulse.value=Math.min(1,own.uPulse.value*Math.exp(-dt*9)+newHits*.12);
    blades.count=halos.count=flying;flashes.count=rings.count=impacts;sparks.count=particles;
    pools.forEach(m=>m.instanceMatrix.needsUpdate=true);
    if(age>=END)reset();
  }
  function holds(e){return active&&held.has(e);}
  function reset(){active=false;targets=[];held.clear();group.visible=false;pools.forEach(m=>m.count=0);}
  return {begin,update,holds,reset,get active(){return active;},get count(){return targets.length;},get strikes(){return index;},
    dispose(){
      reset();group.removeFromParent();
      [panelGeo,beamGeo,bladeGeo,flashGeo,ringGeo,wallMat,roofMat,coreMat,haloMat,bladeCoreMat,bladeHaloMat,flashMat].forEach(r=>r.dispose());
      [...pools,floorCore,floorHalo].forEach(m=>m.dispose());
    }};
}
