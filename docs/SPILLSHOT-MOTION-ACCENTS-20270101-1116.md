# Motion accents: repeatable native browser proof (1 Jan 2027, 11:16 UTC hourly)

Source baseline: draft #8 `0e9472f3e2007df28354168d3d81538e3b9b446a`. Its motion-accent source survived the earlier CloudPC reset; the corresponding browser fixture did not. This checkpoint restores a source-controlled, independently runnable acceptance script without modifying simulation, rendering, default settings, material code, or earlier test assertions.

Run `npm run test:motion-accents` from the repository. Set `CHROME_BIN` to an installed Chromium-compatible browser if needed, and `REQUIRE_WEBGPU=1` to require a real WebGPU adapter and pipeline rather than accept a WebGL-only test. The script opens a unique temporary headless Chrome profile and local port-zero server, and closes these on completion. The CI workflow is unchanged.

Evidence:
- Node 24.24.0 Linux: `node --check tools/motion-accents-smoke.mjs` and `node --test test/motion-accents.test.js`, both existing focused tests passed. Exact manifest was made durable before undertaking browser verification.
- DevRig, Chrome 159.0.8154.113, Node 24.21.0, isolated headless browser with SwiftShader flags (software renderer, **not GPU timing**), exact baseline and both changed source hashes verified. `REQUIRE_WEBGPU=1` returned exit 0. Ordinary practice path on WebGL2 and WebGPU: initial/off/landed/reset zero streaks, actual authored front-pier shot released the span and produced live observed motion peaks 9 and 11 respectively, then landed and reset. Peaks are observed frame maxima and not deterministic simulation assertions.
- Actual framebuffer fixture on both backends retains a falling roof-left part's simulation-derived velocity after a physical front fracture and four 0.08-second steps. Only presentation bounds are relocated to isolate the strokes; no altered physics output enters the actual game. An orthographic front view and opposite view each compare off/on images (per-channel tolerance 3): WebGL2 162 changed pixels in each view, WebGPU 80 changed pixels in each; zero outside the expected stroke region. With an opaque nearer blocker, both still report two generated marks but **zero changed pixels** at both angles. Stationary negative has no marks and zero changed pixels at both angles. No page exceptions, actual adapter and both draw paths exercised.
- The test is a repeatable software-rendered browser/occlusion proof, not human play, hardware GPU performance, full arbitrary orbit qualification or Blood/Wasm compiler evidence. Existing solver and geometry source remain untouched; no new runtime behavior claim.

Next: choose a new substantive renderer effect or native Blood parity tranche rather than replaying motion accents again.

