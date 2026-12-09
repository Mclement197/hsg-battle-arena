# Character-specific pixel contact cues

These are presentation-only drawings on the existing camera-projected, one-third-resolution 2D canvas. BattleEvents admits only new authoritative resolved turns, preserving event actor/target and the original sound marker, gameplay move labels, 3D choreography and audio. Unfamiliar character IDs use the existing four generic pixel effects. No external assets or dependencies.

| Fighter | Attack · opponent | Defend · actor | Heal · actor | Special · opponent |
| --- | --- | --- | --- | --- |
| Luca Di Grazia | Chalk sweeps toward a classroom board (“LESSON”) | Opening book and chalk (“OPEN BOOK”) | Gold star rises beside a book (“GOOD WORK”) | A+ grading sheet and spark (“FULL MARKS”) |
| Free Rider | Duplicated homework sheets slide with arrow (“CTRL+C”) | Borrowed ring notebook and hand (“BORROWED”) | Two-person group badge rises with star (“TEAM CREDIT”) | Robot and copied assignment pop (“AI SLOP”) |
| Tryhard | Equation blackboard and arrow (“SOLVE!”) | Stacked textbooks and open book (“PAGE 400”) | Coffee cup rises with spark (“ONE MORE”) | Academic rocket and A+ page (“A+ OR BUST”) |
| Assessment hoodie | Storm cloud drops lightning (“BAD LUCK”) | Hoodie closes inside shield (“HOOD UP”) | Clover rises with horseshoe (“LUCK +1”) | Lecture-skip ticket moves away (“SKIP MATHS”) |
| Trischli Warrior | Disco ball orbits a music note (“DANCE OFF”) | Bouncer and party barrier (“NOT TONIGHT”) | Water glass rises with droplet (“HYDRATE”) | Beer mug pops with bubbles (“CHEERS!”) |
| Bad Teacher | Red grading pen draws a slash (“RED INK”) | Exam sheet closes behind grade curve (“THE CURVE”) | AI robot rises beside marked exam (“BRIAN AI”) | F-stamped exam erupts (“FAILED!”) |

Each one-shot drawing appears around the affected fighter near the established action marker, fades out before the action ends, and clears on completion/reset/hide/context loss. Captions are decorative campus jokes, not gameplay move names. No looping flashes or strobe; reduced motion retains stationary props and caption with a short fade. Pixel overlays are aria-hidden; the existing semantic result UI remains accessible.

Verification: node --test test/character-pixel-effects.test.mjs test/pixel-effects.test.mjs; node test/character-pixel-effects-browser.mjs renders all 24 in a desktop sheet, six phone/reduced-motion samples, and records a live resolved turn through natural RAF playback. Captures: ~/.openclaw/workspace/media/character-pixel-effects/. The browser script uses a loopback server, does not deploy or mutate a live room. Canvas thumbnails isolate the new layer to inspect motifs; they are not full live-match screenshots.

## Final contact synchronization

Named cues no longer short-circuit the existing generic mechanic layer: shared slash/impact particles, shield/block outline, green aura/recovery particles and special rays draw underneath their original props/captions. The normal semantic sound marker drives displayed HP and a short local damage flash/scene-only shake; original sounds and all 24 timing definitions are untouched. Reduced-motion cues appear immediately with the existing stationary audible tableau, without shake/flash. Both layers stay inside mobile bounds and clear through the existing finish/reset/context-loss/dispose lifecycle. See [presentation contract](../MOVE-PRESENTATION.md) and test/final-battle-effects-browser.mjs for natural timeline checks.
