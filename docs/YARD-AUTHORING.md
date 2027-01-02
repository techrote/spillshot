# Data-authored dry yards

`src/yard-data.js` contains four compact data-only dry-stage definitions.
Copy one, change its stable ID, display name, description, help, and toy
geometry; the campaign registry wraps it in a fresh factory. Add an option
with the matching ID/name in the static HTML picker (its exact order is
regression-checked). The first three campaign examples still have their
own existing authored geometry.

- `trench`: x0/x1, z0/z1, negative floor (within the existing board and
  1-unit floor slab); dimensions must contain a cargo cube.
- `deck`: null or x, halfWidth, hingeZ, height, length, maxAngle in radians.
  Positive tilt lowers the front end. Supply a fixed hinge box and at least
  one actual breakable lock (hp 1) if the deck is present; no hinge or locks
  if it is absent. The deck is a bounded gravity hinge, not a general solid.
- `solids`: identifiable AABB game objects with finite min/max, material,
  positive integer hp and display labels. They are individually fixed in
  place until fractured; the authored dry factory does **not** supply a
  new rigid-body solver or arbitrary support graph.
- `cargo`: one or two uniquely identified cubes, start x/y/z, label and
  support ("ground", "deck" or "solid"). The validator checks initial
  contact and refuses incompatible support/height. Actual collection
  requires complete trench containment, settled speed and dwell.
- `hints`: two or three distinct solid or cargo IDs; optional `aimHints` maps
  either to [target x, target z, normalized power, elevation degrees].
  These are only suggested launches. The real collision trace must hit
  the intended ID first; an edited scene that occludes the seed falls
  back to ordinary search. There is no direct trigger or guaranteed hit.

The validator rejects missing/duplicate references, malformed geometry,
invalid bounds and unsupported starts. It does not certify every scene
is winnable, detect every possible solid overlap, or allow arbitrary
launchers, fluid worlds and custom objectives. Authoring is source editing,
not a new interactive editor. Use `node --test test/yard-data.test.js`,
then test new positive and matched negative shot paths and the actual
browser picker/retry. The six authored examples use unchanged scoring,
three-shot budget, physics substeps and real first-contact ballistics.

Baffle Run uses two hits against one actual 2-HP screen and a subsequent real cargo nudge. Removing the screen does not move cargo, and a low approach hits the surviving screen until it fractures. A cargo hint identifies the pod, not a scripted movement.

Cascade Cradle uses a real intermediate support contact: removing the high shelf does not itself recover Amber, which settles on the lower cradle. The lower shelf may also be removed first while the upper one still supports the pod. The third optional hint is only shown for stages with three validated targets; it uses the same swept ballistic path.

Split Chute tests gravity-driven lateral obstruction, rather than a shelf trigger: a downstream wall physically holds Amber on the inclined deck. Its negligible downstream rebound settles at the fully lowered stop, then gravity resumes after real fracture. Teal rolls down its unobstructed lane.

Double Dispatch is a deliberately cargo-only toy yard: two separate ground aprons divide around a central guide into a broad common recessed basin, with intact outer guide rails. Both orders of ordinary cargo transfer physically settle correctly. Its optional two-stage clean dispatch checks actual settled cargo and unchanged guide health; misses or guide contact invalidate only the optional challenge, never ordinary scoring.
