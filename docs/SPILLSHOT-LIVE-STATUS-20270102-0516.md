# Terminal live-region accessibility
Exact base 9dc9b2b0ba1cba3b0584c193bca782b69a0c7aa9.

Both the salvage and structural contracts previously rewrote the same
ARIA live-region result and status every animation frame after completion.
Repeated text-node replacement can cause unnecessary accessibility
announcements and DOM work. The small presentation-only helpers now
write text only when changed, set the visibility flag only when changed,
and clear hidden old terminal results on retry. Existing visible strings,
transition times, actual terminal conditions, scoring, controls, and
renderer/simulation code are unchanged. During busy motion the status
also avoids rewriting the same descriptive text.

Actual Cloud Node baseline with the new focused test only: the ordinary
one-action Sluice cargo recovery genuinely reached 150 points and an
unchanged final recovery state, but the next 120 stable frames performed
120 result text writes, 120 hidden writes and 120 status text writes,
failing the zero-change assertion. Corrected exact same test: [0,0,0]
additional writes, exact same native result and score, successful reset
to pristine cargo state, empty hidden result. The existing representative
Tower UI test now also counts terminal live-region writes across 120
stable frames and confirms none, preserving its ordinary native outcome
and local record on reset. The existing directly relevant Sluice UI test
passes. Focused native Node3/3. Host DOM doubles count actual production
setter calls; no claim that a particular screen reader speaks exactly
once. A browser MutationObserver check is staged in the existing ordinary
browser harness and syntax-checked only; Cloud Chromium executable
unavailable, no download retry. No visual or browser runtime claim.
