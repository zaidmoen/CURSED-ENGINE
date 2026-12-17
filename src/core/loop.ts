export const FIXED_STEP = 1 / 60;

export function createLoop(update: (dt: number) => void, render: (dt: number, now: number) => void) {
  let frame = 0;
  let previous: number | undefined;
  let accumulator = 0;

  function tick(now: number) {
    const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, 0.1);
    previous = now;
    accumulator += dt;
    while (accumulator >= FIXED_STEP) {
      update(FIXED_STEP);
      accumulator -= FIXED_STEP;
    }
    render(dt, now);
    frame = requestAnimationFrame(tick);
  }

  return {
    start() {
      if (!frame) frame = requestAnimationFrame(tick);
    },
    stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      previous = undefined;
      accumulator = 0;
    },
  };
}
