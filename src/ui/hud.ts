import { MIN_CONFIDENCE } from '../gestures/camera.ts';
import type { CameraState } from '../gestures/camera.ts';
import type { TrackedHand } from '../gestures/landmarks.ts';

const CAMERA_COPY: Record<CameraState, string> = {
  off: 'Camera off',
  requesting: 'Waiting for permission',
  loading: 'Loading hand tracker',
  live: 'Camera active',
  denied: 'Camera permission denied',
  unavailable: 'Camera or tracker unavailable',
};

const BONES = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [0, 17], [17, 18], [18, 19], [19, 20],
];

export interface HudFrame {
  camera: CameraState;
  hands: readonly TrackedHand[];
  status: string;
  hint: string;
  charge: number;
  cooldown: number;
  aimX: number;
  aimY: number;
  broken: number;
  fps: number;
  frameMs: number;
  inferenceMs: number;
  draws: number;
  tracking: boolean;
}

export function createHud(app: HTMLElement) {
  app.innerHTML = `
    <canvas class="viewport" tabindex="0" aria-label="The Ritual Court 3D arena"></canvas>
    <div class="vignette" aria-hidden="true"></div>
    <header class="header">
      <div class="identity">
        <div class="brand-mark" aria-hidden="true"><i></i></div>
        <div><h1>CURSED <span>ENGINE</span></h1><p>The Ritual Court</p></div>
      </div>
      <div class="arena-status"><i></i><span id="broken">0 / 12 props broken</span></div>
      <details class="settings">
        <summary>Settings</summary>
        <div class="settings-body">
          <label>Quality <select id="quality"><option value="high">High</option><option value="low">Low</option></select></label>
          <label>Reduced motion <input id="motion" type="checkbox"></label>
          <label>Spell audio <input id="audio" type="checkbox" checked></label>
          <label>Performance overlay <input id="performance" type="checkbox"></label>
          <label>Forward push <select id="push"><option value="1.19">Light</option><option value="1.25" selected>Balanced</option><option value="1.34">Firm</option></select></label>
          <label>Calibration hold <select id="calibration"><option value="0.65">0.65 s</option><option value="0.9" selected>0.9 s</option><option value="1.3">1.3 s</option></select></label>
        </div>
      </details>
    </header>
    <aside class="panel input-panel" aria-label="Input mode">
      <div class="panel-title"><h2>Input</h2><span class="mode" id="mode">Manual</span></div>
      <div class="camera-preview" hidden>
        <video muted playsinline aria-hidden="true"></video>
        <canvas width="320" height="240" aria-label="Tracked hand landmarks"></canvas>
      </div>
      <p class="camera-status" role="status" id="camera-status">Camera off</p>
      <div class="tracking" id="tracking" hidden></div>
      <div class="input-buttons">
        <button id="camera" class="primary" type="button" disabled>Enable Camera</button>
        <button id="manual" type="button" disabled>Keyboard / Mouse</button>
        <button id="recalibrate" type="button" hidden>Recalibrate</button>
      </div>
      <p class="privacy">Camera frames stay on this device.</p>
    </aside>
    <aside class="panel metrics" id="metrics" aria-label="Performance metrics" hidden></aside>
    <div class="reticle" aria-hidden="true"><i></i></div>
    <div class="screen-message" role="status">Opening the arena…</div>
    <section class="panel spell" aria-label="Reality Collapse">
      <div class="spell-icon" aria-hidden="true"><i></i><b></b></div>
      <div class="spell-body">
        <div class="spell-head"><h2>Reality Collapse</h2><span id="spell-state">Ready</span></div>
        <div class="meter" role="progressbar" aria-label="Spell charge" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><span></span></div>
        <p class="spell-hint" id="hint">Hold left mouse or Space to charge. Release to fire.</p>
      </div>
    </section>
    <aside class="movement" aria-label="Movement controls">
      <p><kbd>W A S D</kbd> Move <kbd>Arrow keys</kbd> / <kbd>RMB</kbd> Look</p>
    </aside>
    <button class="reset" id="reset" type="button" disabled><kbd>R</kbd> Reset arena</button>
  `;

  function element<T extends HTMLElement = HTMLElement>(selector: string) {
    return app.querySelector<T>(selector)!;
  }

  const preview = element('.camera-preview');
  const landmarks = element<HTMLCanvasElement>('.camera-preview canvas');
  const camera = element<HTMLButtonElement>('#camera');
  const manual = element<HTMLButtonElement>('#manual');
  const recalibrate = element<HTMLButtonElement>('#recalibrate');
  const video = element<HTMLVideoElement>('video');
  const reset = element<HTMLButtonElement>('#reset');
  const tracking = element('#tracking');
  const meter = element('.meter');
  const bar = element('.meter span');
  const reticle = element('.reticle');
  const hint = element('#hint');
  const mode = element('#mode');
  const state = element('#spell-state');
  const cameraStatus = element('#camera-status');
  const broken = element('#broken');
  const metrics = element('#metrics');
  const screen = element('.screen-message');
  let lastMetrics = -Infinity;

  function drawHands(hands: readonly TrackedHand[]) {
    const context = landmarks.getContext('2d');
    if (!context) return;
    const { width, height } = landmarks;
    context.clearRect(0, 0, width, height);
    for (const hand of hands) {
      const points = hand.landmarks;
      const color = hand.confidence >= MIN_CONFIDENCE ? '#8bffce' : '#f7b37f';
      if (points.length !== 21) continue;
      const x = (index: number) => (1 - points[index].x) * width;
      const y = (index: number) => points[index].y * height;
      context.strokeStyle = context.fillStyle = color;
      context.lineWidth = 2;
      context.beginPath();
      for (const [a, b] of BONES) {
        context.moveTo(x(a), y(a));
        context.lineTo(x(b), y(b));
      }
      context.stroke();
      for (let i = 0; i < points.length; i++) {
        context.beginPath();
        context.arc(x(i), y(i), 2.5, 0, Math.PI * 2);
        context.fill();
      }
    }
  }

  function setText(el: HTMLElement, value: string) {
    if (el.textContent !== value) el.textContent = value;
  }

  return {
    canvas: element<HTMLCanvasElement>('.viewport'),
    video, camera, manual, recalibrate, reset,
    quality: element<HTMLSelectElement>('#quality'),
    motion: element<HTMLInputElement>('#motion'),
    audio: element<HTMLInputElement>('#audio'),
    performance: element<HTMLInputElement>('#performance'),
    push: element<HTMLSelectElement>('#push'),
    calibration: element<HTMLSelectElement>('#calibration'),
    screen(value: string) {
      screen.hidden = !value;
      setText(screen, value);
    },
    ready() {
      camera.disabled = manual.disabled = reset.disabled = false;
    },
    update(frame: HudFrame, now: number) {
      const live = frame.camera === 'live';
      const pending = frame.camera === 'requesting' || frame.camera === 'loading';
      camera.disabled = live || pending;
      preview.hidden = recalibrate.hidden = tracking.hidden = !live;
      setText(mode, live ? 'Hands' : 'Manual');
      manual.title = live || pending ? 'Stop camera and switch to manual controls' : 'Use manual controls';
      mode.dataset.live = String(live);
      setText(cameraStatus, CAMERA_COPY[frame.camera]);
      if (live) {
        if (video.videoWidth && video.videoHeight && (landmarks.width !== video.videoWidth || landmarks.height !== video.videoHeight)) {
          landmarks.width = video.videoWidth;
          landmarks.height = video.videoHeight;
          preview.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
        }
        drawHands(frame.hands);
        const scores = frame.hands.map(hand => Math.round(hand.confidence * 100) + '%').join(' / ');
        setText(tracking, scores ? `Handedness confidence · ${scores}` : 'Show both hands');
      }
      setText(state, frame.status);
      setText(hint, frame.hint);
      setText(broken, `${frame.broken} / 12 props broken`);
      bar.style.transform = `scaleX(${frame.cooldown || frame.charge})`;
      meter.dataset.cooldown = String(frame.cooldown > 0);
      const meterValue = String(Math.round(frame.charge * 100));
      if (meter.getAttribute('aria-valuenow') !== meterValue) meter.setAttribute('aria-valuenow', meterValue);
      reticle.style.left = `${50 + frame.aimX * 50}%`;
      reticle.style.top = `${50 - frame.aimY * 50}%`;
      reticle.dataset.active = String(frame.tracking || frame.charge > 0);
      if (!metrics.hidden && now - lastMetrics >= 300) {
        lastMetrics = now;
        setText(metrics, `${Math.round(frame.fps)} FPS · ${frame.frameMs.toFixed(1)} ms frame · ${frame.draws} draws` +
          (live ? ` · ${frame.inferenceMs.toFixed(1)} ms tracking` : ''));
      }
    },
    showPerformance(visible: boolean) {
      metrics.hidden = !visible;
      lastMetrics = -Infinity;
    },
  };
}
