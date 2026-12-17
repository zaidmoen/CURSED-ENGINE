# Vertical Slice 01 — Reality Collapse

## Target user flow

1. User opens a 3D arena with a small set of physics-enabled props.
2. Controls overlay offers **Enable Camera** and **Keyboard / Mouse**.
3. Webcam mode asks permission, calibrates hand size/position, and visualizes hand tracking.
4. Holding two hands apart begins charging an orb; normalized distance determines charge.
5. A deliberate forward-push trigger launches once (debounced with cooldown).
6. A projectile travels along the camera aim direction and applies radial impulses on impact.
7. Camera/FX/UI present the result; restart and quality toggles work.

## Design constraints

- Do not depend on Small Magic internals, unofficial copies or missing assets.
- Camera input must remain local to the client; stop tracks on disable/unmount.
- Gesture recognizers must be independent pure functions where possible.
- Gesture machine: IDLE -> TRACKING -> CHARGING -> ARMED -> CASTING -> COOLDOWN.
- Lost landmarks cancel charge; no cast on tracking loss.
- Add thresholds with hysteresis and temporal smoothing; expose calibration knobs.
- No single frame should cast a spell.
- Keyboard fallback: hold left mouse to charge, release to fire.
- Physics: rigid props and impact impulses before procedural mesh fracturing.
- Render on WebGL2 initially; defer WebGPU until measured need.
- Frame-rate independent motion, fixed physics steps, resource disposal.
- Use original assets and avoid copyrighted character models/names in the game.

## Definition of done

- One functional level and one spell.
- On-screen camera permission state, tracking confidence, charge progress and cooldown.
- Works without camera permission via fallback controls.
- Responsive resize; pause when tab loses visibility.
- At least smoke tests for gesture and spell-state transitions.
- No compilation or build is necessary for repository-documentation changes.

## Implementation status

| Area | Implemented |
| --- | --- |
| Arena | The Ritual Court, a navigable WebGL2 level with original procedural geometry, a ritual seal, and shader-driven sky and spell effects. |
| Physics | Fixed 60 Hz Rapier simulation, capsule movement and world collision, a swept-sphere projectile, distance-based impact impulses, and 12 breakable props. A broken prop becomes eight rigid-body fragments. |
| Camera | Explicit opt-in, local inference with the MediaPipe Hand Landmarker, mirrored skeleton preview, permission and error states, and camera teardown on mode change, hidden tab, or page exit. |
| Gestures | Two-hand landmark measurements with confidence gating, neutral position and palm-size calibration, smoothing, spread hysteresis, arming and push dwell, tracking-loss cancellation, and cooldown. Push uses apparent palm growth on both hands. Settings expose push sensitivity and calibration hold time. |
| Casting | Hand midpoint or manual aim, a visible charge orb and projectile, impact ring and sparks, synthesized cast and impact audio, and a shared cooldown. Manual casting works with left mouse or Space. |
| HUD and lifecycle | Charge, cooldown, tracking and prop counts, a performance overlay, quality and reduced-motion settings, arena reset, responsive resize, context recovery, and cleanup. |
| Automated smoke tests | Native Node tests cover normalized hand measurements, calibration, arming, a deliberate cast, tracking loss, single-hand rejection, fallback cancellation, cooldown, and projectile impact, fragmentation, and reset. |

### Pending

- Desktop browser playthroughs with camera disabled, allowed, and denied, followed by gesture tuning across lighting, distance, and camera setups.
- GPU and CPU profiling on representative desktop hardware. Hand inference currently runs on the main thread at up to 30 Hz.
- Procedural mesh fracture and WebGPU are deferred beyond this slice.

### Manual acceptance checklist

1. Open the Vite URL in a WebGL2 desktop browser. Confirm the arena opens in manual mode and the browser shows no permission prompt. Walk with WASD, look with the arrows or right mouse drag, aim at the central stack, then hold and release left mouse or Space. Verify cooldown, impact effects, prop fragmentation, the prop count, and reset.
2. Choose **Enable Camera** and deny permission. Confirm the HUD reports the denial and manual casting still works. Allow camera access on another attempt and verify the mirrored preview and confidence scores. Hold both hands steady, spread, aim, and push forward. Verify that a one-hand push and removing either hand while armed both prevent a cast.
3. Switch to keyboard and mouse, hide the tab, and reload during separate camera sessions. Check that capture stops each time and the arena resumes in manual mode after tab visibility returns.
4. Resize the window, enable the performance overlay, switch quality, mute audio, and enable reduced motion. Verify that the HUD remains readable and reduced motion suppresses orbit animation, moving sparks, and the expanding shockwave.

Verification for this implementation ran the native Node smoke tests and Git whitespace checks. Compilation, builds, browser playthroughs, and webcam playthroughs were skipped.
