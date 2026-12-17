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

## Next implementation tasks

- Scaffold Vite + TypeScript + Three.js, wire scene and input controls.
- Add Rapier crates/blocks, world collision and impact impulses.
- Add MediaPipe Hand Landmarker, camera consent/cleanup and debug panel.
- Integrate gesture state machine with charge+cast.
- Finish FX, sound, and performance profiling.
