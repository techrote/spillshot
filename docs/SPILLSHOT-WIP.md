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


## 2026-12-31 04:16 — Trial 04: The Sluice Yard (issue #4)
Exact predecessor: `af16ba02a3d1850ae6c093a97c8fecae7cf83826`, stacked #8.
The optional second playable yard at `/?mode=sluice` embeds the same classic
donor water/grain transport in a 32 × 16 × 32 aligned grid (16,384 voxels,
0.4 world units per cell). The original classic-sized quarry and lab are
retained; the shared cut and awake-chunk path works with either size.

- **Sealed control:** exactly 26,775 fractional water units remain in the
  tank; 15 gate cells, two continuous clay support columns and eight packed
  cells stay intact. No water reaches the foot, no erosion, no cargo motion.
- **Indirect positive:** ordinary swept first-hit at the real cistern gate
  cuts exactly 15 cells through the shared donor edit. The actual water mass
  then moves into the channel, contacts exposed clay, and the unchanged donor
  wet-contact erosion law converts two packed cells. Both continuous support
  paths fail. The remaining six unsupported upper packed cells are explicitly
  loosened to SAND through the donor edit/wake path; the donor then moves the
  grains. All eight clay/grain cells are conserved. The deck rotates under
  gravity, cargo rolls and settles physically in the trench without a direct
  nudge. At terminal state water totals 26,775, 24,981 outside the cistern;
  one real shot earns 150 points. No scripted success timer.
- **Matched negative:** remove only initial water from an otherwise identical
  test fixture. The same ballistic gate cut does not erode or release the
  footing, cargo remains on the deck, and there is no result.
- **Direct alternative:** an actual low arc hits the Copper cargo, transfers
  bounded incoming impulse and settles it in the same trench, 150 points in
  one shot with all 15 gate cells, both support contacts, and zero escaped
  water. This is the same level, not a separate easier mode.

A side footing and clear lane on the deck avoid jamming the cargo against
the moving clay: initial central footing trial did jam; the settled geometry
was revised rather than bypassing solid collision. The first tank fixture
also leaked into the trench from an accidental shared floor cut; narrowed
trench now seals the exact volume. Wet solver runs at 30 Hz independently of
render cadence. Fractional water surfaces come from live donor mass; water
and sand movement are real, but there is no reciprocal liquid–rigid-body
momentum solver: water's causal role is to wet/remove bonded clay contact,
and the retained miniature gravity hinge/cargo model drives recovery.
The terrain's rigid-contact loss and slumping are scoped to this authored
footing, not an arbitrary voxel structural solver. All geometry remains
source-authored; no claim of a general-purpose editor yet.

Actual tests: seven focused native Node cases (sealed/empty matched controls,
native exact gate cut, water and clay mass, both solved routes at 30/60/120 Hz,
three genuine misses, reset, bounded grid), one CPU DOM/Canvas contract test
of the ordinary wet entry, HUD, real hint shots, result, and retry, with the
47 inherited tests retained. Classic donor Wasm/JS seven-fixture comparison
retains identical mass at 144 steps. Added a real Chromium pointer/breach,
direct alternative, reset and native screenshot scenario to the existing
browser acceptance suite; cloud Chromium executable is missing after its
workspace reset, so the new browser scenario has **not been executed**
and the DOM check is not a visual or human play claim. Next: actual
browser qualification when available, then issue #5: authored stage picker
and a substantial varied stage set, preserve the complete dry/wet loops.

## 2026-12-31 05:16 — Issue #5 campaign checkpoint
The three existing solver-backed yards now have an explicit registry and
stage picker. The existing dry salvage and wet sluice contracts are unchanged;
unlimited practice remains selectable and never awards progression. A
separate three-shot Breaking Yard contract asks for a physically settled west
span in the lower yard while preserving the east bay. The physically valid
0.2-unit landing on an intact joint qualifies; the joint-only high landing
does not. Real misses use the three-shot budget; retry restores the original
world without erasing earned scores. Successful contracts record best score
and shots locally; failed or worse attempts cannot replace them, and blocked
storage safely falls back to in-memory state. Next-stage links appear only
after a genuine win. All three yards are available without a lock.

Tests: 59 Node tests (55 retained, 4 new), unchanged 7-fixture donor
Wasm/JS comparison, including exact retained Sluice state and DOM smoke.
The new tests cover real tower ballistic fracture and settling, failure
without progress, best-score validation and UI selection/next-stage/retry.
Extended the browser suite with campaign selection, true structural outcome
and cross-stage persistence. Cloud Chromium wrapper points at a missing
executable, so real browser acceptance is not claimed from the Node checks.
No dependencies added. Next: actual browser qualification and a deliberately
different authored geometry with explicit stage-data adapters; this is not
yet a generic arbitrary-layout editor or six-to-eight stage campaign.

## 2026-12-31 06:16 — Issue #5 two data-authored dry yards

Base bb1d51d2676a924b092f6883992282378dfa40a4. Added two distinct
stages to reach five selectable campaign yards (plus unlimited practice).
Twin Lock has two independently breakable lock objects, either alone
retains the wide gravity deck with both pods; either order of two real
swept impacts removes both contacts, then gravity tilt rolls both pods
into the basin and yields 225 points. Drop Gantry has no deck: independently
fracture two elevated support ledges, with the other cargo remaining fixed
after the first hit. Actual stepped gravity, containment and dwell deliver
each pod to the recessed basin; both untouched cargo and intact gantry
frame controls pass. The former shelf contact must be invalidated at impact
or a shot can be offered in the one-step window before the fall; fixed by
checking real remaining solid support, not injecting downward velocity.

A compact source-editable data format with validation constructs both
yards, chooses actual scope-specific collider/render geometry and can use
verified aim seeds with swept-trace fallback. No donor changes, no generic
editor claim. Stable IDs, malformed/duplicate/out-of-board/unsupported
starts, both lock orders, pristine idle, physical negative and three-miss
failure covered. All 64 Node tests and seven retained donor Wasm comparisons
passed (each retained 11,858,775 units). Browser suite now covers both
new stages, one-lock guard, separated collection, next-stage, persistence
and retry. Cloud local Chromium binary missing; DevRig browser qualification
will be reported independently on exact published tree, not inferred from
Node. Next: a sixth yard with a genuinely different physical interaction
rather than another lock or water fixture, possibly movable physical
counterweight/contact transfer; validate actual causal behavior before
expanding the roster.

## 2026-12-31 08:16 — Cascade Cradle (seventh yard)

Base eb5c4781fff8f43e21f48e61947a0ef204b7cfcc.
A stacked-shelf stage distinguishes actual intermediate support from a
triggered pickup. Upper shelf fracture frees Amber at its original place;
gravity drops it 1.44 game units onto an intact lower cradle, where it
rests indefinitely with no collection/dwell. Removing the remaining shelf
drops it into the basin. Teal stays at its independent apron until a real
nudge recovers it. Both shelf orders work, three-shot score 200; the
partially complete control with an intact lower cradle recovers 1/2 and
fails after its third shot. No new rigid-body machinery or injected forces.
Optional third hint uses existing exact swept first-contact validation and
is only visible for stages with three targets. Existing two-hint yards
retain their controls. Campaign progression and reset are independently
covered. No donor or prior #7 changes.

## 2026-12-31 09:16 — Split Chute and campaign finale

Base 43b4fbed1ac73b7403bc14909aba4b22b0190a1b. One chute lock releases a
two-lane inclined deck; Teal rolls into the basin, Amber is physically
caught at z=1.52 against a reinforced wall. The original tiny repeated
rebound would keep the yard marked moving indefinitely. Settle negligible
downstream rebound only at the fully lowered deck when a real surviving
wall contact exists; no velocity injection or cargo status shortcut.
The first dent does not recover the trapped cargo; actual fracture allows
gravity to resume and recover Amber. The reverse order also succeeds; the
one-dent negative control fails 1/2. All eight yards now have a compact
local summary and expandable personal records; the final yard links to
the first uncleared yard or offers replay when all eight are cleared.
Previous yard layouts, donor and PR #7 remain unchanged.

## 2026-12-31 10:16 — terminal verdict and manual aim polish

Base 18dfc552dcad3039d68a34ac6833fb961d86913c. Hosted PR run
52939031617 failed at the third Salvage miss's result assertion; push run
52939025756 and the preceding DevRig acceptance passed. The browser frame
steps recovery before resolving the projectile. Immediately after the final
miss it can publish all three shots expended with no flight or moving cargo
before the next recovery step computes its terminal verdict. The corrected
observer keeps all three real pointer misses, waits at most five seconds for
either terminal verdict, and asserts failure, zero score/recovered/remaining,
visible Retry and successful reset. This deliberately preserves the negative
control and game timing; the correction is to the acceptance check only.

Initial, ordinary idle and authored campaign aiming guidance now explicitly
says to pull back from the launcher opposite the intended shot, instead of
dragging to a target. The final Split Chute stage uses a fixed normalized
pullback touch gesture (60-degree elevation, no hint button or runtime aim
search) to fracture the visible lock. The actual first-solid preview, live
fracture and Amber catch are asserted before the two stop impacts. No physics,
stage geometry, scoring, campaign count, donor or PR #7 change.

Validation: Cloud native Node 68/68; all seven 144-tick donor JS/WASM
comparisons passed, 11,858,775 units each. DevRig installed Chrome headless
CDP browser acceptance exited 0, with all original player-input controls,
three-miss result + Retry and full eight-yard campaign passed, including
the new manual-touch lock strike and terminal campaign replay link. No page
exceptions; candidate's three source Git blob hashes verified after normal
Windows CRLF checkout conversion. This is actual browser integration with
simulated touch input, not human touch or native touchscreen evidence.
Hosted checks must run at the new published head; no claim yet.

## 2026-12-31 17:16 — WebGPU tabletop mesh and state-linked surface FX
Exact predecessor: `3f4829bbb912643adac1b895424279ad42564683`, tree `faae0b088c2577b5f8a36ff28560b0e011628b1d`. Stage A's previously blocked actual browser witness ran on the existing official Chromium 141 headless shell from the isolated StepSculpt workspace. Full inherited browser acceptance completed all eight numbered yards plus practice, actual pointer/touch, rotated rear prediction/hit, true two-finger cancel and wet gate recovery, zero uncaught exceptions. That receipt is for the exact predecessor, not a repeated full route test of the new renderer.

New Stage C mesh entry consumes shared authoritative world geometry regardless of actual WebGPU or WebGL2 renderer, uses the same world-space shot/camera and depth-tests the terrain, structures, liquid and trajectory in one pass. Native WebGPU has separate triangle/line pipelines with depth attachment rebuilt on resize; it falls back to a fresh WebGL2 surface on refusal or device loss, not a silent change to the simulation. Live fill alone marks its top surfaces for cel wave bands and glints (no artificial full-board water plane). Fracture events emit only bounded transient accents, and three independent visual controls separate water, seams and pulses. Existing campaign, solver and donor lab rules remain intact; no Blood/Rust compiler or native ABI 4 result is claimed.

Qualification: 79/79 native Node tests (76 retained, three geometry/state-derived FX controls); focused real browser receipt on Chromium software WebGPU with 21 sealed wet top faces, optics off zero without altering game state, true orbit and actual one-shot 150-point wet cargo recovery; explicit GL and Canvas paths with exact sealed starting state, intentional adapter refusal, pipeline failure after a real WebGPU context claim and actual app-owned device loss with armed-shot cancellation. The first dry-browser trial exposed that the inherited visual effect list recorded dents only; real fractures now emit the same non-physical local marker, verified by physical support outcome and pulse expiry. See the Stage C plan for remaining genuine voxel-volume optics, antialias/quality tiers, hardware cost, and native wet backend work.

## 2026-12-31 18:16 — depth-correct tabletop water-shell compositing
Exact predecessor: `8c5b4d0dcb7aabefaf36ebfe1834d2be5e2af5ce`, tree `059fd635c3a560c05f048e62e7e2e5f4aa4a599d`. No physics, score, scene layouts, input, donor lab, campaign or ABI edits. Shared render geometry separates actual fill surfaces from opaque mesh. Depth-only prepass to combined depth/stencil followed by equal-depth stencil-consumed fixed-alpha color pass (0.55) tints visible behind-water geometry once and leaves foreground intact; ordinary seam/trajectory lines remain depth-aware. Glints and translucency independently selectable; opaque toggle skips both liquid draw calls; dry yields no liquid buffer. This is nearest-shell blending only, not true ray traversal, refraction or volumetric attenuation.

80/80 Node, including existing physical fracture/optics controls and new exact shared stream/coordinate controls. Chromium 141 headless software WebGPU actually initialized; actual Sluice start 21 wet tops/126 shell face quads, opaque toggle zero shell face quads and both appearance toggles identical sealed physics state; actual orbit and one-shot recovery 150; explicit GL/Canvas, injected startup failure and real device-loss cancellation still pass. New actual controlled framebuffer proof on both WebGL2 and WebGPU: rear orange solid dry RGB [174,111,50], tinted rear [104,116,92], foreground [174,111,50] unchanged, opaque [48,120,126] hides rear, identical overlapping duplicate shell produces exactly the same RGB as single. No exceptions. Full Chromium test port initialization failed on first attempt; the existing pinned headless shell worked. Browser receipt is software renderer qualification, not hardware or human play. No native Blood/Rust executables available here. Next real volume/optical path or distinct curated looks, and actual native ABI 4 qualification once supported. No release/merge.

## 2026-12-31 19:16 — world-space cel light and projected contact illustrations

Exact predecessor: `c23324c3fdca46da5934af951aeb318e803e9392` (frozen stacked #7 predecessor unchanged). Three original curated light looks (Workshop daylight, Amber foundry, Wet cyan exhibit), actual oriented face normals including rotated/hinge faces, directional quantized bands, and a restoration Classic flat option. Geometry-only optional near-contact silhouettes derive from the current scene caster positions and orientation, clip to the actual receiving floor/trench rectangles and use existing depth; fixed tint avoids compounding overlapping shadows. No shader/mesh positions or input physics changes, no arbitrary background masks, no shadow triangles in Classic or with the switch off. Water glints, shell translucency, seam and impact checks remain independent. This is actual mesh/scene lighting and a bounded receiver-projection approximation, not full dynamic shadow mapping, volumetric or raycast optics.

Initial visual review found the colored cyan key muted Amber puzzle cues. Refined key brightness and preserved functional material hues with neutral directional intensity; exact final requalification passed 83/83 Node. Adding the appearance select exposed that the old campaign parser matched every HTML option; scoped it to the actual campaign picker while keeping identical required IDs (no gameplay relaxation). New `npm run test:looks` uses real Chromium 141 software WebGPU and WebGL2: initial 294 lit faces / 28 shadows / 21 wet tops, all presets/shadow-off preserve the exact sealed recovery state, actual one-shot sluice recovery still 150. Both real framebuffer samples: Foundry projected floor [130,134,106] becomes [41,46,45], unrelated floor and actual foreground caster unchanged; Workshop changes caster to [254,145,59]. Six actual viewport captures retained privately; no hardware performance or human-play claim. No native Blood/Rust compiler available, no new yard or donor changes. Next: true state-derived fill volume/surface composition (rather than repeating shell witnesses), or real ABI 4 port qualification when toolchain available.


## 2026-12-31 20:16 — screen-plane pan and pointer/midpoint-anchored navigation

Exact predecessor `5e4dc71e6198a98e3e0c1c9f343e24ef9c7b2485`, reconstructed tree `21294d8ef25e0158f6df9ea73c78d819a5b05c91`. Distinct camera ergonomics: Alt/middle drag moves pivot in its current screen plane; scroll anchors zoom at the cursor; two-finger pinch follows midpoint translation then anchors zoom to it. Target/display radius and pivot retain the same damped easing. Unclipped stable orientation keeps anchor through the transition; orbit-in-progress or pivot clamps can limit this. Explicit middle/Alt on launcher routes to pan instead of aim, Shift/right remains lift, small pan/lift gestures never focus. Actual aim freezes camera, pinch cancels inherited shot and rebaselines pair changes. No physics, score, renderer, campaign, authored yard, native solver/ABI or donor changes. Static Canvas fallback remains fixed.

85/85 Node host contracts (two new multi-angle pan/zoom easing and frozen/invalid/bounds/Home tests), plus targeted local actual software Chromium 141 CDP navigation script. Initial browser attempt already passed real wheel/middle/Alt, moving pinch cancellation and off-home ordinary rear impact, but fixed 1.4-second Home wait under software rendering observed radius 0.9924 rather than within .005; changed only the observer to bounded convergence with original tolerance, never accelerated the camera or weakened gameplay. Final actual software WebGL2 browser witness exit 0: real wheel anchor drift 0.22 / 0.35 CSS pixel, radius 0.7004; actual midpoint pinch moved the anchored point +24.97/+11.99 CSS pixels versus +25/+12 input, radius 0.7307; real middle and Alt drags on the launcher preserved all structure state, camera freeze preserved armed preview, pinch consumed zero shots, ordinary panned/zoomed pullback predicted and physically hit Rear pier exactly once. Home converged, fixed Canvas fallback intact, zero page exceptions. Run CHROME_BIN=/path/to/chromium npm run test:camera. No human touch, Windows/native GPU timing or compiled Blood/Rust claim.

## 2026-12-31 23:16 — full state-derived liquid boundary geometry

Exact predecessor `4dda26af43b311e0e8132813b144d17d19259ea2`. Previous 3D water boxes showed only each column's highest wet voxel (21 boxes in the sealed 105-voxel cistern); lower volume was invisible to side cameras. New 3D-only snapshot emits the true mass-derived height of every occupied voxel, omits both shared faces of equal adjacent fills, clips a taller cell's side against the actual lower neighbouring fluid height, removes horizontal internal faces where vertically touching, and retains exposed fractional gaps. Sealed cistern: exact 105 occupied cells, 21 visible upper faces, 142 exterior quads versus 630 naive six-face quads (77.46% fewer); unlike the prior 126 quads this includes the lower filled volume. Actual visible-geometry triangles reproduce the analytic union area for adjacent and unequal cases (no degenerate triangles). The existing nearest-shell color/stencil blend remains, so this is not volumetric ray traversal, true light absorption, refraction, or hardware timing. Opaque and translucent use identical boundary coordinates; glints only mark emitted top faces. Canvas retains its previous top-only lightweight fallback. No physics, solver ABI, score, layouts, camera, control, or donor lab edits.

Exact Node suite: 89/89 passed, including four new focused boundary tests, retained actual sealed state and wet recovery conservation/control contracts. Browser smoke `npm run test:water-boundary` is a focused software-renderer fixture with actual 2x3x1 filled grid and matched former top-only shell, foreground/behind-color pixels at upper and lower depths, single-alpha blend, and actual 22-vs-12 quads. It is syntax-checked, not runtime-qualified: CloudPC `/usr/bin/chromium` wrapper timed out before DevTools, then diagnostic reported missing `/usr/lib/chromium/chromium`. No installed supported browser binary/compiler was available in this workspace, and no owner machine or foreground was touched. Next run actual browser fixture on a supported isolated host; do not infer runtime GPU or hardware performance from CPU geometry tests. Keep Blood/Rust ABI work explicitly unqualified.

## 2027-01-01 00:16 — state-derived water depth colours

Exact predecessor `6617d8893d685f0c19686b0101f2470a923f1764`. A distinct optional shared renderer cue adds actual contiguous vertical water-column bounds to every occupied voxel, computed in one column pass. A fractional upper voxel terminates its run; an air gap never contributes fictitious depth. Top colours use actual column thickness, and sides additionally use distance below the contiguous surface. Matching side vertices along adjacent touching quads receive identical depth colour. Deep water shifts toward cool, dark teal, shallow sheets preserve lighter colour. No additional geometry, raymarching, shading stages, vertex layout, alpha, simulation, scoring, ABI, donor or camera changes. The explicit **Water depth colours** toggle independently restores the flat colour; glints and translucency remain independent. Both actual raster backends consume the same tinted vertex stream. This is an artistic visual depth cue only, not optical path length, Beer-Lambert transmission, actual refraction or volumetric light transport.

92/92 host Node checks passed, including 3 new focused checks: actual equal-height shallow/deep columns, fraction/air gap isolation, continuity of side colour across a wet voxel seam, sealed cistern 142 tinted faces vs 0 with switch disabled, exact identical positions, unchanged opaque solids/lines/glints and unchanged native game state, no fabricated tint for legacy or invalid metadata. Actual DevRig isolated headless Chrome 159.0.8154.113, software SwiftShader WebGL2 AND software WebGPU, both passed. Ordinary live sealed Sluice checkbox enabled 142 tinted faces, off 0, back on 142, always byte-identical recovery state. Matched actual framebuffer on both backends: opaque foreground RGB [174,111,50] unchanged; behind-water lower sample flat [104,116,92] vs depth-coloured [92,99,94], upper flat [104,116,92] vs [98,107,93], 22 true shell quads, one expected alpha blend. Cloud wrapper did lack its executable; qualification was then completed on DevRig without owner foreground. No hardware GPU timing or compiled Blood/Rust claim.

## 2027-01-01 08:16 — cargo status face badges

Exact predecessor `2da32fa5989dcaaff797f7be88f997c60b975c10`. A default-on independent 3D appearance option adds high-contrast diamond and check silhouettes on the top and four exposed faces of actual cargo. Only the authoritative available/recovered state produces a glyph. A direct physical nudge does not turn the diamond into a tick until settled collection; lost cargo is absent. Face-local geometry follows the actual pod, uses existing opaque depth and does not appear through blockers. No geometry enters the collision/aim/score state, and the Canvas fallback stays unchanged. No puzzle stage, solver, controls, donor or campaign edits.

32/32 scoped native Node checks passed including actual direct collection, actual lost-cargo negative, translated face registration, toggle identity, malformed/noncargo negatives, unchanged orbit and eight stages. Actual isolated DevRig Chrome 159.0.8154.113 (executable SHA256 15462c6d9bfd83f047f47944637c605a0493e0dd973007d936a36678d6c001d4), both software SwiftShader WebGL2 and software WebGPU, passed. Ordinary live two-cargo UI badges toggle 10→0→10 with byte-identical recovery state; real direct shot then settles one cargo. Independently controlled actual framebuffer changed precisely 10,800 pixels within the pod and zero elsewhere on both backends. Explicit recovered vs available glyph produces a perceptibly distinct pixel silhouette even with the same base colour; untagged and occluded fixtures are pixel-identical with the feature on/off. No page exceptions. Reproduce CHROME_BIN=<existing Chrome> REQUIRE_WEBGPU=1 npm run test:cargo-badges. No compiled Blood/Rust or hardware timing claim.
