import RAPIER from '@dimforge/rapier3d-compat';
import type { RigidBody, World } from '@dimforge/rapier3d-compat';
import { BoxGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import type { Scene } from 'three';

interface Prop {
  body: RigidBody;
  model: Group;
  size: number;
  crate: boolean;
  fragment: boolean;
}

export class Destruction {
  broken = 0;
  private readonly props: Prop[] = [];
  private readonly root = new Group();
  private readonly cube = new BoxGeometry(1, 1, 1);
  private readonly wood = new MeshStandardMaterial({ color: 0x795941, roughness: 0.91 });
  private readonly stone = new MeshStandardMaterial({ color: 0x658389, roughness: 0.84 });
  private readonly brace = new MeshStandardMaterial({ color: 0xab8456, roughness: 0.74, metalness: 0.22 });
  private readonly inset = new MeshStandardMaterial({ color: 0x326768, roughness: 0.62, emissive: 0x12443b });

  private readonly world: World;

  constructor(scene: Scene, world: World) {
    this.world = world;
    scene.add(this.root);
    this.reset();
  }

  private add(position: Vector3, size: number, crate: boolean, fragment = false, rotation = new Quaternion()) {
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(position.x, position.y, position.z).setRotation(rotation)
      .setLinearDamping(0.32).setAngularDamping(0.36).setCcdEnabled(true));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(size / 2, size / 2, size / 2)
      .setDensity(crate ? 0.75 : 1.3).setFriction(0.72).setRestitution(0.15), body);
    const model = new Group();
    model.position.copy(position);
    model.quaternion.copy(rotation);
    model.scale.setScalar(size);
    this.root.add(model);

    const part = (x: number, y: number, z: number, w: number, h: number, d: number, material: MeshStandardMaterial) => {
      const mesh = new Mesh(this.cube, material);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.position.set(x, y, z);
      mesh.scale.set(w, h, d);
      model.add(mesh);
    };
    part(0, 0, 0, 0.98, 0.98, 0.98, crate ? this.wood : this.stone);
    if (!fragment) {
      for (const side of [-1, 1]) {
        for (const edge of [-0.4, 0.4]) {
          part(0, edge, side * 0.495, 0.95, 0.09, 0.035, crate ? this.brace : this.inset);
          part(side * 0.495, edge, 0, 0.035, 0.09, 0.95, crate ? this.brace : this.inset);
        }
        part(0, 0, side * 0.5, 0.26, 0.26, 0.035, crate ? this.inset : this.brace);
      }
    }
    const prop = { body, model, size, crate, fragment };
    this.props.push(prop);
    return prop;
  }

  reset() {
    for (const prop of this.props) this.world.removeRigidBody(prop.body);
    this.props.length = 0;
    this.root.clear();
    this.broken = 0;
    for (const stack of [
      { x: 0, z: -1.5, size: 1.25, count: 3, crate: false },
      { x: -3.1, z: -2.8, size: 1.1, count: 2, crate: true },
      { x: 3.1, z: -2.8, size: 1.1, count: 2, crate: true },
      { x: -6.8, z: -6, size: 1.25, count: 2, crate: false },
      { x: 6.8, z: -6, size: 1.25, count: 2, crate: false },
      { x: 1.5, z: -8, size: 1.15, count: 1, crate: true },
    ]) {
      for (let i = 0; i < stack.count; i++) {
        this.add(new Vector3(stack.x, (i + 0.5) * stack.size, stack.z), stack.size, stack.crate);
      }
    }
  }

  impact(point: Vector3, power: number, directBody?: number) {
    const radius = 2.4 + power * 3.8;
    for (const prop of [...this.props]) {
      const position = prop.body.translation();
      const offset = new Vector3(position.x, position.y, position.z).sub(point);
      const falloff = Math.max(0, 1 - offset.length() / radius);
      const direct = prop.body.handle === directBody;
      if (falloff === 0 && !direct) continue;
      const strength = Math.max(falloff, direct ? 0.85 : 0) * (0.75 + power * 1.2);
      if (!prop.fragment && (direct || strength > (prop.crate ? 0.85 : 1.05))) {
        this.split(prop, point, strength);
      } else {
        this.kick(prop, offset, strength);
      }
    }
  }

  private split(prop: Prop, point: Vector3, strength: number) {
    const center = prop.body.translation();
    const orientation = prop.body.rotation();
    const velocity = prop.body.linvel();
    const rotation = new Quaternion(orientation.x, orientation.y, orientation.z, orientation.w);
    this.world.removeRigidBody(prop.body);
    this.root.remove(prop.model);
    this.props.splice(this.props.indexOf(prop), 1);
    this.broken++;
    for (const x of [-1, 1]) {
      for (const y of [-1, 1]) {
        for (const z of [-1, 1]) {
          const centerOffset = new Vector3(x, y, z).multiplyScalar(prop.size / 4).applyQuaternion(rotation);
          const position = centerOffset.clone().add(new Vector3(center.x, center.y, center.z));
          const fragment = this.add(position, prop.size * 0.471, prop.crate, true, rotation);
          fragment.body.setLinvel(velocity, true);
          this.kick(fragment, position.sub(point).addScaledVector(centerOffset, 2.25), strength);
        }
      }
    }
  }

  private kick(prop: Prop, offset: Vector3, strength: number) {
    const impulse = offset.normalize();
    impulse.y = Math.max(0.3, impulse.y + 0.65);
    const mass = Math.max(0.05, prop.body.mass());
    const magnitude = strength * mass;
    prop.body.applyImpulse(impulse.multiplyScalar(magnitude * 7), true);
    prop.body.applyTorqueImpulse({ x: impulse.z * 0.13, y: magnitude * 0.15, z: -impulse.x * 0.13 }, true);
  }

  sync() {
    for (const prop of this.props) {
      const p = prop.body.translation();
      const q = prop.body.rotation();
      prop.model.position.set(p.x, p.y, p.z);
      prop.model.quaternion.set(q.x, q.y, q.z, q.w);
    }
  }

  dispose() {
    this.root.removeFromParent();
    this.cube.dispose();
    for (const material of [this.wood, this.stone, this.brace, this.inset]) material.dispose();
  }
}
