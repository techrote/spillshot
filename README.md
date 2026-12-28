# Spillshot

An isometric destruction game in development. Drop into a small industrial diorama, aim at its weak point, and let the structure do the spectacular part. This repo is a **starter checkout**, not the finished game or a frozen design. The detailed milestones will be agreed separately.

## Run

Node 20+; no installation or build step.

```sh
npm start
npm test
npm run test:wasm
```

Open http://127.0.0.1:41877/. The landing page links to the **VoxelSand donor lab**, starting with the smaller Classic quarry and the JS solver. Use **Breach the dam** and **Play** to see the actual reusable editing and water path. Drag to orbit. The lab camera is deliberately still perspective; it is not the planned Spillshot viewport or controls.

## Starting points

| Work | Files to read |
| --- | --- |
| Rendering and hit testing | `src/render.js`, `src/webgpu.js`, `src/world-size.js` |
| Compact/deterministic terrain, materials and flow | `src/sim.js`, `src/terrain.js`, `src/worker.js` |
| Sparse volumes, localized edits and dirty bricks | `src/mega-world.js`, `src/world-worker.js` |
| Existing interaction integration, for reference only | `src/app.js`, `engine-lab.html` |
| New game entry | `index.html` |

Keep the donor lab working so changes to water, edits and rendering can be isolated from game changes. Build the first game scene as a small fixed isometric diorama, not on the huge Atlas quarry map. Existing blocks and live water are useful; the donor does **not** supply throw physics, a structural support graph, loose rigid chunks, or isometric shot picking. Leave those to the game implementation. Do not couple the game to the survey pod, Gatecrash saves, or huge-world defaults.

## Provenance

The lab, sources, test fixtures and compiled Wasm kernel were transplanted from the owner's [VoxelSand-web at `902ebc4`](https://github.com/techrote/VoxelSand-web/tree/902ebc4dc86a290cdbbfb058d2747e1d28a94552). Existing source and material attribution is retained in [the donor notes](VOXELSAND.md). The lab navigation is adjusted to stay on its own entry point. No external assets, private data or deployment configuration were imported.
