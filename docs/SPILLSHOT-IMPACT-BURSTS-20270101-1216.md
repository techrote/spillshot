# Material-aware comic impact punctuation — 1 Jan 2027, 12:16 UTC hourly

Exact predecessor draft #8: `b2f853a04285a87b81affd54bfb6c54e07d2011a`.

The already-authoritative real dent/fracture impact receipt now preserves its
kind and actual material in the presentation snapshot. An original shared
world-space mesh adds irregular tapered, two-tone tetrahedral rays for a brief
comic punctuation: ten warm, broad rays for a brittle fracture, five shorter
cool rays for a surviving steel dent. Other known materials use their own
restrained palette. Actual kind defines size/count, actual material defines
hue. The vertices expand and shrink using event age, never wall time or camera
orientation. Expiry is .46 s (fracture) or .28 s (dent), with an explicit cap
of eight events / 80 tetrahedra. Legacy ring-only, invalid, and unknown
material witnesses do not generate fabricated marks. The existing rings are
independent. Ordinary 3D appearance defaults to enabled; disable **Comic impact
bursts** independently. When disabled, no corresponding burst triangles are
generated; preserved Canvas fallback does not render this effect.

Both WebGL2 and WebGPU consume identical added opaque geometry so nearer
solids genuinely occlude it and the existing wet-shell pass composites it
through depth. The rays are decorative not colliders, additional physical
fragments, force, emissive light transport, volumetric smoke, or actual
bloom. No changed shot integration, score, support, damage values, debris
simulation, Blood/Rust/JS choice or fluid transport. Host presentation math
belongs to the existing shared JS renderer, not the portable simulation kernel.

## Qualification

- Node 24.24.0: 22/22 changed-path tests (new geometry, original impact,
  destruction, condition and motion-accents contracts), then 11/11 related
  UI/aim/cargo/shoreline checks. Exact off-state prefix, deterministic facets,
  bounded age, material and kind refusals, true swept dent/fracture receipt,
  state immutability and expiry verified. Git diff whitespace check clean.
- An early Library source + executable fixture checkpoint was retained
  before starting browser qualification.
- Actual Chromium 141.0.7390.37 headless shell, SwiftShader software WebGL2
  and WebGPU, local port-zero server and isolated temporary profile. Run
  `CHROME_BIN=/path/to/chrome REQUIRE_WEBGPU=1 npm run test:impact-burst`.
  Ordinary practice front-pier shot produces observed 10 rays, reinforced
  Baffle Run screen dent produces 5, both expire and reset to zero, in both
  real renderer modes. Actual appearance toggle exercised. No page exceptions
  or substantive console errors. Browser and fixture exit 0.
- Actual framebuffer fixture uses genuine swept front/rear impact receipts,
  preserving kind/material and normalizing presentation point/age for isolated
  comparison (not changed gameplay). At per-channel tolerance 3, both opposed
  orthographic views showed:

| Renderer | Fracture changed px (front/opposite) | Dent changed px (front/opposite) |
|---|---:|---:|
| WebGL2 | 1507 / 1489 | 237 / 236 |
| WebGPU | 1312 / 1323 | 183 / 183 |

  Zero changed pixels outside the bounded center region in all eight
  comparisons; fracture colours predominantly warm and dent colours cool.
  An opaque nearer box leaves actual generated rays fully hidden (zero
  changed pixels), and an expired witness generates zero rays with identical
  pixels. Both controls passed in both opposed views and both backends.
  The four front comparison captures were visually inspected: asymmetric
  golden comic star vs compact blue facets, no artificial background halo.
  `SPILLSHOT_BURST_CAPTURE_DIR` optionally writes the exact fixture captures.
- No Windows hardware-GPU timing, human play, actual ray-traced lighting or
  native Blood compilation claim. No new dependency, published release,
  remote writes or merge.

Next distinct visual effect or eligible portable simulation kernel, not a
repeat of this fixture.
