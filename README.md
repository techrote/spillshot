# Spillshot

An isometric destruction game in development. Drop into a small industrial diorama, aim at its weak point, and let the structure do the spectacular part. This is a development build, not a finished game. Trial 03 now has a complete dry cargo contract alongside the retained structural practice yard.

## Run

Node 20+; no installation or build step.

```sh
npm start
npm test
npm run test:wasm
npm run test:browser
```

Open http://127.0.0.1:41877/. The landing page is the **orthographic 3D Salvage Yard** (fixed Canvas fallback); add `?mode=practice` for the earlier aiming and structural practice. Pull back from the launcher and release to fire. Use the elevation control to clear foreground obstacles. The page links to the independently runnable **VoxelSand donor lab**, starting with the smaller Classic quarry and JS solver. Use **Breach the dam** and **Play** to see the actual reusable editing and water path. Drag to orbit. The lab camera remains perspective and does not share the orbitable orthographic game camera.

## Starting points

| Work | Files to read |
| --- | --- |
| Rendering and hit testing | `src/render.js`, `src/webgpu.js`, `src/world-size.js` |
| Compact/deterministic terrain, materials and flow | `src/sim.js`, `src/terrain.js`, `src/worker.js` |
| Sparse volumes, localized edits and dirty bricks | `src/mega-world.js`, `src/world-worker.js` |
| Existing interaction integration, for reference only | `src/app.js`, `engine-lab.html` |
| New game entry | `index.html` |

Keep the donor lab working so changes to water, edits and rendering can be isolated from game changes. The first playable game scene is a small fixed isometric diorama, independent of the huge Atlas quarry map. Existing blocks and live water are useful; the donor does **not** supply throw physics, a structural support graph, loose rigid chunks, or isometric shot picking. The first gameplay slice implements its own sampled ballistic path and continuous per-step swept collision; authored local destruction and the bounded cargo physics now extend that path without a general rigid-body solver. Do not couple the game to the survey pod, Gatecrash saves, or huge-world defaults.

## Provenance

The lab, sources, test fixtures and compiled Wasm kernel were transplanted from the owner's [VoxelSand-web at `902ebc4`](https://github.com/techrote/VoxelSand-web/tree/902ebc4dc86a290cdbbfb058d2747e1d28a94552). Existing source and material attribution is retained in [the donor notes](VOXELSAND.md). The lab navigation is adjusted to stay on its own entry point. No external assets, private data or deployment configuration were imported.

## Aiming-yard acceptance

The game uses a fixed orthographic three-quarter projection. Press close to the launcher on mouse or touch, drag in the opposite direction of the intended shot to charge, and release to fire. A dashed trajectory, ground reticle and first-solid marker are calculated by the same world-space sample path used for playback. The pier names appear in the prediction and impact readout. Press **R** or **Reset** to retry. **Escape**, pointer cancellation and window blur abort a drag without launching; release outside the board remains captured and fires predictably.

Run `npm run test:browser` with Chrome or Chromium installed (override `CHROME_BIN` if needed). This launches a real headless browser and tests deliberate ballistic hits on both piers, live/prediction agreement, outside release, cancellation and reset. The donor lab remains available at `/engine-lab.html?map=classic&sim=js`.

## Structural destruction (issue #2)

The yard now has a **brittle west pier**, a **steel east frame**, nine individually breakable **decorative infill tiles**, two independently supported spans and a steel rear pier. Actual swept collision identifies the first intact solid before damage is applied. Each shot affects only that part: brittle/infill pieces break on impact; steel takes four hits. Removing a foundation or directly breaking its joint severs its authored support connections. Only parts without a remaining rooted support path start falling. Their rigid box persists while falling, settles on the ground and sheds small fragments. Unconnected neighboring sections remain standing.

Open `?mode=practice`. Use **Demo: drop west span**, **Demo: local infill hole**, and **Demo: shear west joint** for repeatable real ballistic examples. They choose a physically validated trajectory, then run the same projectile and collision pipeline as mouse/touch. For manual aiming, drag from the launcher; fire more shots or press **R/Reset** to reconstruct the entire scene. The live structural status shows supported, falling and landed states.

Core logic is isolated in `src/destruction.js`, with no donor lab edits or new dependencies. `npm test` includes structural graph and first-contact tests. `npm run test:browser` checks all three destructive examples in a real Chromium session and writes screenshots to `artifacts/`.

Falling sections land on surviving solid tops or the ground. Firing is held while structural pieces move; cosmetic debris does not block shots. The preview refreshes once the structure settles.

### Trial 03 — Salvage Yard
The default game now gives you three shots to recover both cargo pods into the
marked trench. Nudge Amber directly or release the hinged plank below Teal;
gravity and physical surface contact carry the cargo. Only a fully contained,
settled pod counts. Win with two shots for 225 points, including the saved-shot
bonus; a bad nudge can lose a pod and misses consume the budget. Retry restores
the entire authored start. Optional hint buttons fire the same ordinary
ballistic shots as the pointer interface. Open `?mode=practice` for the earlier
unlimited structural-destruction demonstrations (including the two independent
span connections). The original VoxelSand donor lab remains independent.
See [development checkpoint](docs/SPILLSHOT-WIP.md) for evidence and limitations.


### Trial 04 — Sluice Yard
Open the **Try the wet sluice yard** link from the Salvage Yard, or run the local entry
with `/?mode=sluice`. One cargo sits on a clay-supported tilting deck beside a
contained cistern. Hit the actual gate to drain the cistern; the visible donor
water must reach and erode the packed footing before the hinge drops. The
remaining unbonded clay slumps through the donor grain solver, and gravity
moves the cargo towards the trench. A separate direct nudge can recover the
same cargo with the cistern completely sealed. Both strategies use a real
shot and only pay once the pod is fully contained and settled. Three shots,
the same score and retry controls, and exact authored reset. The dry yard and
`?mode=practice` remain available. The small grid uses the original JS donor
transport and edits rather than a giant second quarry or a timed event.

### Nine-yard campaign (issue #5)
Choose a yard with the selector above the canvas: **Breaking Yard** (separate
three-shot structural contract), **Salvage Yard** (the retained default),
**Sluice Yard** (the retained wet contract), **Twin Lock** (two breakable locks
on a shared deck), **Drop Gantry** (two independent gravity drops), **Baffle Run** (reinforced screen then horizontal cargo transfer), **Cascade Cradle** (a falling pod caught by a lower shelf, then separate apron cargo transfer), **Split Chute** (tilted cargo caught by a reinforced stop), **Double Dispatch** (two independent ground-apron cargo transfers with an optional undamaged-guide challenge), or the unlimited structural
practice sandbox. Every yard is selectable immediately. A successful
contract enables the next yard; your best score and shot count stay on this
browser, including across retries and reloads. Practice and failed attempts
do not award progression. All nine local wins reveal the campaign completion total and replay link. Clearing the final yard out of order instead links to the first unfinished yard. If browser storage is unavailable, the game still
runs and tracks bests in memory for that page.

Stage registration is in `src/campaign.js`. Six authored dry stages share the
validated data-only definitions and factory in `src/yard-data.js`; they have
independent editable boxes, cargo and trench geometry, an optional hinge/
deck, finite health, lock references, and at most two cargo pods. Existing
geometry remains in `src/destruction.js`, `src/salvage.js` and `src/sluice.js`.
See [dry yard authoring](docs/YARD-AUTHORING.md). A genuinely
different solver/launcher requires an explicit game adapter; the registry
does not yet support arbitrary geometry, launcher locations or objectives.
Add matching selector entry and objective handling, simulated positive and
negative controls, and browser smoke coverage. Start with a small authored
world rather than expanding the donor lab or duplicating a stage.

## Private offline evaluator

Extract a complete source ZIP into its own folder. Node.js 20+ and a modern
browser must already be installed; nothing is downloaded or installed by
the evaluator. On Windows double-click **Open Spillshot.cmd**, or on any
platform run `node tools/open-evaluator.mjs`. Keep the terminal open while
playing; Ctrl+C stops the localhost server. The launcher opens only the
server it started, never a different checkout already occupying its port.
If the default port 41877 is occupied, close the other server or pass an
alternate port (e.g. `node tools/open-evaluator.mjs 41911`). The manual
`--no-open` option prints the same local URL without opening a browser.

Choose any of the nine numbered campaign yards in the picker; use the
unlimited practice mode to experiment without scoring. Browser bests are
stored locally, per browser profile and address (including the port), so use
the same address for repeat sessions. No account, remote scores, network
access, npm install or build step is required. The separate donor lab opens
from the game header. The package includes the existing donor attribution
and source; the local game isn't a public release.

To reproduce an exact committed source evaluator, run
`git archive --format=zip --prefix=Spillshot/ -o Spillshot.zip COMMIT_SHA`
in a full source checkout. Record the commit and tree
(`git rev-parse COMMIT_SHA^{tree}`) and archive SHA-256. No generated build,
dependency cache, or browser save is included. This package is a portable
source evaluator, not a bundled Node.js/browser installer.

### 3D renderer controls

The ordinary game entry prefers the actual **WebGPU** mesh renderer if the
browser can initialize it, then **WebGL2**, then the labeled fixed **Canvas 2D**
fallback. The viewport identifies the backend really in use. Append
`?render=webgl` or `?render=canvas` (use `&render=...` when choosing a mode)
to choose a fallback explicitly. Drag background to orbit, wheel to zoom at the pointer, Alt/middle drag to pan, Shift/right drag to lift the pivot, or use Home camera. A two-finger gesture pans with its midpoint and zooms around it. Navigation is bounded; Home restores the whole board. While aiming,
the view is held; a second finger cancels the armed shot safely. Keyboard-only camera navigation is available when the 3D board itself is focused: arrows orbit, Shift+arrows pan, +/− zoom and Home restores the view. These keys never enter gameplay and do not capture browser shortcuts. The **Locate object (3D)** panel centers the camera on the launcher or an actual current contract object, independently of aiming. It leaves zoom and orientation unchanged, retains recovered cargo at its new location, and marks removed/lost objects unavailable. It is hidden in fixed Canvas mode. In 3D the
appearance panel selects Workshop daylight, Amber foundry, Wet cyan exhibit
or Classic flat. The first three shade actual world-space face normals, with
projected near-contact shadows on receiving terrain slabs. Semantic cargo and
launcher hues remain identifiable in all looks. The independent shadow, wet
glints, stencil-guarded translucent water, structural seam and impact pulse
switches never change gameplay. Comic impact bursts are a separate depth-tested
option: actual fractures emit a broad warm star, while a surviving steel dent
emits fewer short cool facets; material and impact age are presentation-only.
Classic flat retains the earlier palette and
has no projected-shadow layer. Water compositing
uses the nearest visible live-filled shell over opaque depth, preserving the
untinted silhouettes of objects closer than the water and revealing tinted
geometry behind it. Uncheck translucent water for the cheaper opaque mesh.

`npm run test:render` uses Chromium for a focused real-browser renderer
witness; `npm run test:looks` checks the new look controls and real framebuffer
shadow pixels. Pass `CHROME_BIN` for an existing browser and `REQUIRE_WEBGPU=1`
to require actual WebGPU instead of accepting fallback. Software WebGPU
qualification is not a native GPU performance measurement.
Use `npm run test:impact-burst` for actual shot-triggered comic FX and
framebuffer occlusion, colour and expiry controls on both 3D backends. The current
water look is a cel-shaded, depth-aware translucent mesh surface, not the
planned true volume optics, refraction or physical absorption.
