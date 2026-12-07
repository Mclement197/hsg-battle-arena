# Cinematic offensive presentation

## Scope and provenance

Implemented in an isolated worktree from verified origin/main 6c875bbc1f8b279a0ada7253feba6202611b0184 on 7 December 2026. The live checkout was inspected read-only. **No dirty-checkout prerequisites were needed or imported**: the published baseline already includes the models, choreography, props, arenas, timing contract and lifecycle hooks required here. Live-only audio and live pixel-overlay/HP-staging changes are not part of this branch.

Existing Three.js is sufficient; no dependency, external asset, renderer rewrite, server route, UI, game rule or model change is required. Effects remain in the existing allowed static battle-world.js entrypoint. There is no build script: production serves source assets directly.

## Four phases and actual anchors

- Anticipation: particles converge on the solved emitting hand or transformed prop tip; only action-owned prop materials brighten. One local, non-shadow-casting light supplies restrained illumination.
- Release: the actual chalk/pen tip, paper face, right hand, mug or dancing foot is sampled once. That immutable origin and a posed receiver's actual skinned-triangle intersection define flight. Existing ballistic beer gravity remains 9.81 m/s². The trail samples that same frozen trajectory, never the recovering hand or an arbitrary screen center.
- Contact: local flash, character-colored arcs, sparks, expanding rings and soft textured smoke originate at that surface. The fitted director includes the visual envelope, then applies a small bounded punch and one decaying scene-only shake; no CSS/HUD shake exists in this branch.
- Aftermath: analytic particle drift, smoke lift and rings decay through existing recovery; all resources are owned/disposed by the action. K.O. hides the effect group before its unchanged tail. Finish, cancel, disconnect, reset and context loss dispose it.

Full Marks and Failed retain **847 ms local stamp-to-paper contact**, paper release at 1012 ms, then **1298 ms recipient contact**. A missed RAF can sample both landmarks without moving the original start or 2200 ms clock. Dance Off retains **1276 ms**; other recipient contacts retain 1298 ms. Audio calls, markers, offsets, assets and application HP/result staging remain the exact publication baseline. No new sound was generated or called.

The receiver normal is computed from its actual posed skin triangle. Contact is frozen for flight, so receiver idle/reaction cannot tow the projectile. A missing triangle uses the posed chest bone as an explicit fallback; tested original-cast matchups must hit real geometry.

## Twelve identities

Original named props/gestures remain primary. Added visual grammar:

- Golden Chalk: gold handwritten arc and chalk dust.
- Full Marks: gold rectangular seal, separate local press and approved-paper flight.
- Copy / Paste: cyan page-outline echo and paper trail.
- AI Slop: violet/green tangled arcs and noisy noodle wake.
- Formula: green angular lattice and sigma wake.
- A+: gold starburst and grade-seal trail.
- Bad Luck: violet hand-origin jinx pulse, crown cloud and localized lightning.
- Skip Maths A Lecture: pale interrupted escape lines and absent-note wake.
- Dance Off: magenta/cyan sole-origin beat pulse and grounded floor rings.
- Throw a Beer: amber ballistic wake, foamy sparks and floor splash rings.
- Red Pen: red correction slash and ink wake.
- Failed: crimson verdict star, separate stamp press and failed-report flight.

## Bounded resources and accessibility

Per offensive action: 72 spark points, 16 smoke points, 28 ribbon segments, 24 arc segments, two rings, two local energy meshes and one non-shadow light. Eight renderable objects (measured eight extra draw calls, 1192 triangles, 88 points and 24 line segments; budget ceiling nine calls), fixed-size dynamic position buffers and one generated 32×32 radial smoke texture; no particle spawning, history growth, postprocessing or shadow-light allocation on frames. Update math is seekable rather than integrated from frame deltas.

Reduced motion holds a stationary low-luminance contact tableau: no particle movement, trail, flash, local light, camera travel or shake. Baseline semantic props, sound presentation and completion remain. Original phone landscape UI constraints are not redesigned.

## Verification and reproduction

Evidence root: /home/mathis/.openclaw/workspace/media/cinematic-combat-upgrade/.

- Clean publication baseline: 389 tests, 377 passed, 12 optional native-browser skips, zero failures (baseline-test.log).
- Implementation: 417 tests, 405 passed, the same 12 optional skips, zero failures (full-test-budget-final.log). Existing tests were not edited.
- The additional optional named native-audio browser test is blocked: it times out waiting for 34 decoded buffers at audio-browser.test.mjs:886. The identical command fails at the identical assertion on a separate untouched origin/main worktree (native-audio.log and native-audio-baseline.log). No audio/test change or suppression was made.
- New real-GLB tests cover all 12 moves on both sides, attachment proximity, frozen endpoints, finite bounded buffers, posed contacts, normal/reduced behavior, resource disposal and cancellation. Landmark tests independently protect stamp and Dance Off sampling.
- Final-source native browser matrix: **144 distinct offensive cases**, 189 total action/lifecycle checks, zero console/page errors, across all 12 moves, both actor sides, all three arenas and desktop/phone (matrix-final/checks.json). Every original-cast recipient sample hit posed geometry.
- Final lifecycle: duplicate/reconnect/reset/context loss/resize/reduced/K.O. checks passed. Three batches of 12 rendered actions retained identical GPU counts; explicit-GC JS heap was 24,004,168 → 24,146,068 → 24,255,992 bytes. Measured overhead: 8 calls, 1192 triangles, 88 points, 24 lines, one non-shadow light (lifecycle/checks.json, budget.json).
- All **24 matched before/after WebMs** decode all 76 frames and seek to 1250 ms; natural playback duration is 2.533 seconds including lead/recovery handles. All 12 AFTER dense sheets were directly inspected (video-validation.json, index.html). Canvas recordings are picture-only; they are not acoustic timing evidence.
- 84 original tracked asset/gameplay/contract/character files are SHA-256 checked unchanged (protected-before.sha256, protected-check.log), including all tracked published audio.
- Isolated production npm start and HTTP 200/no-store for HTML, world source and original character GLB were checked (production-start.log, production-http.json). The final served world SHA-256 is 9bf1e68b908b37357cb5f944c634e16c579e790eaba35919dee5be8c6d28451f. No build step exists; no deploy or service change was performed.

Browser harnesses use only owned loopback HTTP/SSE rooms and the production resolved-event path. They inject only a test reference to the production controller, avoiding older harnesses' cache-token mismatch. They never replace combat/audio. Set installed PLAYWRIGHT_MODULE and CHROMIUM_EXECUTABLE, then run from repository root:

- node game/test/cinematic-combat-browser.mjs — 12 moves × both sides × three arenas × desktop/phone; release/press/contact/recovery samples, screen bounds and GPU cleanup. The exhaustive matrix uses compact .20 raster DPR without changing CSS viewport/camera geometry; natural clips use .35. Real defend/heal turns remain between attacks so Luca's 50+50 does not accidentally turn the nonlethal matrix into K.O. coverage.
- node game/test/cinematic-combat-lifecycle.mjs — queued opposing events, duplicate snapshots, reload/reconnect history, active reset, genuine WEBGL_lose_context, 320px/landscape resize, reduced motion, K.O. cleanup and three batches of 12 rendered actions with explicit-GC retained-heap/GPU plateau checks.
- PHASE=after CAPTURE_DPR=.35 node game/test/cinematic-combat-clips.mjs — 12 natural-duration clips, dense phase sheets and prop-detail views. Before uses WORLD_SOURCE pointing to recorded origin/main source. CSS viewport, raster, arena and matchup are matched before/after. Frames use a fixed production 30 Hz clock, encoded for natural-speed playback; not a physical-device real-time FPS measurement.

## Review limits

Software Chromium WebGL and touch emulation do not establish real iOS/Android GPU performance, speakers or acoustic/paint lockstep. The isolated software-render sample was 262.6 ms (lifecycle/budget.json), not a real-device performance measurement. Software render duration is diagnostic, not a projector/phone FPS claim. This is stylized geometry/particle VFX, not volumetric fluid simulation or postprocessing distortion. Original models, full-body framing and humorous ability meanings intentionally remain. Independent visual acceptance and integration belong to the coordinator; this branch is not pushed/deployed.
