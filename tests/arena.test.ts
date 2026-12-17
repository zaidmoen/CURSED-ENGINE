import assert from 'node:assert/strict';
import test from 'node:test';
import { Scene, Vector3 } from 'three';
import { FIXED_STEP } from '../src/core/loop.ts';
import { createPhysics } from '../src/engine/physics.ts';
import { Destruction } from '../src/engine/destruction.ts';
import { SpellAudio, SpellEffects } from '../src/engine/effects.ts';
import { RealityCollapse } from '../src/magic/reality-collapse.ts';
import { Player } from '../src/player/player.ts';
import { buildArena } from '../src/world/arena.ts';

test('a swept orb breaks physics props, moves fragments and reset restores the stacks', async () => {
  const scene = new Scene();
  const world = await createPhysics(FIXED_STEP);
  buildArena(scene, world);
  const player = new Player(world);
  const props = new Destruction(scene, world);
  const effects = new SpellEffects(scene);
  const spell = new RealityCollapse(world, player.body, props, effects, new SpellAudio());
  try {
    for (let i = 0; i < 30; i++) world.step();
    const startingBodies = world.bodies.len();
    assert.equal(startingBodies, 13);
    spell.cast(player.camera.position, player.direction(0, 0), 0.9);
    for (let i = 0; i < 36; i++) {
      world.step();
      spell.update(FIXED_STEP);
    }
    assert.ok(props.broken > 0, 'the central stack intercepts a shot from spawn');
    assert.equal(world.bodies.len(), startingBodies + props.broken * 7);
    let moving = 0;
    world.forEachRigidBody(body => {
      const v = body.linvel();
      if (body.isDynamic() && Math.hypot(v.x, v.z) > 0.3) moving++;
    });
    assert.ok(moving > 0, 'the blast transfers momentum to bodies');

    spell.reset();
    props.reset();
    player.reset();
    world.step();
    assert.equal(world.bodies.len(), startingBodies);
    assert.equal(props.broken, 0);
    assert.deepEqual(player.camera.position.toArray(), [0, 1.72, 11]);

    spell.cast(player.camera.position, new Vector3(0, 1, 0), 0.9);
    for (let i = 0; i < 70; i++) {
      world.step();
      spell.update(FIXED_STEP);
    }
    assert.equal(props.broken, 0, 'a shot into the sky expires without an impact');
  } finally {
    effects.dispose();
    props.dispose();
    world.free();
  }
});
