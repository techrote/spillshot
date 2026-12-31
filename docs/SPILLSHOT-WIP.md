# Spillshot development checkpoint — 2026-12-31 03:16 UTC
Scope: issue #3, successor of the frozen structural destruction draft #7 at
`a81c5d61ac046ee1e3b1b56293c0536fbbd24731`. No merge of #7. Independent
VoxelSand donor lab and destruction controls retained, including the donor notices.

## Trial 03: The Salvage Yard
Default game contains two actual persistent cargo bodies, a shared below-grade
trench, a hinged toy plank and a breakable latch. Mouse/touch gesture and the
two optional hint buttons go through the same collision-clamped ballistic path.
Launch consumes one of exactly three shots, including misses; cancel never does.
A direct hit transfers a bounded fraction of actual incoming momentum to
the cargo body, not a scripted destination. A latch hit releases its hinge,
which rotates under gravity towards a physical stop. On that moving surface,
cargo gains downhill acceleration from gravity. Cargo crosses the lip, falls
to the lower floor, and only scores after its full footprint is inside and
has remained slow on the floor for 0.28 seconds. Scoring is exactly 100 per
recovered identity plus 25 per genuinely unused shot on success.
A bad direct hit may propel a deck pod outside the board: the lost state is
explicit and the now-impossible contract ends. Exhausting all three shots
without full recovery terminates as failed. Retry resets every body, authored
structure, latch, deck, prediction, loft, budget, result and score. Large
motion gates firing; cosmetic debris does not. A real dry trench has an
actual depressed floor in shot collision, matching the cargo's geometry.

## Verified mechanics and limits
The authored toy solver is deliberately constrained: gravity-driven translation,
bounded-angle hinge, floor and side contact, small conservative deck collision
strips, no global 3-D rigid-body engine, no arbitrary supports or reciprocal
impulse exchange between props. Cargo and cosmetic debris are independent; no
claim that fragments push pods. Trench is dry; no water mechanics claimed.
Physical positive witness: Amber direct shot then Teal latch shot (no direct
cargo contact for Teal): 2/2 recovered, 2 shots, 1 saved, score 225. A miss
followed by both returns 200, and three actual empty trajectories fail with
zero score; direct Teal launch can leave board and lose the pod. Resting
cargo must not drift or earn score idle, and rescue cannot count twice.

Legacy version remains available at `?mode=practice`, with the old three
destruction demonstrations; donor lab remains independent at `engine-lab.html`.
Tests preserve #7 first-hit aim, independent joint release, nonpenetrating
roof landing, mouse/touch cancellation and reset.
Final qualification: 47/47 Node tests (38 inherited, nine new cargo tests); JS/Wasm donor comparison passed all seven fixtures at 144 steps, mass 11,858,775 retained in every fixture. Real automated Chromium CPU acceptance passed the previous mouse/touch and structural cases, then actual pointer Amber recovery, ordinary guided latch shot, score 225, full retry, three real misses, failure and retry, with zero uncaught page exceptions. Success and failure screenshots inspected. This is automated browser input, not human play.
Next: issue #4 dry/flow controlled route and physically transported cargo;
prove sealed control and a direct alternative, then issue #5 varied editable
levels and picker. Preserve this exact complete dry loop as a reference.
