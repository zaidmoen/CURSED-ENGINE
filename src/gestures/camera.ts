import type { HandLandmarker } from '@mediapipe/tasks-vision';
import type { TrackedHand } from './landmarks.ts';

const WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
export const MIN_CONFIDENCE = 0.65;
export type CameraState = 'off' | 'requesting' | 'loading' | 'live' | 'denied' | 'unavailable';

export class GestureCamera {
  state: CameraState = 'off';
  hands: TrackedHand[] = [];
  inferenceMs = 0;
  lastSample = -Infinity;
  private version = 0;
  private videoTime = -1;
  private stream?: MediaStream;
  private detector?: HandLandmarker;

  readonly video: HTMLVideoElement;

  constructor(video: HTMLVideoElement) {
    this.video = video;
  }

  async enable() {
    this.stop();
    const version = this.version;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.state = 'unavailable';
      return;
    }
    this.state = 'requesting';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 360 }, frameRate: { ideal: 30 } },
        audio: false,
      });
      if (version !== this.version) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (version === this.version) this.stop('unavailable');
      }, { once: true }));
      this.video.srcObject = stream;
      this.state = 'loading';
      await this.video.play();
      if (version !== this.version) return;
      const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
      if (version !== this.version) return;
      const files = await FilesetResolver.forVisionTasks(WASM);
      if (version !== this.version) return;
      const detector = await HandLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numHands: 2,
        minHandDetectionConfidence: MIN_CONFIDENCE,
        minHandPresenceConfidence: MIN_CONFIDENCE,
        minTrackingConfidence: MIN_CONFIDENCE,
      });
      if (version !== this.version) {
        detector.close();
        return;
      }
      this.detector = detector;
      this.state = 'live';
    } catch (error) {
      if (version !== this.version) return;
      const denied = error instanceof DOMException &&
        (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError');
      this.stop(denied ? 'denied' : 'unavailable');
    }
  }

  sample(now: number) {
    if (!this.detector || this.video.readyState < 2 || this.video.currentTime === this.videoTime ||
      now - this.lastSample < 32) return false;
    try {
      this.videoTime = this.video.currentTime;
      const start = performance.now();
      const result = this.detector.detectForVideo(this.video, now);
      this.inferenceMs = performance.now() - start;
      this.lastSample = now;
      this.hands = result.landmarks.map((landmarks, index) => ({
        landmarks,
        confidence: result.handedness[index]?.[0]?.score ?? 0,
      }));
      return true;
    } catch {
      this.stop('unavailable');
      return false;
    }
  }

  stop(state: CameraState = 'off') {
    this.version++;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    this.video.pause();
    this.video.srcObject = null;
    this.detector?.close();
    this.detector = undefined;
    this.hands = [];
    this.videoTime = -1;
    this.lastSample = -Infinity;
    this.inferenceMs = 0;
    this.state = state;
  }
}
