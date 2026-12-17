import RAPIER from '@dimforge/rapier3d-compat';
import type { Ball, RigidBody, World } from '@dimforge/rapier3d-compat';
import { Vector3 } from 'three';
import type { Destruction } from '../engine/destruction.ts';
import type { SpellAudio, SpellEffects } from '../engine/effects.ts';

interface Projectile {
  position: Vector3;
  direction: Vector3;
  speed: number;
  life: number;
  power: number;
  shape: Ball;
}

export class RealityCollapse {
  private projectile?: Projectile;
  private readonly world: World;
  private readonly caster: RigidBody;
  private readonly destruction: Destruction;
  private readonly effects: SpellEffects;
  private readonly audio: SpellAudio;
  private readonly rotation = { x: 0, y: 0, z: 0, w: 1 };

  constructor(world: World, caster: RigidBody, destruction: Destruction, effects: SpellEffects, audio: SpellAudio) {
    this.world = world;
    this.caster = caster;
    this.destruction = destruction;
    this.effects = effects;
    this.audio = audio;
  }

  cast(origin: Vector3, direction: Vector3, power: number) {
    this.projectile = {
      position: origin.clone(),
      direction: direction.clone(),
      speed: 18 + 18 * power,
      life: 1,
      power,
      shape: new RAPIER.Ball(0.12 + 0.15 * power),
    };
    this.audio.play('cast', power);
  }

  update(dt: number) {
    const shot = this.projectile;
    if (!shot) return;
    const distance = shot.speed * Math.min(dt, shot.life);
    const hit = this.world.castShape(shot.position, this.rotation, shot.direction, shot.shape,
      0, distance, true, undefined, undefined, undefined, this.caster);
    if (hit) {
      const point = new Vector3(hit.witness1.x, hit.witness1.y, hit.witness1.z);
      this.destruction.impact(point, shot.power, hit.collider.parent()?.handle);
      this.effects.impact(point, shot.direction, shot.power);
      this.audio.play('impact', shot.power);
      this.projectile = undefined;
      return;
    }
    shot.position.addScaledVector(shot.direction, distance);
    shot.life -= dt;
    if (shot.life <= 0) this.projectile = undefined;
  }

  render(origin: Vector3, direction: Vector3, charge: number, time: number, reduced: boolean) {
    const shot = this.projectile;
    if (shot) this.effects.showOrb(shot.position, shot.power, time, reduced, true);
    else if (charge > 0) {
      const position = origin.clone().addScaledVector(direction, 1.45);
      this.effects.showOrb(position, charge, time, reduced, false);
    } else this.effects.hideOrb();
  }

  reset() {
    this.projectile = undefined;
    this.effects.reset();
  }
}
