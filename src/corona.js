import * as THREE from 'three';
import { AIR } from './air.js';

// The sphere and the magnetic arcs share a clock with the spell, including rewind.
export function createCorona(scene, air) {
  const corona = new THREE.Group();
  const uniforms = { ...air.uniforms, uCharge: { value: 0 } };
  const surface = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), new THREE.ShaderMaterial({
    uniforms,
    vertexShader: AIR + /* glsl */ `
      varying vec3 vSurface;
      varying float vLimb;
      void main() {
        vSurface = position;
        vec3 p = position * (0.96 + 0.08 * aNoise3(position * 5.0 + uNow));
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vLimb = 1.0 - max(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)), 0.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: AIR + /* glsl */ `
      varying vec3 vSurface;
      varying float vLimb;
      uniform float uCharge;
      void main() {
        vec3 p = vSurface * 4.5 + vec3(0.0, -uNow * 0.75, uNow * 0.28);
        // Advect the fine plasma through a slower, large-scale convection field.
        float convection = aNoise3(p);
        vec3 warped = p * 2.4 + vec3(convection * 1.8, -uNow * 0.42, convection * -1.2);
        float flow = convection + 0.32 * aNoise3(warped);
        float width = max(fwidth(flow), 0.018);
        float filament = 1.0 - smoothstep(width, width * 2.5, abs(flow - 0.66));
        float cells = aNoise3(warped * 2.1 + vec3(0.0, uNow * 0.18, 0.0));
        float hot = smoothstep(0.48, 0.86, flow + 0.12 * cells);
        vec3 crust = mix(vec3(0.34,0.012,0.004), vec3(2.9,0.55,0.04), hot);
        vec3 plasma = vec3(3.7,1.83,0.38) * (filament * (0.65 + 0.35 * cells) + vLimb * vLimb);
        gl_FragColor = vec4((crust + plasma) * (0.35 + uCharge), 1.0);
      }`,
  }));
  // Each instance anchors both ends below the photosphere.
  const arcs = new THREE.InstancedMesh(new THREE.TorusGeometry(0.54, 0.018, 5, 44, Math.PI),
    new THREE.ShaderMaterial({
      uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      vertexShader: AIR + /* glsl */ `
        varying float vFlux;
        varying float vArc;
        void main() {
          float id = float(gl_InstanceID);
          float phase = uNow * 3.0 + id * 7.2;
          vec3 p = position;
          p.y *= 0.88 + 0.37 * sin(phase);
          p.z += 0.07 * sin(uv.x * 18.0 + phase) * sin(uv.x * 3.14159);
          vArc = uv.x;
          vFlux = 0.55 + 0.45 * cos(phase - uv.x * 8.0);
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vFlux;
        varying float vArc;
        uniform float uCharge;
        void main() {
          float envelope = smoothstep(0.0, 0.12, vArc) * (1.0 - smoothstep(0.88, 1.0, vArc));
          vec3 emission = mix(vec3(3.2,0.45,0.035), vec3(5.0,2.1,0.65), vFlux);
          gl_FragColor = vec4(emission * (0.35 + vFlux), clamp(uCharge, 0.0, 1.0) * envelope);
        }`,
    }), 16);
  const anchor = new THREE.Object3D();
  for (let i = 0; i < arcs.count; i++) {
    anchor.rotation.set(i * 0.67, i * 2.4, i * 1.13);
    anchor.position.set(0, 0.78, 0).applyQuaternion(anchor.quaternion);
    anchor.updateMatrix();
    arcs.setMatrixAt(i, anchor.matrix);
  }
  arcs.instanceMatrix.needsUpdate = true;
  arcs.renderOrder = 8;
  corona.add(surface, arcs);
  corona.visible = false;
  scene.add(corona);
  return {
    show(position, charge, fall) {
      corona.visible = charge > 0.025;
      corona.position.copy(position);
      corona.rotation.y = air.uniforms.uNow.value * 0.55;
      corona.scale.setScalar((0.15 + 2.45 * charge) * (1 - 0.68 * fall));
      uniforms.uCharge.value = charge + fall;
    },
    hide() { corona.visible = false; },
    dispose() {
      corona.removeFromParent();
      arcs.dispose();
      for (const mesh of [surface, arcs]) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    },
  };
}
