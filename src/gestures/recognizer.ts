import type { HandSample } from './landmarks.ts';
import { COOLDOWN, MIN_CHARGE } from '../magic/charge.ts';

export const gestureDefaults = {
  calibrationSeconds: 0.9,
  smoothingSeconds: 0.075,
  spreadStart: 1.38,
  spreadStop: 1.19,
  pushRatio: 1.25,
  pushHold: 0.09,
};

export type GestureState = 'IDLE' | 'TRACKING' | 'CHARGING' | 'ARMED' | 'CASTING' | 'COOLDOWN';

export class GestureRecognizer {
  state: GestureState = 'IDLE';
  charge = 0;
  progress = 0;
  aim = { x: 0, y: 0 };
  config = { ...gestureDefaults };
  private neutral?: HandSample;
  private average?: HandSample;
  private neutralTime = 0;
  private stableTime = 0;
  private pushTime = 0;
  private castTime = 0;
  private needsNeutral = false;

  get calibrated() { return this.neutral !== undefined; }

  cancel() {
    this.state = this.castTime > 0 ? 'COOLDOWN' : 'IDLE';
    this.charge = 0;
    this.average = undefined;
    this.stableTime = 0;
    this.pushTime = 0;
    this.aim = { x: 0, y: 0 };
    if (!this.neutral) {
      this.neutralTime = 0;
      this.progress = 0;
    }
  }

  recalibrate() {
    this.neutral = undefined;
    this.cancel();
  }

  reset() {
    this.castTime = 0;
    this.needsNeutral = false;
    this.cancel();
  }

  update(sample: HandSample | null, dt: number): number | null {
    this.castTime = Math.max(0, this.castTime - dt);
    if (!sample) {
      if (this.state === 'CHARGING' || this.state === 'ARMED') this.needsNeutral = true;
      this.cancel();
      return null;
    }

    const previous = this.average;
    const alpha = 1 - Math.exp(-dt / this.config.smoothingSeconds);
    const blend = (a: number, b: number) => a + (b - a) * alpha;
    this.average = previous ? {
      separation: blend(previous.separation, sample.separation),
      centerX: blend(previous.centerX, sample.centerX),
      centerY: blend(previous.centerY, sample.centerY),
      palm: [blend(previous.palm[0], sample.palm[0]), blend(previous.palm[1], sample.palm[1])],
    } : sample;
    const current = this.average;

    if (!this.neutral) {
      this.state = this.castTime > 0 ? 'COOLDOWN' : 'TRACKING';
      const steady = previous && sample.separation >= 0.09 &&
        Math.abs(sample.separation - previous.separation) < 0.04 &&
        Math.hypot(sample.centerX - previous.centerX, sample.centerY - previous.centerY) < 0.045 &&
        sample.palm.every((size, i) => Math.abs(size / previous.palm[i] - 1) < 0.17);
      this.neutralTime = steady ? this.neutralTime + dt : 0;
      this.progress = Math.min(1, this.neutralTime / this.config.calibrationSeconds);
      if (this.progress === 1) this.neutral = current;
      return null;
    }

    const neutral = this.neutral;
    this.aim.x = Math.max(-0.68, Math.min(0.68, (current.centerX - neutral.centerX) * 3));
    this.aim.y = Math.max(-0.58, Math.min(0.58, (neutral.centerY - current.centerY) * 3));
    const depth = Math.min(current.palm[0] / neutral.palm[0], current.palm[1] / neutral.palm[1]);
    const scale = (current.palm[0] + current.palm[1]) / (neutral.palm[0] + neutral.palm[1]);
    const spread = current.separation / (neutral.separation * scale);

    if (spread <= this.config.spreadStop && depth < 1.12) this.needsNeutral = false;
    if (this.castTime > 0) {
      this.state = 'COOLDOWN';
      return null;
    }

    const charging = this.state === 'CHARGING' || this.state === 'ARMED';
    const threshold = charging ? this.config.spreadStop : this.config.spreadStart;
    if (this.needsNeutral || spread < threshold) {
      this.state = 'TRACKING';
      this.charge = this.stableTime = this.pushTime = 0;
      return null;
    }

    if (!charging && (depth >= 1.12 || Math.max(...current.palm.map((size, i) => size / neutral.palm[i])) >= 1.2)) {
      this.stableTime = 0;
      return null;
    }
    this.stableTime += dt;
    if (this.stableTime < 0.15) return null;
    const wasArmed = this.state === 'ARMED';
    const spreadCharge = Math.max(0.12, Math.min(1, (spread - this.config.spreadStop) / 0.85));
    if (depth < 1.12) this.charge = spreadCharge;
    this.state = this.charge >= MIN_CHARGE && this.stableTime >= 0.32 ? 'ARMED' : 'CHARGING';

    const bothHandsForward = sample.palm.every((size, i) => size / neutral.palm[i] >= this.config.pushRatio);
    if (wasArmed && this.state === 'ARMED' && bothHandsForward && depth >= this.config.pushRatio) {
      this.pushTime += dt;
      if (this.pushTime >= this.config.pushHold) {
        const power = this.charge;
        this.state = 'CASTING';
        this.charge = this.stableTime = this.pushTime = 0;
        this.castTime = COOLDOWN;
        this.needsNeutral = true;
        return power;
      }
    } else {
      this.pushTime = 0;
    }
    return null;
  }
}
