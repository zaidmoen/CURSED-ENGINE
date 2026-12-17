# CURSED ENGINE

A gesture-driven, browser-based 3D magic sandbox.

> **Status:** First vertical slice / pre-alpha. Play Reality Collapse in the Ritual Court, an original arena.

## Vision

Cast cinematic spells with your hands in a reactive sandbox. The first playable vertical slice focuses on **Reality Collapse**: charge an energy orb by spreading your hands, aim it, and launch it with a forward push.

## MVP acceptance criteria

- A navigable 3D test world runs in a modern desktop browser.
- The user explicitly enables the webcam; camera frames stay on-device.
- Hand tracking exposes normalized hand landmarks with confidence checks.
- Calibration, gesture stability and cooldown prevent accidental casts.
- A single spell can be charged, aimed and launched with visible feedback.
- A minimal destructible environment responds to spell impact.
- Keyboard/mouse fallback works without camera access.
- Performance overlay, cleanup, resize handling and reduced-motion settings.

## Stack

TypeScript, Vite, Three.js, MediaPipe Tasks Vision, Rapier 3D, and shader-based effects. WebGL2 first for compatibility; WebGPU may be explored later.

## Architecture

```text
src/
  core/         # lifecycle, events, timing
  engine/       # rendering, physics, particles, destruction
  gestures/     # camera input, landmarks, recognizers, calibration
  magic/        # spells, state machines, charge and cooldown
  player/       # controls and camera
  world/        # map and breakable props
  ui/           # overlays and settings
docs/           # plans and architectural decisions
```

## Milestones

1. Render loop + simple sandbox + input fallback.
2. Webcam opt-in + hand landmarks + debug overlay.
3. Gesture state machine + Reality Collapse.
4. Physics and impact-driven destruction.
5. Polish: sound, camera feedback, quality settings and profiling.

## Development principles

- No unverified third-party game source or assets.
- Original visual identity and spell designs.
- Keep gameplay logic decoupled from input hardware.
- Avoid saving or uploading camera footage.
- Don't make unverified claims of AAA visuals or multiplayer support.

See [the first vertical slice plan](docs/VERTICAL_SLICE.md).

## Getting started

Use Node.js 24 or newer and a desktop browser with WebGL2.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. The arena starts in keyboard and mouse mode.

| Control | Action |
| --- | --- |
| WASD | Move |
| Arrow keys or right mouse drag | Look around |
| Left mouse | Aim with the pointer, hold to charge, and release to fire |
| Space | Hold to charge a shot at the center of the view, then release |
| R | Reset props, player position, and spell effects |
| Enable Camera | Open the permission prompt and switch to gestures once the tracker is ready |

In camera mode, hold both hands comfortably apart to calibrate. Spread them to charge, shift both hands while keeping them apart to aim, and push both hands forward when the HUD reads **Armed**. Return to the calibrated pose between casts. Use **Recalibrate** if you move relative to the camera.

Camera mode requires localhost or HTTPS. The browser downloads the pinned MediaPipe WASM runtime and hand model after opt-in. Hand inference runs locally. Switching to **Keyboard / Mouse**, hiding the tab, or leaving the page stops the camera. The arena pauses in the background and resumes in manual mode.

Run `npm test` for the gesture, spell, and Rapier smoke tests. See the [implementation status and manual acceptance checklist](docs/VERTICAL_SLICE.md#implementation-status).

## License

**No license granted yet.** All rights reserved until a license is explicitly selected by the repository owner. Any dependencies and assets need independent license review.
