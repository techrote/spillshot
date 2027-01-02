# Keyboard-only 3D camera controls
Base 4799f38ecaecbe4ffa84be798e77b70912115c77.

The existing orbit/pan/zoom navigation previously required pointer or touch
motion. A canvas-local keyboard listener now offers the same existing
camera behavior without requiring drag gestures: arrows orbit, Shift+arrows
pan, plus/minus zoom and Home restores the view. The 3D board is already
focusable by Tab; an associated visible description explains the mappings.
Browser Ctrl/Alt/Meta combinations, text composition and unrelated keys
are not consumed. The key handler refuses invalid viewport dimensions and
an armed/frozen or currently dragged camera; a failed solver and fixed
Canvas renderer disable keyboard navigation. All motion goes through
existing bounded camera methods and changes no simulation, shots, score,
puzzle definitions, appearance, rendering pipelines, or solver code.

Native Node focus: 13/13 (three new plus existing camera and inspection
contracts and ordinary representative Double Dispatch UI). Actual camera
projection: Shift pan moves a world point exactly 5.5% of the short
viewport dimension independent of backing-buffer pixel scale, preserves
angle, zoom round-trips, Home exactly restores target. Frozen and browser
modified keys refuse without changing camera; actual production entry on
the fixed Canvas fallback has hidden help, consumes zero camera keys and
keeps recovery and structure byte-identical. This is a host DOM double
rather than actual interactive browser. The browser navigation script now
stages ordinary focused CDP key presses and a no-gameplay-change check;
syntax checked, not run (Cloud Chromium executable missing; no download
retry). No graphical/browser/device qualification claimed.
