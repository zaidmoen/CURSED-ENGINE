# CURSED ENGINE cinematic graphics pass

## Source and attribution

The foundation branch `feature/small-magic-base-mit` preserves 24 commits from
[the local mirror's origin](https://github.com/alan313313/small-magic).
Mirror HEAD `68edc5eeea55dad98d282f759e35d1a948d430ce` adds six README lines to
[Patch's upstream](https://git.patch.gg/blendi/small-magic) tag `v2.2.1`,
commit `5a8fc4bbdfa75313a2bbb36ab4ffc66a2df4c1a7`. Both tag references were checked
against the respective remotes. The imported Git tree is
`8f1abc800ce0257e67896f4e2dcfbe467d8fd76e`. The separate Reality Collapse
history is available at `feature/reality-collapse-slice`.

Keep [Patch's MIT notice](../LICENSE), [licence notes](../LICENCE-NOTES.md),
[asset credits](../public/CREDITS.md), the CC0 and CC BY texts in public/LICENSES,
and [three-avbd's licence](../vendor/three-avbd/LICENSE) and
[third-party notices](../vendor/three-avbd/THIRD_PARTY_NOTICES.md).
The included recordings are Kenney's CC0 steps and three CC BY 4.0 music tracks
by Kevin MacLeod. The credits identify the tracks, conversions and authors.
The existing build configuration supplies the Three.js notice. Patch's generated
UI artwork remains with the game. The changes add procedural graphics only.
The inherited LICENSE appendix mentions older Rapier and figure paths absent
from this tree. The actual destruction solver is vendored three-avbd.

Mixamo figures and clips and the Sonniss recordings are excluded from the
published history. See [missing assets](../MISSING_ASSETS.md). This checkout
opens the sandbox and uses synthesized spell sounds. The optional duel requires
the separately obtained wizard. Online rooms additionally require Patch.

## Pipeline audit and changes

The existing loop in main.js advances input, movement, spells, fire, destruction
and time history. A WebGL renderer draws the meadow and staff into a half-float
target with mipmaps and depth. page.js then draws one full-screen pass. Building
destruction uses a separate WebGPU compute device. Its poses feed the instanced
draws in ruin.js. The height, burn, frost and growth textures also drive grass,
fire and terrain shading. Time restores world and particle history.

The original fixed 4x multisampling, 4096 shadow map and 24 sun samples gave
little control over bandwidth. All active particle records were uploaded, even
behind the eye. Large translucent clouds, the ray-marched blast, and GPU physics
readback remain potential costs. These are source observations. No hardware
timing was collected.

- **Meadow and architecture.** air.js integrates exponential height fog, adds
  forward scattering and boosts nearby spell lights. GGX dielectric highlights
  supplement painted diffuse lighting on building faces, rock and frozen soil.
  Procedural patina, cooler grass roots, transmitted tip light, a dark solar
  disc and an amber halo tie the meadow to the new sky. PCF shadows remain.
- **Screen effects.** page.js adds foreground rejection for hot-pixel refraction,
  hue-preserving highlight bloom, a cool-shadow and warm-highlight grade, and
  an HDR shoulder. High and Ultra use four nearby depth taps for contact shading.
  Low filters contrast edges. Fog is analytic and contact shading is approximate.
  There is no temporal accumulation or general volumetric light simulation.
- **Destruction.** The blast impulse loop emits bounded, material-tinted dust,
  angular chips and wood splinters with spin, drag and gravity. These particles
  inherit vortex and rewind handling. Terrain fissures follow the existing
  excavation and burn fields, so they recover with the world. These marks are
  shader masks. There is no independent decal database or extra collision solver.
- **Camera.** Explosion narrows the lens during gathering, widens through the
  drop and holds the response for 75 ms after release. Shake uses the direction
  of the strongest blast or singularity and its existing distance falloff.
  The original spell simulation controls hit-stop. The new feedback adds no
  input lock. Reduced motion disables shake, dynamic FOV, giant framing, shock
  displacement, heat refraction and selected flashes. Spell animation, the
  time mechanic, dash movement and some stylized Cleave frames remain visible.

## Sandbox visual checks

For a later visual session, use a clean checkout with Node 24 and a hardware-
accelerated desktop browser. The following commands start Vite for local preview.
They were not run during this source-only pass.

```sh
git switch feature/cinematic-graphics-overhaul
npm ci
npx vite --host 127.0.0.1 --port 5173 --strictPort
```

1. Visit [the fixed High preset](http://127.0.0.1:5173/?sandbox&bare&quality=high&fixed&stats).
   Click into the meadow. Walk with WASD and look with the mouse. Check the sun,
   cloud silhouettes, shadows under the trees, shallow water and distant hills.
   Walk toward the hamlet. Buildings require browser WebGPU support. Check the
   console for shader errors. Resize and verify that the staff remains aligned.
2. Select spells by number. Aim at the same ground, tree or wall for comparisons.
   Reset the meadow with R between destructive tests.

| Key | Action | Look for |
| --- | --- | --- |
| 1 Fire | Hold and release toward a building | Ragged hot filament edges, illuminated smoke, material chips and a scorched surface on burnable ground |
| 2 Frost | Hold over the stream and grass | Angular moving facets in the beam and glints on frozen terrain |
| 3 Wind | Charge and release across trees | Paired streaks and displaced foliage |
| 4 Growth | Hold over burnt grass | Braided green strands, travelling bright nodes and the return of vegetation |
| 5 Explosion | Cancel one charge, then hold through the drop | Six rising seals, solar plasma with 16 moving arcs, compression, shock crest, rolling fire, crater and debris |
| 6 Singularity | Hold near loose blocks, then release | Sheared background, warm and blue orbit bands, captured debris, contraction and ejection |
| 7 Tornado | Hold and steer across the meadow | Spiral bands under the storm, entrained particles and vegetation response |
| 8 Time | Tap to stop, hold to rewind, tap to resume | Gold hand echoes during rewind, returning particles and restored geometry |
| 9 Cleave | Click, drag across masonry and release | Split directional wakes, the original frozen strike, delayed cooling over cut faces and separation |

3. For optional Colossus add `&colossus`, select with the wheel and watch the
   golden staff trail. In a separately provisioned duel, check lightning's
   split edges, rotating ward spokes, illuminated wall stone, paired dash
   streaks and the rising explosion perimeter. These use existing duel rules.
4. Reload with `&reduced` or `&shake=0.35`. Compare Explosion and Cleave.
   The OS reduced-motion preference is read at startup. Shake accepts 0 to 1.
5. Compare the four presets by changing `quality` and reloading. Remove `fixed`
   to exercise adaptation. The stats overlay reports frame rate, frame interval,
   drawing pixel ratio and drawn versus simulated particles. Record the device,
   browser, viewport, preset and frame times before and during a collapse.
   Compare against a separate checkout of the foundation branch at the same
   viewport. Use browser profiling tools for separate CPU and GPU timings.

| Preset | Maximum DPR | Requested MSAA | Shadow side | Sun samples | Distant small-particle fraction |
| --- | ---: | ---: | ---: | ---: | ---: |
| low | 1 | 0 | 1024 | 6 | 42% |
| medium | 1.25 | 2 | 2048 | 12 | 65% |
| high (default) | 1.5 | 4 | 4096 | 18 | 85% |
| ultra | 2 | 4 | 4096 | 24 | 100% |

Every 1.5 seconds, sustained rates below 47 FPS reduce resolution by ten
percentage points down to 70%. Three consecutive windows above 57 FPS restore
five points. Small-particle density tracks resolution and distance. Stable seeds
select visible instances. Frustum rejection and stream compaction happen after
simulation, so hidden particles keep their history. The stats overlay measures
frame cadence including browser scheduling. The 60 FPS goal is unmeasured.

## Verification boundary

Source checks covered Git ancestry and tree identity, license and asset paths,
whitespace, syntax parsing of 175 JavaScript and TypeScript modules, and relative
imports under src. Isolated JavaScript checks with Three.js 0.186.1 exercised
particle culling, expiry and rewind, corona creation and disposal, preset
adaptation and reduced shake, and render-target construction and disposal.
No project compilation, build, shader compilation, browser playthrough, visual
comparison, multiplayer test or performance benchmark was performed.
