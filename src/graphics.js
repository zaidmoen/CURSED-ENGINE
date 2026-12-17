// Presets affect the drawing budget only. Keep captures at a deterministic resolution.
const presets = {
  low:    { ratio: 1, samples: 0, shadow: 1024, rays: 6, particles: 0.42 },
  medium: { ratio: 1.25, samples: 2, shadow: 2048, rays: 12, particles: 0.65 },
  high:   { ratio: 1.5, samples: 4, shadow: 4096, rays: 18, particles: 0.85 },
  ultra:  { ratio: 2, samples: 4, shadow: 4096, rays: 24, particles: 1 },
};

export function graphicsOptions(query, fixed) {
  const name = Object.hasOwn(presets, query.get('quality')) ? query.get('quality') : 'high';
  const preset = presets[name];
  const reduced = query.has('reduced') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const strength = Number(query.get('shake') ?? 1);
  const shake = reduced ? 0 : Number.isFinite(strength) ? Math.max(0, Math.min(1, strength)) : 1;
  const adaptive = !fixed && !query.has('fixed');
  let scale = 1, elapsed = 0, frames = 0, fast = 0;
  const meter = query.has('stats') ? document.createElement('output') : null;
  if (meter) {
    meter.style.cssText = 'position:fixed;z-index:10000;right:12px;bottom:12px;padding:8px;background:#08121cda;color:#ade9dc;font:12px monospace;pointer-events:none';
    document.body.append(meter);
  }
  return {
    ...preset, name, reduced, shake,
    get ratio() { return fixed ? 1 : Math.min(devicePixelRatio, preset.ratio) * scale; },
    get density() { return preset.particles * scale; },
    sample(seconds, fx, renderer) {
      if (!(seconds > 0)) return false;
      elapsed += seconds;
      frames++;
      if (elapsed < 1.5) return false;
      const fps = frames / elapsed;
      if (meter) meter.textContent = name + '  ' + fps.toFixed(1) + ' FPS  ' +
        (1000 / fps).toFixed(1) + ' ms  ' + renderer.getPixelRatio().toFixed(2) +
        ' DPR  ' + fx.drawn + '/' + fx.count + ' particles';
      frames = elapsed = 0;
      if (!adaptive) return false;
      fast = fps > 57 ? fast + 1 : 0;
      const before = scale;
      if (fps < 47) scale = Math.max(0.7, Math.round((scale - 0.1) * 20) / 20);
      if (fast >= 3) {
        scale = Math.min(1, Math.round((scale + 0.05) * 20) / 20);
        fast = 0;
      }
      return before !== scale;
    },
    dispose() { meter?.remove(); },
  };
}
