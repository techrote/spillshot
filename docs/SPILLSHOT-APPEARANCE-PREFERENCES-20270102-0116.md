# Appearance continuity across yards

The 3D appearance panel previously restarted all aesthetic settings when the player switched yards or reloaded the page. It now keeps the chosen lighting exhibit and all fifteen original FX checkboxes in a versioned, browser-local appearance record. The visible **Restore appearance defaults** button only resets these presentation preferences, restores the existing original Workshop daylight preset/all enabled FX, and reports whether storage succeeded. A denied/full store leaves controls usable for this visit. Malformed, oversize or unsupported records use safe defaults; independently mistyped fields fall back without preventing valid known fields. Unrecognized fields are not emitted. The separate campaign record is never modified.

The ongoing camera and full 3D perspective, isometric presentation, solver/backend choice, cargo/structure physics, stage objectives, hint actions, scoring and native Blood/Rust/JavaScript runtime sources are unchanged. The Canvas2D fallback keeps the 3D appearance panel hidden and does not discard stored settings. No cross-machine/cloud sync.

Exact base af1110c40b9c793a3fb019ee066d948f2106ed1b. Local cloud Node v24.24.0: **9/9 focused actual host checks** (three preference schema tests; production game UI control wiring with CPU DOM double; existing tower and sluice UI checks; existing three lighting behavior tests). The new actual game import restores an existing Exhibit preset and checkbox state, changes/saves preset and toggle, restores defaults, and keeps exact recovery, structure and campaign strings plus separate campaign storage unchanged. Denied storage reports visit-only. No actual WebGL frame is claimed from this CPU fixture.

The ordinary offline Chromium/SwiftShader browser smoke is staged in tools/appearance-smoke.mjs. It checks actual render statistics for Workshop/Foundry, shadow and material-print toggles, switching yard, Canvas2D fallback, reload, reset, and untouched campaign/yard, with all non-loopback application requests blocked. Actual cloud launch was attempted, but the installed /usr/bin/chromium wrapper points to a missing /usr/lib/chromium/chromium executable; bundled Playwright browser is also absent. A single official Playwright headless-shell acquisition returned HTTP 403 and was stopped. DevRig offline, no other host or foreground used, no actual graphical qualification. Run locally once a normal supported browser is available:

    node --test test/appearance.test.js test/appearance-ui.test.js test/campaign-ui.test.js test/sluice-ui.test.js test/yard-look.test.js
    CHROME_BIN=/path/to/chromium node tools/appearance-smoke.mjs

No native Blood compilation or GPU/visual claim; no change to solver sources.
