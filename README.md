# Spillshot

An isometric destruction game in development. Drop into a small industrial diorama, aim at its weak point, and let the structure do the spectacular part. This repo is a **starter checkout**, not the finished game or a frozen design. The detailed milestones will be agreed separately.

## Run

Node 20+; no installation or build step.

```sh
npm start
npm test
npm run test:wasm
npm run test:browser
```

Open http://127.0.0.1:41877/. The landing page is the **fixed orthographic Spillshot aiming yard**. Pull back from the launcher and release to fire. Use the elevation control to clear foreground obstacles. The page links to the independently runnable **VoxelSand donor lab**, starting with the smaller Classic quarry and JS solver. Use **Breach the dam** and **Play** to see the actual reusable editing and water path. Drag to orbit. The lab camera remains perspective and does not share the fixed orthographic game camera.

## Starting points

| Work | Files to read |
| --- | --- |
| Rendering and hit testing | `src/render.js`, `src/webgpu.js`, `src/world-size.js` |
| Compact/deterministic terrain, materials and flow | `src/sim.js`, `src/terrain.js`, `src/worker.js` |
| Sparse volumes, localized edits and dirty bricks | `src/mega-world.js`, `src/world-worker.js` |
| Existing interaction integration, for reference only | `src/app.js`, `engine-lab.html` |
| New game entry | `index.html` |

Keep the donor lab working so changes to water, edits and rendering can be isolated from game changes. The first playable game scene is a small fixed isometric diorama, independent of the huge Atlas quarry map. Existing blocks and live water are useful; the donor does **not** supply throw physics, a structural support graph, loose rigid chunks, or isometric shot picking. The first gameplay slice implements its own sampled ballistic path and continuous per-step swept collision; later destruction and rigid chunk physics remain out of scope. Do not couple the game to the survey pod, Gatecrash saves, or huge-world defaults.

## Provenance

The lab, sources, test fixtures and compiled Wasm kernel were transplanted from the owner's [VoxelSand-web at `902ebc4`](https://github.com/techrote/VoxelSand-web/tree/902ebc4dc86a290cdbbfb058d2747e1d28a94552). Existing source and material attribution is retained in [the donor notes](VOXELSAND.md). The lab navigation is adjusted to stay on its own entry point. No external assets, private data or deployment configuration were imported.

## Aiming-yard acceptance

The game uses a fixed orthographic three-quarter projection. Press close to the launcher on mouse or touch, drag in the opposite direction of the intended shot to charge, and release to fire. A dashed trajectory, ground reticle and first-solid marker are calculated by the same world-space sample path used for playback. The pier names appear in the prediction and impact readout. Press **R** or **Reset** to retry. **Escape**, pointer cancellation and window blur abort a drag without launching; release outside the board remains captured and fires predictably.

Run `npm run test:browser` with Chrome or Chromium installed (override `CHROME_BIN` if needed). This launches a real headless browser and tests deliberate ballistic hits on both piers, live/prediction agreement, outside release, cancellation and reset. The donor lab remains available at `/engine-lab.html?map=classic&sim=js`.

## Structural destruction (issue #2)

The yard now has a **brittle west pier**, a **steel east frame**, nine individually breakable **decorative infill tiles**, two independently supported spans and a steel rear pier. Actual swept collision identifies the first intact solid before damage is applied. Each shot affects only that part: brittle/infill pieces break on impact; steel takes four hits. Removing a foundation or directly breaking its joint severs its authored support connections. Only parts without a remaining rooted support path start falling. Their rigid box persists while falling, settles on the ground and sheds small fragments. Unconnected neighboring sections remain standing.

Use **Demo: drop west span**, **Demo: local infill hole**, and **Demo: shear west joint** for repeatable real ballistic examples. They choose a physically validated trajectory, then run the same projectile and collision pipeline as mouse/touch. For manual aiming, drag from the launcher; fire more shots or press **R/Reset** to reconstruct the entire scene. The live structural status shows supported, falling and landed states.

Core logic is isolated in `src/destruction.js`, with no donor lab edits or new dependencies. `npm test` includes structural graph and first-contact tests. `npm run test:browser` checks all three destructive examples in a real Chromium session and writes screenshots to `artifacts/`.

Falling sections land on surviving solid tops or the ground. Firing is held while structural pieces move; cosmetic debris does not block shots. The preview refreshes once the structure settles.
