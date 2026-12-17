import './ui/style.css';
import { Vector2 } from 'three';
import { createLoop, FIXED_STEP } from './core/loop.ts';
import { Rendering } from './engine/rendering.ts';
import { createPhysics } from './engine/physics.ts';
import { Destruction } from './engine/destruction.ts';
import { SpellAudio, SpellEffects } from './engine/effects.ts';
import { GestureCamera, MIN_CONFIDENCE } from './gestures/camera.ts';
import { measureHands } from './gestures/landmarks.ts';
import { GestureRecognizer } from './gestures/recognizer.ts';
import { SpellCharge, COOLDOWN } from './magic/charge.ts';
import { RealityCollapse } from './magic/reality-collapse.ts';
import { Controls } from './player/controls.ts';
import { Player } from './player/player.ts';
import { createHud } from './ui/hud.ts';
import { buildArena } from './world/arena.ts';

const hud = createHud(document.querySelector<HTMLElement>('#app')!);

async function start() {
  const rendering = new Rendering(hud.canvas);
  const world = await createPhysics(FIXED_STEP).catch(error => {
    rendering.dispose();
    throw error;
  });
  buildArena(rendering.scene, world);
  const player = new Player(world);
  const props = new Destruction(rendering.scene, world);
  const fx = new SpellEffects(rendering.scene);
  const audio = new SpellAudio();
  const camera = new GestureCamera(hud.video);
  const gesture = new GestureRecognizer();
  const charge = new SpellCharge();
  const spell = new RealityCollapse(world, player.body, props, fx, audio);
  const controls = new Controls(hud.canvas, reset);
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const handAim = new Vector2();
  let quality = true;
  let reduced = prefersReduced.matches;
  let handMode = false;
  let frameMs = 16.7;
  let lastGestureSample = -Infinity;
  let contextLost = false;
  let disposed = false;
  let time = 0;
  hud.motion.checked = reduced;

  function reset() {
    player.reset();
    props.reset();
    spell.reset();
    controls.cancel();
    controls.aim.set(0, 0);
    gesture.reset();
    charge.reset();
  }

  function resize() {
    if (!contextLost) rendering.resize(player.camera, quality);
  }

  function manualMode() {
    camera.stop();
    gesture.recalibrate();
    controls.cancel();
    controls.aim.set(0, 0);
    charge.update(0, { type: 'cancel' });
    lastGestureSample = -Infinity;
    handMode = false;
  }

  const loop = createLoop(dt => {
    player.fixedUpdate(dt, controls);
    world.step();
    spell.update(dt);
  }, (dt, now) => {
    time += dt;
    if (dt > 0) frameMs += (dt * 1000 - frameMs) * 0.08;
    player.sync();
    props.sync();

    const measured = camera.sample(now);
    const live = camera.state === 'live';
    if (live !== handMode) {
      controls.cancel();
      controls.aim.set(0, 0);
      charge.update(0, { type: 'cancel' });
      gesture.recalibrate();
      lastGestureSample = -Infinity;
      handMode = live;
    }
    const fresh = live && now - camera.lastSample <= 150;
    let gesturePower: number | null = null;
    if (live && measured) {
      const sample = measureHands(camera.hands, hud.video.videoWidth / hud.video.videoHeight, MIN_CONFIDENCE);
      const gap = (now - lastGestureSample) / 1000;
      if (gap > 0.15) gesture.update(null, 0);
      lastGestureSample = now;
      gesturePower = gesture.update(sample, gap > 0.15 ? 1 / 30 : Math.min(gap, 0.08));
    } else if (!fresh) {
      gesture.update(null, dt);
    }

    const aim = live ? handAim.set(gesture.aim.x, gesture.aim.y) : controls.aim;
    const direction = player.direction(aim.x, aim.y);
    const power = charge.update(dt, live ? {
      type: 'gesture',
      charge: gesturePower ?? gesture.charge,
      fire: gesturePower !== null,
    } : controls.chargeInput());
    if (power !== null) spell.cast(player.camera.position, direction, power);
    spell.render(player.camera.position, direction, charge.charge, time, reduced);
    fx.update(dt, reduced, quality);
    rendering.renderer.render(rendering.scene, player.camera);

    let status = 'Ready';
    let hint = 'Hold left mouse or Space to charge. Release to fire.';
    const tracking = live && gesture.state !== 'IDLE' && fresh &&
      camera.hands.length === 2 && camera.hands.every(hand => hand.confidence >= MIN_CONFIDENCE);
    if (live) {
      if (!tracking) {
        status = 'Seeking hands';
        hint = 'Show both hands near the center of the camera.';
      } else if (!gesture.calibrated) {
        status = `Calibrating ${Math.round(gesture.progress * 100)}%`;
        hint = 'Hold hands comfortably apart at chest height.';
      } else {
        status = gesture.state === 'ARMED' ? 'Armed' : gesture.state === 'CHARGING' ? 'Charging' : 'Tracking';
        hint = gesture.state === 'ARMED'
          ? 'Aim with both hands, then push toward the camera.'
          : 'Bring hands back to neutral, then spread them to charge.';
      }
    } else if (charge.state === 'CHARGING' || charge.state === 'ARMED') {
      status = charge.state === 'ARMED' ? 'Armed' : 'Charging';
      hint = charge.state === 'ARMED' ? 'Release to launch.' : 'Keep holding to arm the spell.';
    }
    if (charge.state === 'CASTING' || charge.state === 'COOLDOWN') {
      status = charge.state === 'CASTING' ? 'Cast' : `Cooldown ${charge.remaining.toFixed(1)}s`;
    }
    hud.update({
      camera: camera.state, hands: fresh ? camera.hands : [], status, hint, charge: charge.charge,
      cooldown: charge.remaining / COOLDOWN, aimX: aim.x, aimY: aim.y, broken: props.broken,
      fps: 1000 / frameMs, frameMs, inferenceMs: camera.inferenceMs, draws: rendering.renderer.info.render.calls,
      tracking,
    }, now);
  });

  hud.camera.addEventListener('click', () => {
    hud.camera.disabled = true;
    void camera.enable();
  }, options);
  hud.manual.addEventListener('click', () => {
    manualMode();
    hud.canvas.focus();
  }, options);
  hud.recalibrate.addEventListener('click', () => {
    gesture.recalibrate();
    charge.update(0, { type: 'cancel' });
  }, options);
  hud.reset.addEventListener('click', () => {
    reset();
    hud.canvas.focus();
  }, options);
  hud.quality.addEventListener('change', () => {
    quality = hud.quality.value === 'high';
    resize();
  }, options);
  hud.motion.addEventListener('change', () => { reduced = hud.motion.checked; }, options);
  prefersReduced.addEventListener('change', event => {
    reduced = hud.motion.checked = event.matches;
  }, options);
  hud.audio.addEventListener('change', () => {
    audio.enabled = hud.audio.checked;
    if (audio.enabled) audio.unlock();
  }, options);
  hud.performance.addEventListener('change', () => hud.showPerformance(hud.performance.checked), options);
  hud.push.addEventListener('change', () => { gesture.config.pushRatio = Number(hud.push.value); }, options);
  hud.calibration.addEventListener('change', () => {
    gesture.config.calibrationSeconds = Number(hud.calibration.value);
    gesture.recalibrate();
    charge.update(0, { type: 'cancel' });
  }, options);
  window.addEventListener('pointerdown', () => audio.unlock(), options);
  window.addEventListener('keydown', () => audio.unlock(), options);
  window.addEventListener('resize', resize, options);

  const observer = new ResizeObserver(resize);
  observer.observe(hud.canvas);
  function suspend() {
    loop.stop();
    manualMode();
  }
  function resume() {
    if (!disposed && !document.hidden && !contextLost) {
      resize();
      loop.start();
    }
  }
  function onVisibility() {
    if (document.hidden) suspend();
    else resume();
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    suspend();
    listeners.abort();
    observer.disconnect();
    controls.dispose();
    audio.dispose();
    props.dispose();
    fx.dispose();
    rendering.dispose();
    world.free();
  }
  document.addEventListener('visibilitychange', onVisibility, options);
  window.addEventListener('pagehide', event => {
    if (event.persisted) suspend();
    else dispose();
  }, options);
  window.addEventListener('pageshow', resume, options);
  hud.canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    contextLost = true;
    suspend();
    hud.screen('Graphics context lost. Waiting for WebGL to recover…');
  }, options);
  hud.canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    hud.screen('');
    resume();
  }, options);
  import.meta.hot?.dispose(dispose);
  hud.ready();
  hud.screen('');
  onVisibility();
}

void start().catch(error => {
  console.error(error);
  hud.screen('The arena could not start. Reload in a desktop browser with WebGL2 enabled.');
});
