import RAPIER from '@dimforge/rapier3d-compat';
import { Euler, PerspectiveCamera, Vector3 } from 'three';
import type { World } from '@dimforge/rapier3d-compat';
import type { Controls } from './controls.ts';

export class Player {
  readonly camera = new PerspectiveCamera(58, 1, 0.05, 165);
  readonly body;
  private readonly collider;
  private readonly controller;
  private readonly rotation = new Euler(0, 0, 0, 'YXZ');
  private yaw = 0;
  private pitch = -0.085;

  constructor(world: World) {
    this.body = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 11));
    this.collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.58, 0.31), this.body);
    this.controller = world.createCharacterController(0.025);
    this.sync();
  }

  fixedUpdate(dt: number, input: Controls) {
    const keys = input.keys;
    this.yaw += (Number(keys.has('ArrowLeft')) - Number(keys.has('ArrowRight'))) * dt * 1.5 - input.look.x * 0.003;
    this.pitch += (Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown'))) * dt * 1.25 - input.look.y * 0.003;
    this.pitch = Math.max(-1.12, Math.min(1.12, this.pitch));
    input.look.set(0, 0);

    const x = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    const z = Number(keys.has('KeyS')) - Number(keys.has('KeyW'));
    if (x === 0 && z === 0) return;
    const speed = 4.8 * dt / Math.hypot(x, z);
    const movement = {
      x: (x * Math.cos(this.yaw) + z * Math.sin(this.yaw)) * speed,
      y: 0,
      z: (-x * Math.sin(this.yaw) + z * Math.cos(this.yaw)) * speed,
    };
    this.controller.computeColliderMovement(this.collider, movement);
    const corrected = this.controller.computedMovement();
    const current = this.body.translation();
    this.body.setNextKinematicTranslation({ x: current.x + corrected.x, y: 1, z: current.z + corrected.z });
  }

  sync() {
    const position = this.body.translation();
    this.camera.position.set(position.x, position.y + 0.72, position.z);
    this.camera.quaternion.setFromEuler(this.rotation.set(this.pitch, this.yaw, 0));
    this.camera.updateMatrixWorld();
  }

  direction(x: number, y: number) {
    return new Vector3(x, y, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
  }

  reset() {
    const start = { x: 0, y: 1, z: 11 };
    this.body.setTranslation(start, true);
    this.body.setNextKinematicTranslation(start);
    this.yaw = 0;
    this.pitch = -0.085;
    this.sync();
  }
}
