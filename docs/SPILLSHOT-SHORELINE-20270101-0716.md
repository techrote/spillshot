# Wet-edge colour — 2027-01-01 07:16
Exact predecessor a33aadceb1505d9041b47981b771907b91d941fc, draft #8.

A distinct, optional graphic cue makes the actual changing perimeter of the
wet surface legible from the isometric/orbit camera. It uses only the
existing authoritative volume snapshot's exposed top and side-face
intervals, and marks a top edge where the side exposes a vertical step of
at least .035 world units. Equal-height adjacent cells do not receive
artificial grid lines, and a tiny step does not shimmer into a bright seam.
The pale teal strip is at most .062 world units wide or 18% of either
cell dimension, whichever is smaller. This is an artistic wet-edge
highlight, not physical foam mass, simulated wave propagation or
classification of the solid shore material.

The existing top quad is partitioned into disjoint rectangles; corners
belong to exactly one colored patch. There is no extra overlapping water
shell, depth offset, new shader or separate blending pass. Both real
renderers consume the same mesh, existing depth/stencil and material
colours. The independent 'Wet-edge colour' control defaults on in the
3D UI; direct legacy mesh calls default off for exact historical shape.
Water glints, depth colors, transparency, condition and camera controls
keep their independent semantics. Canvas remains the old fixed-view
fallback. No simulation, input, physics, shot, score, native module,
authored yard, donor or Mímir interaction changes.

## Native evidence

28/28 scoped Node tests passed: 4 new, plus existing condition, geometry,
lighting, water boundary and actual Sluice contracts. Synthetic one/two
voxel fixtures use production water-volume extraction; same surface area,
no degenerate triangles, unchanged shared-height join, real lower step,
tiny-step negative, no legacy fabricated rim, exact dry and opaque stream
controls. Normal sealed Sluice has 20 exposed top edges, 21 wet tops,
142 water faces. Turning on trim uses 332 instead of 284 liquid triangles
(+48 triangles, 16.9% of sealed water mesh, no timing claim). An actual
gate projectile first-hit and one resulting fixed fluid tick change the
face/edge witness to 266 water faces, 41 wet tops and 54 edges; no water
buffer modification by presentation. No full campaign replay run.

## Actual isolated browser evidence

Official Chrome for Testing headless shell 141.0.7390.122 from prior
verified isolated workspace (executable SHA256
46475d42ce58639e036618a88df1d454860ab17c5e9c700b5cb81dccc5bb97d5).
Both actual software WebGL2 and software WebGPU initialized and separately
passed; ordinary Sluice checkbox produces 20→0→20 edges with byte-identical
live sealed recovery state. Actual framebuffer for real adjacent full
voxels, at top edge both backends: off [45,105,113], on [77,128,127],
opaque [124,207,200], dry [19,31,38]. Common join/interior unchanged,
outside/dry toggle identical, opaque covering object unaffected. Expected
single 0.55 alpha blend within three channel units, no compounded opacity.
No page exceptions. Reproduce with:
  CHROME_BIN=/path/to/chrome REQUIRE_WEBGPU=1 npm run test:shoreline

No native hardware timing or Blood/Rust ABI qualification: those compiler
executables were absent on the isolated cloud host; no attempt to modify
toolchain or touch another computer. No remote write, merge or deployment.

