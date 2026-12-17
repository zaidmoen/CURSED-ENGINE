import assert from 'node:assert/strict';
import test from 'node:test';
import { GestureRecognizer } from '../src/gestures/recognizer.ts';
import type { HandSample, Landmark, TrackedHand } from '../src/gestures/landmarks.ts';
import { measureHands } from '../src/gestures/landmarks.ts';
import { COOLDOWN, SpellCharge } from '../src/magic/charge.ts';

const dt = 1 / 30;
const neutral: HandSample = { separation: 0.22, palm: [0.11, 0.1], centerX: 0.5, centerY: 0.55 };
const spread: HandSample = { ...neutral, separation: 0.41 };
const push: HandSample = { ...spread, separation: spread.separation * 1.45, palm: [0.16, 0.145] };

function feed(gesture: GestureRecognizer, sample: HandSample | null, frames: number) {
  const casts: number[] = [];
  for (let i = 0; i < frames; i++) {
    const power = gesture.update(sample, dt);
    if (power !== null) casts.push(power);
  }
  return casts;
}

function arm() {
  const gesture = new GestureRecognizer();
  feed(gesture, neutral, 32);
  assert.equal(gesture.calibrated, true);
  assert.equal(gesture.state, 'TRACKING');
  feed(gesture, spread, 7);
  assert.equal(gesture.state, 'CHARGING');
  feed(gesture, spread, 14);
  assert.equal(gesture.state, 'ARMED');
  return gesture;
}

test('two confident hands are required and coordinates mirror the preview', () => {
  function hand(x: number, confidence: number): TrackedHand {
    const landmarks: Landmark[] = Array.from({ length: 21 }, () => ({ x, y: 0.5, z: 0 }));
    landmarks[9] = { x, y: 0.36, z: 0 };
    landmarks[5].x -= 0.05;
    landmarks[17].x += 0.05;
    return { landmarks, confidence };
  }
  assert.equal(measureHands([hand(0.2, 0.95)], 4 / 3, 0.65), null);
  assert.equal(measureHands([hand(0.2, 0.95), hand(0.4, 0.4)], 4 / 3, 0.65), null);
  const sample = measureHands([hand(0.2, 0.95), hand(0.4, 0.92)], 4 / 3, 0.65);
  assert.ok(sample);
  assert.ok(Math.abs(sample.centerX - 0.7) < 0.001);
  assert.ok(Math.abs(sample.separation - 0.2 * 4 / 3) < 0.001);
});

test('calibrates, charges, ignores one push sample and casts once after a deliberate push', () => {
  const gesture = arm();
  const singleSpike = { ...spread, separation: spread.separation * 3, palm: [0.33, 0.3] } satisfies HandSample;
  assert.equal(gesture.update(singleSpike, dt), null);
  assert.deepEqual(feed(gesture, spread, 8), []);
  const casts = feed(gesture, push, 55);
  assert.equal(casts.length, 1);
  assert.ok(casts[0] > 0.5);
  assert.equal(gesture.state, 'TRACKING');
  feed(gesture, neutral, 16);
  feed(gesture, spread, 20);
  assert.equal(gesture.state, 'ARMED');
  assert.equal(feed(gesture, push, 15).length, 1);
});

test('tracking loss cancels armed charge and requires a return to neutral', () => {
  const gesture = arm();
  assert.deepEqual(feed(gesture, null, 1), []);
  assert.equal(gesture.state, 'IDLE');
  assert.equal(gesture.charge, 0);
  assert.deepEqual(feed(gesture, push, 30), []);
  feed(gesture, neutral, 15);
  feed(gesture, spread, 20);
  assert.equal(gesture.state, 'ARMED');
  assert.equal(feed(gesture, push, 15).length, 1);
});

test('one hand growing toward the camera cannot trigger the push', () => {
  const gesture = arm();
  const oneHand = { ...spread, palm: [0.16, 0.1] } satisfies HandSample;
  assert.deepEqual(feed(gesture, oneHand, 30), []);
});

test('a short press and an interrupted hold cannot fire', () => {
  const spell = new SpellCharge();
  assert.equal(spell.update(0.06, { type: 'hold' }), null);
  assert.equal(spell.state, 'CHARGING');
  assert.equal(spell.update(dt, { type: 'release' }), null);
  spell.update(0.7, { type: 'hold' });
  assert.equal(spell.state, 'ARMED');
  spell.update(dt, { type: 'cancel' });
  assert.equal(spell.state, 'IDLE');
  assert.equal(spell.update(dt, { type: 'release' }), null);
});

test('manual and gesture casting share the same cooldown', () => {
  const spell = new SpellCharge();
  spell.update(0.6, { type: 'hold' });
  assert.ok(spell.update(dt, { type: 'release' })! > 0.5);
  assert.equal(spell.state, 'CASTING');
  assert.equal(spell.update(dt, { type: 'gesture', charge: 1, fire: true }), null);
  assert.equal(spell.state, 'COOLDOWN');
  spell.update(COOLDOWN, { type: 'cancel' });
  assert.equal(spell.state, 'IDLE');
  assert.equal(spell.update(dt, { type: 'gesture', charge: 0.9, fire: true }), 0.9);
  spell.reset();
  assert.equal(spell.remaining, 0);
  assert.equal(spell.state, 'IDLE');
});
