import { Vector2 } from 'three';
import type { ChargeInput } from '../magic/charge.ts';

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space', 'KeyR',
]);

export class Controls {
  readonly aim = new Vector2();
  readonly look = new Vector2();
  readonly keys = new Set<string>();
  private mouseHeld = false;
  private keyboardHeld = false;
  private dragging = false;
  private released = false;
  private readonly listeners = new AbortController();

  constructor(canvas: HTMLCanvasElement, restart: () => void) {
    const options = { signal: this.listeners.signal };
    const positionAim = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      this.aim.set(
        Math.max(-1, Math.min(1, 2 * (event.clientX - rect.left) / rect.width - 1)),
        Math.max(-1, Math.min(1, 1 - 2 * (event.clientY - rect.top) / rect.height)),
      );
    };

    canvas.addEventListener('pointerdown', event => {
      if (event.button !== 0 && event.button !== 2) return;
      canvas.focus({ preventScroll: true });
      canvas.setPointerCapture(event.pointerId);
      if (event.button === 2) {
        this.dragging = true;
        this.aim.set(0, 0);
      } else {
        this.mouseHeld = true;
        this.released = false;
        positionAim(event);
      }
    }, options);
    canvas.addEventListener('pointermove', event => {
      if (this.dragging) this.look.add(new Vector2(event.movementX, event.movementY));
      else positionAim(event);
    }, options);
    canvas.addEventListener('pointerup', event => {
      if (event.button === 0 && this.mouseHeld) {
        positionAim(event);
        this.mouseHeld = false;
        this.released = !this.keyboardHeld;
      }
      if (event.button === 2) this.dragging = false;
    }, options);
    canvas.addEventListener('pointercancel', () => this.cancel(), options);
    canvas.addEventListener('lostpointercapture', () => {
      if (this.mouseHeld || this.dragging) this.cancel();
    }, options);
    canvas.addEventListener('contextmenu', event => event.preventDefault(), options);
    window.addEventListener('keydown', event => {
      if (!GAME_KEYS.has(event.code) || event.altKey || event.metaKey || event.ctrlKey ||
        (event.target instanceof HTMLElement && event.target.closest('button, input, select, textarea, a, summary, [contenteditable]'))) return;
      event.preventDefault();
      this.keys.add(event.code);
      if (event.code === 'KeyR' && !event.repeat) restart();
      if (event.code === 'Space' && !event.repeat) {
        this.keyboardHeld = true;
        this.aim.set(0, 0);
        this.released = false;
      }
    }, options);
    window.addEventListener('keyup', event => {
      this.keys.delete(event.code);
      if (event.code === 'Space' && this.keyboardHeld) {
        this.keyboardHeld = false;
        this.released = !this.mouseHeld;
      }
    }, options);
    window.addEventListener('blur', () => this.cancel(), options);
  }

  chargeInput(): ChargeInput {
    if (this.mouseHeld || this.keyboardHeld) return { type: 'hold' };
    if (this.released) {
      this.released = false;
      return { type: 'release' };
    }
    return { type: 'cancel' };
  }

  cancel() {
    this.keys.clear();
    this.mouseHeld = this.keyboardHeld = this.dragging = this.released = false;
    this.look.set(0, 0);
  }

  dispose() {
    this.listeners.abort();
  }
}
