import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, DoubleSide, Group, Mesh, MeshBasicMaterial,
  PointLight, Points, PointsMaterial, RingGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import type { Scene } from 'three';

const SPARKS = 72;
type Cue = 'cast' | 'impact';

export class SpellAudio {
  enabled = true;
  private context?: AudioContext;

  unlock() {
    if (!this.enabled || !('AudioContext' in window)) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch {
      // Audio is optional when the browser has no available output device.
    }
  }

  play(cue: Cue, power: number) {
    const context = this.context;
    if (!this.enabled || !context || context.state !== 'running') return;
    const now = context.currentTime;
    const duration = cue === 'cast' ? 0.28 : 0.5;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.045 + power * 0.04, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    gain.connect(context.destination);
    for (const mix of [1, 1.49]) {
      const voice = context.createOscillator();
      voice.type = cue === 'cast' ? 'triangle' : 'sine';
      voice.frequency.setValueAtTime((cue === 'cast' ? 430 : 127) * mix, now);
      voice.frequency.exponentialRampToValueAtTime((cue === 'cast' ? 137 : 37) * mix, now + duration);
      voice.connect(gain);
      voice.onended = () => voice.disconnect();
      voice.start(now);
      voice.stop(now + duration);
    }
  }

  dispose() {
    if (this.context) void this.context.close().catch(() => {});
  }
}

export class SpellEffects {
  private readonly root = new Group();
  private readonly orb = new Group();
  private readonly burst = new Group();
  private readonly light = new PointLight(0x66ffcc, 0, 9, 2);
  private readonly orbMaterial = new ShaderMaterial({
    uniforms: { time: { value: 0 }, power: { value: 0 } },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 view;
      varying vec3 local;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position,1.);
        vNormal = normalize(normalMatrix * normal);
        view = normalize(-mv.xyz);
        local = position;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float time;
      uniform float power;
      varying vec3 vNormal;
      varying vec3 view;
      varying vec3 local;
      void main() {
        float edge = pow(1. - clamp(dot(normalize(vNormal), normalize(view)),0.,1.),1.55);
        float flux = .5 + .5 * sin(local.x * 27. + local.y * 17. + sin(local.z * 17. + time * 3.) * 2.8 - time * 4.);
        vec3 color = mix(vec3(.028,.105,.12), vec3(.31,1.,.74), min(1.,edge + flux * (.23 + .35 * power)));
        gl_FragColor = vec4(color, 1.);
      }`,
  });
  private readonly orbitGeometry = new TorusGeometry(1.17, 0.022, 5, 48);
  private readonly coreGeometry = new SphereGeometry(1, 24, 16);
  private readonly orbitMaterial = new MeshBasicMaterial({
    color: 0x8fffd1, toneMapped: false, transparent: true, opacity: 0.72, blending: AdditiveBlending, depthWrite: false,
  });
  private readonly shockGeometry = new RingGeometry(0.93, 1, 64);
  private readonly shockMaterial = new MeshBasicMaterial({
    color: 0x76ffcf, toneMapped: false, transparent: true, blending: AdditiveBlending, depthWrite: false, side: DoubleSide,
  });
  private readonly shock = new Mesh(this.shockGeometry, this.shockMaterial);
  private readonly dust = new BufferGeometry();
  private readonly sparkMaterial = new PointsMaterial({
    color: new Color(0x9cffce), size: 0.085, transparent: true, blending: AdditiveBlending, depthWrite: false, toneMapped: false,
  });
  private readonly points = new Points(this.dust, this.sparkMaterial);
  private readonly sparkPositions = new Float32Array(SPARKS * 3);
  private readonly directions = Array.from({ length: SPARKS }, (_, i) => {
    const y = (i / (SPARKS - 1)) * 2 - 1;
    const r = Math.sqrt(1 - y * y);
    const angle = i * 2.399963;
    const speed = 1.6 + (i * 17 % 31) / 7;
    return new Vector3(Math.cos(angle) * r, y, Math.sin(angle) * r).multiplyScalar(speed);
  });
  private age = 1;
  private power = 0;

  constructor(scene: Scene) {
    this.orb.add(new Mesh(this.coreGeometry, this.orbMaterial));
    const orbit = new Mesh(this.orbitGeometry, this.orbitMaterial);
    const cross = new Mesh(this.orbitGeometry, this.orbitMaterial);
    cross.rotation.x = 1.26;
    cross.rotation.y = 0.68;
    this.orb.add(orbit, cross, this.light);
    this.dust.setAttribute('position', new BufferAttribute(this.sparkPositions, 3));
    this.points.frustumCulled = false;
    this.burst.add(this.shock, this.points);
    this.root.add(this.orb, this.burst);
    scene.add(this.root);
    this.reset();
  }

  showOrb(position: Vector3, power: number, time: number, reduced: boolean, projectile: boolean) {
    this.orb.visible = true;
    this.orb.position.copy(position);
    this.orb.scale.setScalar((projectile ? 0.17 : 0.095) + power * (projectile ? 0.32 : 0.25));
    this.orb.rotation.set(0.55, reduced ? 0 : time * 1.8, reduced ? 0 : time * 0.72);
    this.orbMaterial.uniforms.time.value = reduced ? 0 : time;
    this.orbMaterial.uniforms.power.value = power;
    this.light.intensity = (reduced ? 0.6 : 1) * (3 + power * 15);
  }

  hideOrb() { this.orb.visible = false; }

  impact(point: Vector3, direction: Vector3, power: number) {
    this.burst.position.copy(point);
    this.shock.quaternion.setFromUnitVectors(new Vector3(0, 0, 1), direction);
    this.age = 0;
    this.power = power;
  }

  update(dt: number, reduced: boolean, quality: boolean) {
    this.age += dt;
    const t = Math.min(1, this.age / 0.64);
    this.burst.visible = t < 1;
    if (!this.burst.visible) return;
    this.shock.scale.setScalar(reduced ? 0.75 : 0.14 + (1 - (1 - t) ** 3) * (1.3 + this.power * 2.8));
    this.shockMaterial.opacity = (1 - t) * (reduced ? 0.3 : 0.86);
    this.points.visible = !reduced;
    if (reduced) return;
    const count = quality ? SPARKS : 24;
    this.dust.setDrawRange(0, count);
    this.sparkMaterial.opacity = (1 - t) ** 1.4;
    for (let i = 0; i < count; i++) {
      const velocity = this.directions[i];
      const distance = this.age * (0.7 + this.power);
      this.sparkPositions[i * 3] = velocity.x * distance;
      this.sparkPositions[i * 3 + 1] = velocity.y * distance - this.age ** 2 * 2;
      this.sparkPositions[i * 3 + 2] = velocity.z * distance;
    }
    this.dust.attributes.position.needsUpdate = true;
  }

  reset() {
    this.age = 1;
    this.burst.visible = this.orb.visible = false;
  }

  dispose() {
    this.root.removeFromParent();
    for (const resource of [this.orbitGeometry, this.coreGeometry, this.shockGeometry, this.dust,
      this.orbMaterial, this.orbitMaterial, this.shockMaterial, this.sparkMaterial]) resource.dispose();
  }
}
