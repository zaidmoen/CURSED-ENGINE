import RAPIER from '@dimforge/rapier3d-compat';
import type { World } from '@dimforge/rapier3d-compat';
import {
  BackSide, BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, DoubleSide, Group, InstancedMesh, Matrix4, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, PointLight, RingGeometry, ShaderMaterial, SphereGeometry,
} from 'three';
import type { Scene } from 'three';

export const HALF_ARENA = 16;

export function buildArena(scene: Scene, physics: World) {
  const basalt = new MeshStandardMaterial({ color: 0x39434a, roughness: 0.95 });
  const trim = new MeshStandardMaterial({ color: 0x645951, roughness: 0.8, metalness: 0.2 });
  const copper = new MeshStandardMaterial({ color: 0x916748, roughness: 0.55, metalness: 0.6 });
  const teal = new MeshBasicMaterial({ color: 0x4ab9a0 });
  const tile = new MeshStandardMaterial({ color: 0x596468, roughness: 0.93 });
  const tileDark = new MeshStandardMaterial({ color: 0x4a565b, roughness: 0.97 });
  const grout = new MeshStandardMaterial({ color: 0x263239, roughness: 1 });

  function box(width: number, height: number, depth: number, x: number, y: number, z: number,
    material = basalt, solid = false) {
    const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    scene.add(mesh);
    if (solid) physics.createCollider(RAPIER.ColliderDesc.cuboid(width / 2, height / 2, depth / 2).setTranslation(x, y, z));
    return mesh;
  }

  box(33, 0.8, 33, 0, -0.41, 0, grout, true);
  const tileGeometry = new BoxGeometry(1.96, 0.055, 1.96);
  const floorTiles = [new InstancedMesh(tileGeometry, tile, 256), new InstancedMesh(tileGeometry, tileDark, 256)];
  floorTiles.forEach(batch => {
    batch.count = 0;
    batch.receiveShadow = true;
    scene.add(batch);
  });
  const transform = new Matrix4();
  for (let i = 0; i < 16; i++) {
    for (let j = 0; j < 16; j++) {
      const batch = floorTiles[Number((i * 7 + j * 13) % 5 < 2)];
      batch.setMatrixAt(batch.count++, transform.makeTranslation(i * 2 - 15, -0.035, j * 2 - 15));
    }
  }
  floorTiles.forEach(batch => { batch.instanceMatrix.needsUpdate = true; });

  const ringMaterial = new MeshBasicMaterial({ color: 0x618c83, transparent: true, opacity: 0.62, side: DoubleSide });
  const seal = new Group();
  seal.position.set(0, 0.007, -1.5);
  seal.rotation.x = -Math.PI / 2;
  scene.add(seal);
  for (const radius of [2.4, 4.15, 4.27, 5.8]) {
    seal.add(new Mesh(new RingGeometry(radius - 0.025, radius + 0.025, 96), ringMaterial));
  }
  for (let i = 0; i < 32; i++) {
    const angle = i * Math.PI / 16;
    const tick = new Mesh(new BoxGeometry(0.055, i % 4 === 0 ? 0.55 : 0.2, 0.006), ringMaterial);
    tick.position.set(Math.sin(angle) * 5.55, Math.cos(angle) * 5.55, 0);
    tick.rotation.z = -angle;
    seal.add(tick);
  }
  for (const angle of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
    const diamond = new Mesh(new RingGeometry(2.4, 2.44, 4), ringMaterial);
    diamond.rotation.z = angle;
    seal.add(diamond);
  }

  for (const edge of [-HALF_ARENA, HALF_ARENA]) {
    box(32.9, 0.68, 0.65, 0, 0.34, edge, basalt, true);
    box(0.65, 0.68, 31.4, edge, 0.34, 0, basalt, true);
    box(33, 0.14, 0.81, 0, 0.73, edge, trim);
    box(0.81, 0.14, 31.4, edge, 0.73, 0, trim);
  }

  for (const x of [-12, -6, 6, 12]) {
    const z = -13.8;
    const height = Math.abs(x) === 6 ? 6.4 : 4.4;
    box(1.95, 0.42, 1.95, x, 0.21, z, trim, true);
    box(1.22, height, 1.24, x, height / 2, z, basalt, true);
    for (const y of [0.55, height - 0.65, height - 0.2]) box(1.42, 0.16, 1.42, x, y, z, copper);
    box(0.09, height * 0.61, 0.035, x, height * 0.5, z + 0.64, teal);
    const top = new Mesh(new ConeGeometry(0.83, 1.25, 4), basalt);
    top.position.set(x, height + 0.55, z);
    top.rotation.y = Math.PI / 4;
    scene.add(top);
  }

  box(8.8, 0.3, 2.5, 0, 0.15, -13.6, trim, true);
  box(4.6, 0.34, 1.5, 0, 0.47, -14, basalt, true);
  for (const x of [-10.6, 10.6, -6.8, 6.8]) {
    const z = Math.abs(x) > 8 ? -1.5 : 6.5;
    box(0.68, 1.45, 0.68, x, 0.72, z, basalt, true);
    const bowl = new Mesh(new CylinderGeometry(0.55, 0.27, 0.28, 8), copper);
    bowl.position.set(x, 1.54, z);
    scene.add(bowl);
    const flame = new Mesh(new ConeGeometry(0.19, 0.65, 5), teal);
    flame.position.set(x, 1.88, z);
    scene.add(flame);
    const light = new PointLight(0x61efc2, 13, 8, 2);
    light.position.set(x, 1.9, z);
    scene.add(light);
  }

  addSky(scene);
}

function addSky(scene: Scene) {
  const sky = new Mesh(new SphereGeometry(126, 28, 16), new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec3 direction;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main() {
        vec3 d = normalize(direction);
        vec3 col = mix(vec3(.19,.28,.32), vec3(.028,.047,.085), smoothstep(-.08,.62,d.y));
        float aurora = exp(-abs(d.y - .13 - .065 * sin(d.x * 8. + d.z * 4.)) * 10.);
        col += vec3(.045,.105,.085) * aurora * (.55 + .45 * sin(d.x * 20. + d.y * 18.));
        vec2 uv = vec2(atan(d.z,d.x), d.y) * 120.;
        vec2 cell = floor(uv);
        float seed = hash(cell);
        col += vec3(.55,.78,.93) * step(.979,seed) * (1. - smoothstep(.015,.12,length(fract(uv)-.5))) * smoothstep(.02,.28,d.y);
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  sky.frustumCulled = false;
  sky.renderOrder = -100;
  scene.add(sky);

  const mountains = [
    new MeshBasicMaterial({ color: 0x243743, fog: false }),
    new MeshBasicMaterial({ color: 0x1a2a36, fog: false }),
  ];
  for (let i = 0; i < 46; i++) {
    const angle = i * Math.PI * 2 / 46;
    const height = 7 + (i * 17 % 19);
    const peak = new Mesh(new ConeGeometry(8 + (i * 21 % 11), height, 5), mountains[i % 2]);
    peak.position.set(Math.sin(angle) * 63, height / 2 - 9, Math.cos(angle) * 63);
    peak.rotation.y = i * 2.4;
    scene.add(peak);
  }

  const moon = new Mesh(new CircleGeometry(4.7, 72), new MeshBasicMaterial({ color: 0xd1e2ce, fog: false, toneMapped: false, side: DoubleSide }));
  moon.position.set(-16, 17, -91);
  moon.lookAt(0, 0, 0);
  scene.add(moon);
  const halo = new Mesh(new RingGeometry(5.1, 5.21, 72), new MeshBasicMaterial({ color: 0x7ba6a2, fog: false, side: DoubleSide }));
  halo.position.copy(moon.position);
  halo.quaternion.copy(moon.quaternion);
  scene.add(halo);
}
