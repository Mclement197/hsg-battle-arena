# Architecture dashboard

A standalone local app in [architecture-dashboard/](../architecture-dashboard/README.md). It leaves both existing products and infrastructure untouched.

## Boundaries and flows

- **Repository:** [proposal](project-proposal.md) and [working rules](../AGENTS.md), [game](../game/package.json), [usage dashboard](../usage-dashboard/package.json), and this new explorer. Containment arrows are not runtime dependencies. Working-tree sources, including uncommitted implementations, are authoritative for extraction; proposal prose is not implementation evidence.
- **Battle game:** [phone/presenter UI](../game/public/app.js) → [HTTP/bearer boundary](../game/src/server.mjs) → [authoritative Arena rules](../game/src/engine.mjs): create/join teams, host start, replace votes until cutoff, resolve random top-vote ties/random available no-vote fallback, move/HP effects, alternating team or victory, and state snapshots back to UI. Source evidence also describes reset and reconnect. No database or usage-dashboard integration is inferred.
- **Usage dashboard:** [read-only UI](../usage-dashboard/public/app.js) → [public projection](../usage-dashboard/src/handler.mjs) → [shared installation-reporting source](../usage-dashboard/src/live-usage.mjs) and [owned CLI reader](../usage-dashboard/src/process-reader.mjs). [Collector](../usage-dashboard/src/collect.mjs) writes sanitized backups; [installation accounting](../usage-dashboard/src/installation-usage.mjs) interprets aggregates. [Active agents](../usage-dashboard/src/active-agents.mjs) is a separate observation; [optional skill observer](../usage-dashboard/plugin/observer.mjs) supplies prospective evidence, not a claim of activation. Private data is **not read** by the explorer.

## Explorer implementation

[model.mjs](../architecture-dashboard/src/model.mjs) scans the repository, extracts AST metadata and builds Diagram IR v1 with stable semantic IDs, evidence labels and checkout-relative provenance. Feature explanations are explicit authored inferences, not dynamic execution/call tracing. Existence/definition guards prevent missing components appearing, while numeric rules and imports are extracted directly. Existing function bodies changing meaning require a human update to the curated explanations.

[render.mjs](../architecture-dashboard/src/render.mjs) uses maintained Graphviz WASM locally. [drawio.py](../architecture-dashboard/src/drawio.py) reuses vendored MIT drawio-skill native XML generation/metadata to produce editable pages with the same layout. No source is sent to an external diagram service; no paid service or global installation is used. Python 3 is the only additional runtime prerequisite beyond Node/npm.

[server.mjs](../architecture-dashboard/src/server.mjs) serially scans after a 1s delay, hashes contents, regenerates all diagrams on a changed revision and atomically publishes its latest good in-memory snapshot. The browser polls after each completed request and updates diagram URLs, descriptions, numeric rules and import inventory without reload. The interval is bounded polling, not an instantaneous watcher. A scan/render failure retains the latest good snapshot marked stale and retries. Generating ignored disk artifacts is a separate explicit command, not a second writer that competes with the server.

## Scanner/serving policy

- Root **AGENTS.md, README.md, .gitignore**; known project/development/game/explorer documents in **docs/**; exact **package.json, README.md, API.md, DESIGN.md** directly inside each product.
- Source under **game/**, **usage-dashboard/** and **architecture-dashboard/** limited to **src, public, plugin, scripts, test, deploy, graft-integration** and extensions **mjs, js, py, html, css, svg, service, timer**. The existing Graft README is also admitted. Generated Graft graph JSON is not admitted. Function extraction applies only to JavaScript; other admitted files supply presence/hash metadata.
- No hidden directories, node_modules, vendor, dist/build/coverage, assets/fixtures/data/evidence trees, arbitrary documents, env files, keys, memory, runtime snapshots, ledgers or telemetry stores. Sensitive filename patterns (including private, secret, credential, config and state) are excluded; the exact allowlist is executable in model.mjs.
- Maximum **600 admitted files**, **2,000 enumerated entries**, depth **4**, **512 KiB per file**, **8 MiB per scan**. Oversized/unreadable files are omitted with warnings; whole-scan limit failures retain the previous good model. Symbol inventory is capped at 120 definitions per file.
- Component symlinks are rejected, final files opened with O_NOFOLLOW, containment checked, and on Linux the open FD path is rechecked before reading. Only regular bounded files are read. Static source imports are published only when their target is another admitted file; unknown external strings are not published. Raw source literals are never included in public model metadata.
- HTTP binds only 127.0.0.1, defaults to an OS-selected available port, validates localhost Host and same-origin request metadata, denies other methods, encoded/traversal paths and unknown routes, and sends no CORS grants. Fixed UI assets, generated diagrams and extracted metadata are the only served outputs. CSP, no-store, nosniff, referrer and framing restrictions are applied. Source provenance routes never serve raw source.
- This is a trusted-local developer tool, **not** a hardened multi-user remote service. Do not expose it through a tunnel/proxy or cohost untrusted content. No Gateway credentials, environment values, prompt/session memory or live usage data are loaded. npm installation/audit alone contacts the package registry.

## Commands and editing

See [local commands](../architecture-dashboard/README.md#run). npm start prints the actual local URL; npm start -- PORT selects a fixed port. Download any page or all pages as editable draw.io XML, and open locally in diagrams.net desktop. Manual diagram edits must go into a separate copy: automatic regeneration does not preserve layout customizations. Generated disk outputs are ignored; source templates, vendored license/tooling, lockfile and tests are reviewable code.

## Historical verification status (initial implementation)

13 targeted tests pass: AST-backed extraction and inference guards, exact local import provenance, no raw literal publication, numeric-only rule extraction, private-path exclusions, symlink/traversal containment, scan size/count limits, local Host/origin/method/path handling, native draw.io validity/provenance, actual automatic edit/add/delete diagram regeneration, stale recovery and frontend wiring.

The complete generated draw.io document passes the reused structural validator with **0 errors and 0 warnings**. npm audit reports **0 vulnerabilities**. Repository whitespace checks passed at implementation time; unrelated concurrent changes were preserved.

**Browser visual/responsive verification remains unverified:** the available OpenClaw browser refused navigation to the localhost preview with browser navigation blocked by policy. No alternative policy-bypassing browser route was used. Native diagrams.net desktop opening was not verified (native app unavailable); artifacts were structurally validated instead. Frontend wiring is tested, but an actual open-tab visual refresh, desktop/mobile screenshots, pixel readability and keyboard usability still need browser review.


## Three-mode game UML — source audit and implementation, 2026-12-05

This update supersedes the classroom-only game explanation above, not the independent overview, usage or infrastructure models. The latest working tree, including existing uncommitted game implementations, is the evidence. No deployment state is inferred.

### Evidence ledger

- game/src/server.mjs: createGameServer accepts friend/bot/groups and optional bot difficulty; omitted mode is legacy online group voting. Its action dispatch, getRoom, sweep, broadcast and sendState supply HTTP JSON, 100 ms authoritative ticks, per-viewer snapshots and authenticated Fetch SSE. No WebSocket or peer-to-peer transport exists.
- game/src/engine.mjs: enableFriend reserves host A and permits one guest B. enableBot creates internal seats and selects easy/normal/hard (normal default). join rejects external bot joins and third Friend seats. Group participants are balanced; the presenter is non-playing.
- Arena.start enters a 7157 ms countdown; advance then opens a full 15000 ms A turn. play delegates to vote for host A. Friend/Bot accepted moves set deadline to now, but only a subsequent advance computes damage, results, next turn or winner. Groups can replace votes until cutoff; no votes choose a random available move. Bot B uses chooseBotMove after its 1 s deadline.
- game/src/bot-policy.mjs: easy is uniform, normal mixes uniform/tactical, hard tactical; full-HP healing is removed from the candidate list. It is not a separate service and cannot read private votes.
- game/public/fighter-data.js: fighterStats is shared by browser and engine. RULES attack/heal/special are fallback values; configured fighter stats are authoritative, not diagram constants.
- game/public/app.js: the Friend host's data-solo-move click calls ArenaClient.mutate(play). request sets bearer/JSON; listen parses Fetch SSE through parseFrames and accept; onState feeds BattlePresentation.consume and paintState/BattleWorld.sync. When the parsed impact method and onPresent call exist, onPresent commits staged HP via impact; otherwise verified onComplete wiring commits through complete. onComplete drains the local presentation queue. Server timing continues throughout rendering.
- game/public/battle-contract.js: BattlePresentation and BattleEvents are real classes. Room, Player, Turn, TeamState, Prebattle and ResolvedResult are conceptual object shapes, not implementation classes. Arena owns rooms; Room owns exactly two teams, players, an optional turn/countdown and up to eight recent results. Credentials and Friend hostPlayer alias existing Player objects; they do not own duplicate players.

Exact current definition line numbers are extracted at scan time into each node/relationship's provenance. Qualified method names disambiguate e.g. BattlePresentation.reset from BattleEvents.reset. Only the narrowly named engine teamState arrow definition was added to extraction; no arbitrary source literal, participant data or credential value is published.

### Rendering and access contract

src/game-uml.mjs authors the three UML views; src/uml-render.mjs builds one finite primitive scene per view and SVG from it. src/drawio.py converts that same scene to editable native XML (component icons/interfaces, class field/operation separators and composition endpoints, sequence lifelines/activations/alt-frame/messages). Vendor code and dependencies are unchanged. Existing Graphviz rendering remains the path for overview/game/usage. Semantic IDs and label/geometry tests prevent one format silently dropping notation.

The new view IDs are component, sequence, class. Each retains existing id/name/summary/nodes/edges and adds type, explanation [{title,text}] (five presentation points), modes, and renderer-only uml metadata. New class-node attributes/operations are also described in properties.description. The corrected game view adds rulesNote to distinguish extracted fallback numbers from fighterStats. The explicit SVG/drawio artifact allowlist now admits six view names plus combined all.drawio; all.svg/unknown names are absent. Private-file/source-serving/origin restrictions are not relaxed.

Historical game documents have separate discrepancies: docs/game-architecture.md still describes no-vote defend; game/README.md and game/API.md describe the bot as universally random and contain older configured stats prose. Those documents were not silently rewritten as part of graph work. UML explanations point to implemented source, not those claims. Cache-query imports are omitted by the existing conservative import extractor; browser UML dependency edges are labelled authored, not extracted.

No game functionality/audio, requirements-dashboard scaffolding, infrastructure topology, services, credentials, deploy files or Git integration is changed by this extension. Automated source/notation/HTTP checks do not establish live publication, physical-device behavior or native diagrams.net UI sign-off.


### Review follow-up

- BattleEvents composition multiplicities are 0..1 at each alternative owner role and 1 at the owned end; the diagram explicitly constrains each instance to exactly one owner across those roles. Actual Presentation and World instances do not share one Events object.
- Native component interface stems have bound endpoints and grouped outside ports; sequence lifelines/activations move with their header and all message endpoints bind to the corresponding header/lifeline anchor. Initial SVG and XML absolute geometry is checked, including nested parent offsets and bound endpoint fractions. Waypoints and free labels remain manually editable, not automatically reflowed after arbitrary rearrangement.
- Player, credential and result-history links use separate non-crossing channels. Class and sequence exports now have no validator warnings. The only 17 combined warnings are the intentional component-icon tab overlaps (14) and external provided-port local negative X coordinates (3). No vendor validator changes or warning suppression are used; tests match every intentional finding exactly.
- Native dense-view text is 14 px, sequence width 1220 and class width 1280. Native/125%/200% canvas-local zoom is the reading path; fit width is overview scale on narrower panes, with source explanations as the accessible alternative.
- createDashboard accepts an injected now function solely at its local constructor boundary, defaulting to Date.now. The existing manual endpoint/cooldown behavior is unchanged; tests advance a controlled clock across the exact expiry instead of assuming rendering completes inside a wall-clock window.
- Browser navigation to the isolated review preview was policy-blocked; preview cleanup completed. No screenshots or physical-device/native-editor verification are claimed by this follow-up.

### Reproducible checkout distinction

Committed gameplay has BattlePresentation.complete, not impact. The deployed working checkout additionally has impact and a matching onPresent call. The scanner checks the named class method and narrowly extracts fixed booleans from parsed battleWorld callback assignments, never callback text or literals. The class operations, component callback label and sequence message/provenance follow that evidence; tests cover both variants and an unhooked method. No gameplay source is merged to obtain diagram consistency.


## Six-view source and notation audit — 2026-12-07

Audited the isolated release checkout against actual definitions and compared relevant live game/usage source read-only. Engine, HTTP server, bot policy and live usage reader match; live browser presentation additionally has the verified impact/onPresent path. The existing evidence guards select complete/onComplete in this release and impact/onPresent when those parsed definitions and hooks exist. No game source, runtime reporting data or private configuration was imported or changed.

Corrections from the previous diagrams:

- **Overview / explanations:** all six views now provide the same five concise teaching points, including scope and limitations. Overview arrows mean containment, not runtime coupling.
- **Game:** the move-resolution edge no longer implies every mode waits 15 seconds. Group cutoff uses extracted turnMs; Friend/Bot direct acceptance closes the deadline now, and subsequent advance resolves. Start countdown, random no-vote/tie behavior and configured fighter stats were checked against Arena.start/vote/advance/openTurn and the existing injected-clock tests.
- **Usage:** the former direct collector-to-live fallback arrow conflated a stored backup with a call. An explicit conceptual backup now receives collect.run writes and supplies seed/fallback data to createLiveUsageSource; top-level server composition selects direct backup reads for scoped modes. Installation skill projection is shown separately, used by live and collected installation reports. Active agents share the bounded reporting reader; observation is not token attribution. Optional successful skill-document reads do not prove skill execution or observer activation. Scoped detail and Graft internals remain omitted.
- **Component:** the required socket and provided circle now share a centre (assembled interface), rather than appearing as disconnected ports. Bot policy's actual fighterStats dependency is included. Unverified presentation callback edges are omitted rather than presented as a known call.
- **Sequence:** advance returns a changed flag; the HTTP server then schedules broadcast. The old return label incorrectly combined that return with a server action. Separate return/self-call messages now preserve this ownership; a separate snapshot call/return also avoids suggesting play returns state. Sequence rows leave room for wrapped labels and self-call loops instead of overlapping the next label. Time is not to scale; HTTP/SSE arrival order is not guaranteed, older revisions are rejected by ArenaClient.accept, and transport/rate-limit failures outside the selected gameplay path are omitted.
- **Class:** ordinary JS classes use plain class names, not a fabricated «class» stereotype; «record» remains an explicitly authored conceptual shape. Selected operations disappear when their actual qualified definition is removed, without shrinking the reserved layout. BattleEvents target multiplicities are separated from the diagonal connector and from each other. Existing alternative-owner constraints, conceptual record fields and default capacity limits are retained.

Original-view runtime-flow provenance now links relevant parsed definitions (the scoped backup choice is top-level server composition); containment still links source manifests. Original relationship IDs use endpoint pairs, so omitting a previous edge no longer renumbers survivors. Authored behavior is still not a formal proof of function bodies.

Native Graphviz exports preserve sub-grid node positions and boundary ports instead of snapping nodes to 10 px and reconnecting to centres; this reduces SVG/native route drift. The existing Graphviz/Acorn/vendor renderer and all scanner/metadata-only/security boundaries are unchanged. Native editing still does not automatically reflow free labels or intermediate waypoints after arbitrary rearrangement.

Verification at this audit: targeted model/UML tests and the full architecture suite passed (62 tests in the integrated worktree at that point). Native validation reports zero errors; overview, game, usage, class and sequence have zero warnings. Component retains only the 17 already documented intentional component-icon/external-port warnings. SVG/native equivalence tests cover all UML primitives. Additional regressions cover shared interface centres, ownership-label geometry, removed methods/unhooked callbacks, scope-specific usage wiring, exact provenance and stable surviving edge IDs. Browser screenshot sign-off belongs to the separate integration/QA pass, not these structural checks.


### Final local integration verification · 2026-12-07

- Integrated suite: **65/65**. Independent review found one regeneration edge case: a retained onComplete hook could advertise a deleted BattlePresentation.complete destination. The new regression failed before the guard and passes after; component, sequence and class now agree.
- Graph browser verifier: **34/34** across five widths, all six views, true intrinsic 100/125/200% sizing, local diagram scrolling, source disclosure, navigation, metadata-only links, exports and local regeneration. The explanation layout now separates the concise reading guide from optional full-width source evidence.
- Screenshot inspection covered all six full exported SVGs and desktop/mobile pages. Graphviz SVG dimensions use points; full-export screenshots use actual browser-decoded bounds, not point numbers treated as pixels. After the guard fix, all six SVGs regenerated against the same source matched the inspected exports byte for byte.
- Infrastructure verifier: **10/10** across five widths, including selected details during breakpoint changes. Phone details now flow below the scene, leaving all twelve labels visible; focus moves to the opened title and returns to the opener on close. Desktop retains its anchored panel. Six faulty silhouettes were rebuilt in Blender; see [infrastructure audit](infrastructure-dashboard.md).
- Native exports have zero structural errors; five views are warning-free and component retains exactly the 17 documented intentional warnings. Editable-scene equivalence passes. Native graphical-editor interaction, physical-device testing and public deployment remain unverified.

Changes are isolated in a local review checkout. No live source integration, commit, push, service restart or deployment was performed in this audit. Existing unrelated working-tree edits are preserved. Publication requires a separately authorized scoped integration and public check.
