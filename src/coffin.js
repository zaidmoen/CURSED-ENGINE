import * as THREE from 'three';
import { AIR } from './air.js';
import { SIGIL } from './sigil.js';

const CAPACITY = 500, HALF = 18, STRIKE_START = 1.75, STRIKE_END = 4.55, FLIGHT = .24, END = 5.7;
const clamp = v => Math.max(0, Math.min(1, v));
const smooth = v => { v = clamp(v); return v*v*(3-2*v); };

// A solid-looking void prison, readable from BOTH inside and outside.
// Walls have a dark storm volume, moving violet filaments and white-hot structural seams.
export function createCoffin(scene, world, air, fx) {
  const group = new THREE.Group();
  scene.add(group); group.visible = false;
  const own = {
    uAge: { value: 0 }, uReveal: { value: 0 }, uFade: { value: 1 },
    uPulse: { value: 0 }, uRoof: { value: 0 }, uBreak: {value:0}
  };
  const panelGeo = new THREE.PlaneGeometry(1, 1);
  const makePanel = roof => new THREE.ShaderMaterial({
    side: THREE.DoubleSide, forceSinglePass: true, transparent: true,
    depthWrite: false, toneMapped: false,
    uniforms: { ...own, uRoof: { value: roof ? 1 : 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
      void main() { vUv = uv; vec4 w=modelMatrix*vec4(position,1.); vWorld=w.xyz; vNormal=normalize(mat3(modelMatrix)*normal); gl_Position = projectionMatrix * viewMatrix * w; }
    `,
    fragmentShader: AIR + /* glsl */ `
      varying vec2 vUv; varying vec3 vWorld; varying vec3 vNormal;
      uniform float uAge, uReveal, uFade, uPulse, uRoof, uBreak;
      void main() {
        vec2 p = vUv;
        float t=uAge;
        if(uRoof<.5 && p.y>uReveal) discard;
        vec2 q=p*vec2(6.,4.);
        // Layered turbulence with domain warping; large obsidian shapes, not a neon grid.
        vec2 flow=vec2(aNoise3(vec3(q*.55,t*.15)),aNoise3(vec3(q*.55+13.,-t*.12)));
        vec2 w=q+flow*2.7+vec2(0.,-t*.52);
        float n=.54*aNoise3(vec3(w,t*.12))+.29*aNoise3(vec3(w*2.1+4.,t*.26))+.17*aNoise3(vec3(w*4.4,-t*.4));
        float folds=aNoise3(vec3(w*vec2(1.5,.58)+n*2.4,t*.25));
        float ridge=pow(1.-abs(2.*folds-1.),16.);
        float thread=pow(1.-abs(2.*aNoise3(vec3(w*vec2(3.,.8),t*.42))-1.),30.);
        float ember=smoothstep(.73,.90,aNoise3(vec3(q*8.+flow*6.,-t*.7)));
        float dissolve=aNoise3(vec3(q*2.2,t*.18));
        if(dissolve<uBreak*.97) discard;
        float disEdge=exp(-abs(dissolve-uBreak*.97)*48.)*smoothstep(.01,.1,uBreak);
        float E=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
        float seam=exp(-E*105.), halo=exp(-E*20.);
        float crown=(1.-step(.5,uRoof))*exp(-abs(p.y-uReveal)*85.);
        float seal=smoothstep(.72,1.,uReveal);
        // A shallow optical volume with view-dependent parallax. Layers are sampled in
        // world space so the storm continues across the corners without UV seams.
        vec3 ray=normalize(cameraPosition-vWorld);
        float grazing=pow(1.-abs(dot(ray,normalize(vNormal))),2.);
        vec3 field=vWorld*.16;
        float volume=0., filament=0.;
        for(int j=0;j<3;j++){
          float layer=float(j)*.44;
          vec3 s=field-ray*layer+vec3(t*.035,-t*.16,t*.028);
          float f=aNoise3(s*1.7+vec3(aNoise3(s*.8)*1.9));
          volume+=smoothstep(.39,.85,f)*.333;
          filament+=pow(max(0.,1.-abs(f-.58)*9.),4.)*.333;
        }
        float frame=1.-smoothstep(.035,.10,E);
        float bevel=exp(-abs(E-.037)*110.);
        float curl=smoothstep(.4,.85,n)*volume;
        vec3 c=mix(vec3(.006,.001,.018),vec3(.065,.009,.18),smoothstep(.26,.78,n));
        c+=vec3(.12,.025,.52)*pow(n,2.);
        c+=vec3(.42,.06,1.2)*ridge*smoothstep(.32,.76,n);
        c+=vec3(.55,.13,1.8)*thread*smoothstep(.48,.77,n);
        c+=vec3(1.55,.48,3.4)*(ember*.55+halo*.30+crown*.45+disEdge*.8);
        c+=vec3(2.6,1.5,4.2)*(seam*.65+crown*.4)*(.8+.2*sin(t*2.));
        c+=vec3(.22,.04,.65)*uPulse*ridge;
        c=mix(c,vec3(.012,.003,.04)+vec3(.18,.04,.63)*volume,.5);
        c+=vec3(.28,.055,.92)*filament*(.45+grazing*.8)+vec3(.14,.015,.51)*curl;
        c+=vec3(.95,.19,2.0)*bevel*.65+vec3(.24,.045,.78)*grazing*frame;
        // Cutaway in front of the hero: the distant interior carries the dark mass,
        // the near face remains translucent, with strong edges and soft wisps.
        float alpha=gl_FrontFacing ? .14+.10*volume+.58*frame : .86+.11*n;
        if(uRoof>.5){
          vec2 r=p-.5;
          float a=atan(r.y,r.x),rad=length(r);
          float spiral=pow(.5+.5*sin(a*4.+rad*37.-t*1.8+4.*n),16.);
          c+=vec3(.28,.055,.9)*spiral*pow(1.-min(1.,rad*1.4),1.7);
          alpha=(gl_FrontFacing ? .08+.57*frame+.08*ridge : .57+.34*frame)*seal;
        }
        gl_FragColor=vec4(c,min(.98,alpha)*uFade);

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
    color: new THREE.Color(.62,.16,1.7), transparent: true, depthWrite: false, toneMapped: false
  });
  const haloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(.37,.045,1.4), transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, toneMapped: false, opacity: .24
  });
  const beam = () => {
    const core = new THREE.Mesh(beamGeo,coreMat), halo = new THREE.Mesh(beamGeo,haloMat);
    core.renderOrder = 12; halo.renderOrder = 11;
    group.add(core,halo); return {core,halo};
  };
  const columns = Array.from({length:4},beam), rails = Array.from({length:4},beam);
  // Four faceted corner anchors give the prison weight and a distinctive silhouette.
  // They rise with the walls; actual emissive cracks are painted into the sides.
  const anchorGeo=new THREE.CylinderGeometry(.68,1.12,1,6,1);
  const anchorMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:own,
    vertexShader:`varying vec2 vUv;varying vec3 vP;void main(){vUv=uv;vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:AIR+`
      varying vec2 vUv;varying vec3 vP;uniform float uAge,uFade,uBreak,uReveal;
      void main(){
        float n=aNoise3(vec3(vUv*vec2(8.,13.),uAge*.08));
        float cut=abs(fract(vUv.x*6.+n*.42)-.5);
        float crack=exp(-cut*78.);
        float band=exp(-abs(vUv.y-.91)*120.)+exp(-abs(vUv.y-.08)*120.);
        float breakup=aNoise3(vec3(vP.xz*3.,vP.y*8.+uAge*.2));
        if(breakup<uBreak*.95)discard;
        vec3 c=mix(vec3(.009,.003,.029),vec3(.07,.015,.18),n);
        c+=vec3(.55,.08,1.6)*(crack*.7+band*.6);
        c+=vec3(1.9,.8,3.0)*exp(-cut*280.)*.75;
        gl_FragColor=vec4(c,uFade*smoothstep(0.,.28,uReveal));
      }`
  });
  const anchors=Array.from({length:4},()=>{
    const m=new THREE.Mesh(anchorGeo,anchorMat);m.renderOrder=13;group.add(m);return m;
  });
  // One strong point light for the enemy rigs, with the terrain lit by the game's lamp channel.
  const light=new THREE.PointLight(0xae59ff,0,46,1.7);scene.add(light);
  const lamp={x:0,y:0,z:0,r:43,c:[.53,.15,1.35],power:0};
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
    b.halo.scale.set(w*2.6,Math.max(.01,l),w*2.6);
  };

  // A long tapered energy blade with a bright core and a larger violet sheath.
  const bladeGeo = new THREE.CylinderGeometry(0,1,1,12,1);
  // Shaped, tapered energy ribbon: luminous centre, transparent violet edge.
  const ribbonGeo = new THREE.PlaneGeometry(2,1,1,20);
  const ribbonMat = new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
    blending:THREE.AdditiveBlending,toneMapped:false,
    uniforms:{uAge:own.uAge},
    vertexShader:`
      varying vec2 vUv;
      void main(){
        vUv=uv;vec3 p=position;
        float k=max(0.,sin(uv.y*3.14159265));
        p.x*=.06+.94*pow(k,.65);
        p.x+=.65*k;
        vec3 center=(modelMatrix*instanceMatrix*vec4(0.,p.y,0.,1.)).xyz;
        vec3 axis=(modelMatrix*instanceMatrix*vec4(0.,1.,0.,0.)).xyz;
        vec3 side=cross(normalize(axis),normalize(cameraPosition-center));
        if(length(side)<.001)side=vec3(1.,0.,0.);
        float width=length((modelMatrix*instanceMatrix*vec4(1.,0.,0.,0.)).xyz);
        gl_Position=projectionMatrix*viewMatrix*vec4(center+normalize(side)*p.x*width,1.);
      }`,
    fragmentShader:`
      varying vec2 vUv; uniform float uAge;
      void main(){
        float x=abs(vUv.x-.5)*2.,y=vUv.y;
        float fall=pow(max(0.,sin(y*3.14159265)),.45);
        float core=exp(-x*x*44.), glow=exp(-x*x*5.);
        vec3 c=vec3(.62,.06,2.2)*glow+vec3(2.7,2.2,4.0)*core;
        gl_FragColor=vec4(c,fall*glow*(.75+.25*sin(y*38.-uAge*14.)));
      }`
  });
  const bladeCoreMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(3.5,2.2,5),transparent:true,depthWrite:false,toneMapped:false,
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
  // Each incoming blade originates in a small imploding aperture, not empty space.
  const portalGeo=new THREE.PlaneGeometry(2,2);
  const portalMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,toneMapped:false,
    uniforms:{uAge:own.uAge},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 vUv;uniform float uAge;
      void main(){
        float r=length(vUv);if(r>1.)discard;
        float a=atan(vUv.y,vUv.x);
        float ring=exp(-pow((r-.71)*18.,2.));
        float streak=pow(.5+.5*cos(a*5.-r*25.+uAge*8.),8.)*exp(-pow((r-.62)*4.,2.));
        float hot=exp(-pow((r-.72)*65.,2.));
        float fade=1.-smoothstep(.82,1.,r);
        vec3 c=vec3(.008,.002,.025)+vec3(.55,.055,1.6)*(ring+streak*.5)+vec3(2.4,1.3,3.5)*hot;
        gl_FragColor=vec4(c,fade*(.65+.3*ring));
      }`
  });
  const portals=pool(portalGeo,portalMat,CAPACITY,14);
  const floorCore = pool(beamGeo,coreMat,48,12), floorHalo = pool(beamGeo,haloMat,48,11);
  const blades = pool(bladeGeo,bladeCoreMat,CAPACITY,15);
  const halos = pool(ribbonGeo,ribbonMat,CAPACITY,14);
  const flashes = pool(flashGeo,flashMat,CAPACITY,16);
  const rings = pool(ringGeo,flashMat,CAPACITY,16);
  const sparks = pool(bladeGeo,bladeCoreMat,CAPACITY*4,16);
  const pools = [blades,halos,flashes,rings,sparks,portals];
  // Ground seal is draped over the terrain instead of floating at the lowest corner.
  const sealGeo=new THREE.PlaneGeometry(HALF*2,HALF*2,40,40).rotateX(-Math.PI/2);
  const sealMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,toneMapped:false,
    uniforms:{...own,tRunes:air?.uniforms.tRunes ?? {value:null}},
    vertexShader:`varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`
      varying vec2 vUv; uniform sampler2D tRunes;uniform float uAge,uReveal,uFade,uBreak;
      `+SIGIL+`
      void main(){
        vec2 p=vUv*2.-1.;float d=max(abs(p.x),abs(p.y));
        float px=max(length(fwidth(p)),.001);
        float lines=sgLine(abs(d-.96),.012,px)+sgLine(abs(d-.87),.006,px);
        lines+=sigil(p*1.13,4.,uAge*.22,min(1.,uAge*.9),px)*.85;
        float a=atan(p.y,p.x);
        float flow=exp(-abs(d-(fract(uAge*.42)))*64.)*.22;
        float k=(lines+flow)*smoothstep(0.,.4,uAge)*(1.-uBreak);
        gl_FragColor=vec4(vec3(.8,.19,2.6)*k+vec3(1.4,.8,2.2)*max(0.,lines-.75)*uFade,clamp(k*uFade,0.,1.));
      }`
  });
  const seal=new THREE.Mesh(sealGeo,sealMat);seal.renderOrder=8;seal.frustumCulled=false;group.add(seal);
  // Suspended dust: sparse, slow particles give scale and depth without covering the horde.
  const dustCount=240,dustPositions=new Float32Array(dustCount*3),dustSeeds=new Float32Array(dustCount);
  for(let i=0;i<dustCount;i++)dustSeeds[i]=(i*.61803398875)%1;
  const dustGeo=new THREE.BufferGeometry();dustGeo.setAttribute('position',new THREE.BufferAttribute(dustPositions,3).setUsage(THREE.DynamicDrawUsage));dustGeo.setAttribute('aSeed',new THREE.BufferAttribute(dustSeeds,1));
  const dustMat=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,toneMapped:false,uniforms:{...own},
    vertexShader:`attribute float aSeed;varying float vSeed;uniform float uAge;void main(){vSeed=aSeed;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;gl_PointSize=clamp((45.+28.*aSeed)/max(1.,-mv.z),1.2,5.);}`,
    fragmentShader:`varying float vSeed;uniform float uFade,uReveal,uAge;void main(){float d=length(gl_PointCoord-.5)*2.;float a=exp(-d*d*6.)*uFade*uReveal*(.35+.65*pow(.5+.5*sin(uAge*2.+vSeed*60.),3.));gl_FragColor=vec4(mix(vec3(.23,.04,.8),vec3(.8,.4,1.7),vSeed),a);}`
  });
  const dust=new THREE.Points(dustGeo,dustMat);dust.frustumCulled=false;dust.renderOrder=13;group.add(dust);
  let targets=[], held=new Set(), age=0, index=0, active=false, cx=0,cz=0,base=0,height=15;
  const floorPoints = [];
  const centre=new THREE.Vector3(), eye=new THREE.Vector3(), aim=new THREE.Vector3(), shotQ=new THREE.Quaternion(), shotM=new THREE.Matrix4();
  let shotAngle=null, collapsed=false;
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
    group.position.set(cx,base,cz);centre.set(cx,base+height*.36,cz);shotAngle=null;collapsed=false;light.position.set(cx,base+Math.min(height*.35,8),cz);lamp.x=cx;lamp.y=base+5;lamp.z=cz;lamp.power=0;
    const v=sealGeo.attributes.position;
    for(let i=0;i<v.count;i++){
      const y=world.ground(cx+v.getX(i),cz+v.getZ(i));
      v.setY(i,(Number.isFinite(y)?y:base)-base+.12);
    }
    v.needsUpdate=true;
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
      return {e,angle,hit:false,finished:false,restY:e.y,restX:e.x,restZ:e.z,
        at:STRIKE_START+(STRIKE_END-STRIKE_START)*(caught.length===1?0:i/(caught.length-1)),
        origin:new THREE.Vector3(x-dx*reach,Math.min(height-.4,y+2.5+2*Math.sin(angle*1.7)**2),z-dz*reach),
        end:new THREE.Vector3(x,y,z)};
    });
    held=new Set(caught);age=0;index=0;active=true;group.visible=true;
    own.uAge.value=0;own.uReveal.value=0;own.uFade.value=1;own.uPulse.value=0;own.uBreak.value=0;
    coreMat.opacity=0;haloMat.opacity=0;roof.visible=false;
    pools.forEach(m=>m.count=0);
    return true;
  }
  const tip=new THREE.Vector3(), tail=new THREE.Vector3(), direction=new THREE.Vector3(), forward=new THREE.Vector3(0,0,1);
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
    const reveal=smooth((age-.25)/1.05), fade=1-smooth((age-5.1)/.6);
    lamp.power=(.72+own.uPulse.value*.45)*reveal*fade;light.intensity=90*lamp.power;
    own.uBreak.value=smooth((age-4.85)/.72);
    if(!collapsed&&age>=4.85){
      collapsed=true;
      if(fx){
        // Edge disintegration rather than a flat alpha fade.
        for(let i=0;i<96;i++){
          const edge=i%4, a=edge*Math.PI/2, along=(i*.61803398875%1)*HALF*2-HALF;
          const x=Math.sin(a)*HALF+Math.cos(a)*along,z=Math.cos(a)*HALF-Math.sin(a)*along;
          const h=height*((i*.75487766)%1);
          fx.spawn({kind:i%3===0?0:1,x:cx+x,y:base+h,z:cz+z,vx:-x*.45,vy:2+(i%5),vz:-z*.45,
            life:.45+(i%9)*.075,size:i%3===0?[.8,.4]:[.18,.065],colour:[.75,.35,1.35],alpha:.75,drag:1.1});
        }
      }
    }
    for(let i=0;i<dustCount;i++){
      const seed=dustSeeds[i], a=i*2.399963+age*(.12+.12*seed),r=HALF*(.18+.75*((i*.75487766)%1));
      dustPositions[i*3]=Math.cos(a)*r;dustPositions[i*3+1]=.4+height*.92*((seed+age*.09)%1);dustPositions[i*3+2]=Math.sin(a)*r;
    }dustGeo.attributes.position.needsUpdate=true;
    own.uAge.value=age;own.uReveal.value=reveal;own.uFade.value=fade;
    coreMat.opacity=fade*smooth(age/.18)*(1-own.uBreak.value);haloMat.opacity=.23*coreMat.opacity;
    roof.visible=reveal>.88;
    for(let i=0;i<4;i++) {
      const [x,z]=corners[i], [nx,nz]=corners[(i+1)%4];
      anchors[i].position.set(x,height*reveal/2,z);anchors[i].scale.set(.85,Math.max(.01,height*reveal),.85);anchors[i].rotation.y=i*Math.PI/6;
      setBeam(columns[i],from.set(x,0,z),to.set(x,height*reveal,z),.14);
      setBeam(rails[i],from.set(x,height*reveal,z),to.set(nx,height*reveal,nz),.14);
    }
    let flying=0,impacts=0,particles=0,newHits=0,openPortals=0,burstBudget=36;
    for(const t of targets) {
      const k=age-t.at;
      // Slight levitation on entry, then a readable stagger before the kill.
      if(!t.hit && t.e.hp>0){
        const lift=.45*smooth((age-.45)/.8);
        t.e.y=t.restY+lift;t.end.y=t.e.y-base+t.e.scale;
      }
      if(k>=-FLIGHT-.16 && k<.06){
        const pulse=smooth((k+FLIGHT+.16)/.16)*(1-smooth((k+.04)/.10));
        if(pulse>.005){
          dummy.position.copy(t.origin).lerp(t.end,.035);
          direction.subVectors(t.end,t.origin).normalize();
          dummy.quaternion.setFromUnitVectors(forward,direction);
          dummy.scale.setScalar(.28+1.05*pulse);dummy.updateMatrix();portals.setMatrixAt(openPortals++,dummy.matrix);
        }
      }
      if(k < -FLIGHT)continue;
      if(!t.hit && k>=0) {
        t.hit=true;index++;newHits++;
        // Pooled particles from the original singularity renderer.
        if(fx && burstBudget>0){
          const n=Math.min(4,burstBudget);burstBudget-=n;
          for(let j=0;j<n;j++){
            const a=t.angle+j*1.57,sp=4+j*1.6;
            fx.spawn({kind:1,x:cx+t.end.x,y:base+t.end.y,z:cz+t.end.z,vx:Math.cos(a)*sp,vy:3+j*.8,vz:Math.sin(a)*sp,life:.4+j*.09,size:[.19,.065],colour:[.85,.45,1.45],grav:3,drag:1.2});
          }
        }
      }
      if(t.hit && !t.finished){
        const q=clamp(k/.19), push=1.4*Math.sin(q*Math.PI*.5);
        t.e.x=t.restX+Math.cos(t.angle)*push;t.e.z=t.restZ+Math.sin(t.angle)*push;
        t.e.y=t.restY+.45+Math.sin(q*Math.PI)*.7;t.e.stun=.4;
        if(q>=1){t.finished=true;held.delete(t.e);t.e.hp=0;}
      }
      if(k<.09) {
        const progress=clamp(1+k/FLIGHT);
        tip.copy(t.origin).lerp(t.end,progress);
        tail.copy(t.origin).lerp(t.end,Math.max(0,progress-.48));
        if(tip.distanceToSquared(tail)>.0001) {
          const w=.16*(1-.6*smooth(k/.09));
          bladeAt(blades,flying,tail,tip,w);bladeAt(halos,flying,tail,tip,w*4.5);flying++;
        }
      }
      if(k>=0&&k<.48) {
        const q=k/.48, s=(1-q)*(1-q), radius=.15+1.55*q;
        dummy.position.copy(t.end);dummy.quaternion.identity();dummy.scale.setScalar(.06+.45*s);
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
    portals.count=openPortals;blades.count=halos.count=flying;flashes.count=rings.count=impacts;sparks.count=particles;
    pools.forEach(m=>m.instanceMatrix.needsUpdate=true);
    if(age>=END)reset();
  }
  function frame(camera) {
    if(!active)return 0;
    const k=smooth((age-.08)/.9)*(1-smooth((age-4.75)/.8));if(k<.001)return 0;
    if(shotAngle===null){camera.getWorldDirection(eye);shotAngle=Math.atan2(-eye.x,-eye.z)+.28;}
    const action=smooth((age-1.35)/.9)*(1-smooth((age-4.30)/.7));
    const a=shotAngle+age*.095, r=(54-12*action)*Math.max(1,1.08/camera.aspect);
    eye.set(cx+Math.sin(a)*r,base+height+16-8*action,cz+Math.cos(a)*r);
    aim.copy(centre);shotQ.setFromRotationMatrix(shotM.lookAt(eye,aim,camera.up));
    camera.position.lerp(eye,k);camera.quaternion.slerp(shotQ,k);return k;
  }
  function holds(e){return active&&held.has(e);}
  function reset(){active=false;for(const t of targets)if(!t.finished&&t.e.hp>0){t.e.y=t.restY;t.e.x=t.restX;t.e.z=t.restZ;}targets=[];held.clear();lamp.power=0;light.intensity=0;group.visible=false;pools.forEach(m=>m.count=0);}
  return {begin,update,holds,reset,get active(){return active;},get count(){return targets.length;},get strikes(){return index;},frame,centre,lamp,
    get dark(){return active ? .52*smooth(age/.55)*(1-smooth((age-4.8)/.9)):0;},
    get white(){return active ? .14*Math.exp(-Math.pow((age-1.36)/.1,2))+.21*Math.exp(-Math.pow((age-5.01)/.10,2)):0;},
    get shockP(){return active ? .46*(1-smooth((age-4.85)/.55))*smooth((age-4.8)/.09):0;},
    get shockR(){return 5+58*clamp((age-4.8)/.65);},
    dispose(){
      reset();group.removeFromParent();light.removeFromParent();
      [panelGeo,beamGeo,anchorGeo,anchorMat,portalGeo,portalMat,bladeGeo,ribbonGeo,ribbonMat,sealGeo,sealMat,dustGeo,dustMat,flashGeo,ringGeo,wallMat,roofMat,coreMat,haloMat,bladeCoreMat,flashMat].forEach(r=>r.dispose());
      [...pools,floorCore,floorHalo].forEach(m=>m.dispose());
    }};
}
