# Source architecture explorer

**Published:** https://afp.mclement.ch/graphs (redirects to `/graphs/`), linked from the [main project hub](https://afp.mclement.ch/). See [deployment and verification](deploy/README.md).

The [interactive infrastructure map](https://afp.mclement.ch/graphs/infrastructure) shows twelve distinct 3D logical components around one physical laptop. Click a transparent name or its model to open details with its role and incoming/outgoing connections (an anchored bubble on desktop, a full-width panel below the scene on phones); click again, use the close button, press Escape or click outside to dismiss. Search and select every component from the collapsible accessible list if WebGL is unavailable. It is a dated snapshot, not live health; the released assets are preserved here without activating unfinished requirements work.

Six source-backed views: repository overview, corrected three-mode battle flow, independent AI usage dashboard, and UML component, sequence and class/object diagrams. The three original views retain Graphviz layout; each UML preview and editable draw.io page share one semantic scene. This is code architecture, **not** runtime monitoring.

## Run

Requires Node **24+**, npm and **Python 3.10+**. No global tools, paid services, native draw.io or Graphviz installation are needed.

~~~sh
cd architecture-dashboard
npm ci --ignore-scripts
npm test
npm start
~~~

The server prints its URL and binds **127.0.0.1 only**. The default port is 0: the OS chooses an available local port. To request a fixed local port:

~~~sh
npm start -- 38513
~~~

Stop the development instance with Ctrl+C. These development commands do not change proxy, service or Gateway configuration. The separately installed publication service is documented under `deploy/`. Open the printed URL on the same computer; Discord users on other computers cannot access its loopback address.

## Live source refresh

The server scans allowlisted checkout files every **1 second after the preceding scan/render finishes**. Content hashes detect edits, file additions and deletions, including uncommitted changes. A changed source revision regenerates the IR, SVG and native draw.io artifacts **in memory as one snapshot**. The visible browser polls after each response, changes the diagram and source explanations automatically, and retains the selected view, scale, filter and expanded file details. Hidden tabs pause UI polling and resume on visibility. No page reload, Git commit, model call or runtime telemetry collection is involved.

Expect approximately 1–2 seconds plus scan/render time, not an instantaneous or sub-second guarantee. Parse failures remove unsupported feature steps and appear in the inventory. Scanner/render failures retain the last successful diagram with an explicit stale state and retry. Changes outside the documented allowlist are intentionally not observed. Changes to the explorer's own server/extraction/UI implementation require restarting it (and reloading its UI bundle); game and usage source edits do not.

## Editable artifacts

- UI: download the current view or all six pages as native editable .drawio. SVG download is a visual export, not the editable source.
- Offline snapshots:

~~~sh
npm run generate
python3 -B vendor/drawio/validate.py dist/hsg-all.drawio --score
~~~

This writes fourteen **Git-ignored** local artifacts in dist/: the Diagram IR JSON, seven draw.io files (six views plus all pages) and six SVGs. These disk snapshots change only when this command is run; server downloads always reflect its latest successful automatic refresh. Generated output, node_modules and Python bytecode are not committed.

Open the downloaded file with the free **diagrams.net desktop** application; nothing is uploaded to an external diagram editor. Keep manual edits in a **separate copy**: generated downloads/snapshots are regenerated from source and do not merge manual changes. Stable semantic IDs and relative provenance are embedded in each editable cell. Relative source links use ../../game/… etc. and resolve when the artifact is stored in architecture-dashboard/dist/; move a download there or adjust its links if stored elsewhere.

## Truth and provenance

[Detailed policy and architecture](../docs/architecture-dashboard.md).

- Acorn extracts local static imports, named function/class/method definitions, exact definition/import line numbers, and known numeric battle RULES values. Source files are never executed.
- Feature boxes, descriptions and arrows are **authored inferences**, enabled only while their backing file/definition exists and parses. They are explanations, not automatically proven call traces. A semantic change inside an existing function can require updating src/model.mjs explanations even though hashes and extracted evidence refresh automatically.
- Source links in the UI return **metadata only**, never raw code. Use their checkout-relative path and line number in your editor. The three products have no invented game-to-usage runtime coupling.
- Proposal text describes intent. Source presence does not establish deployment, live health or observer activation.

## Verification

~~~sh
npm test
npm audit --omit=dev
npm run generate
python3 -B vendor/drawio/validate.py dist/hsg-all.drawio --score
cd .. && git diff --check
~~~

Tests use temporary isolated source fixtures, not edits to your game. They cover AST extraction, private-file exclusion, traversal/symlinks, bounded scan failure/recovery, allowlisted localhost serving, fixed regeneration security/concurrency/cooldown, draw.io structure/provenance, source edit/add/delete refresh and frontend wiring. Browser-rendered visual/responsive behavior is a separate manual check: check all six tabs, source filter/details, keyboard navigation, scale, downloads, desktop and mobile widths, and an isolated fixture source update without reload.

## Existing tooling reused

- @viz-js/viz 3.31.0: maintained Graphviz WASM, offline SVG and plain-geometry layout. acorn 8.15.0: maintained JavaScript AST parser. Exact versions and npm integrity are pinned in package-lock.json.
- vendor/drawio/: unmodified MIT scripts from the installed **Agents365-ai/drawio-skill 3.4.3** (https://github.com/Agents365-ai/drawio-skill), with its license. The small src/drawio.py bridge passes Graphviz WASM layout to its native-cell writer and IR metadata annotator. This avoids a workstation-specific OpenClaw skill path at runtime. No OpenClaw plugin is required.
- Vendored SHA-256: autolayout.py d72e15eb0cfa356e9722c9824037d2fbd65840ee686324e87070d195d973a162; diagram_ir.py 05b2b64af048b797fa15ae1f44709a7ebb6f43bbe91b45d17e115ceaa6984fcc; validate.py 3effc1cdfd5b43b672630d0dbbc6f233a4925f6469f808e271d8c623530b9540.

Graft's CLI/index/MCP were unavailable during implementation; bounded source inspection was used instead. This app neither installs nor requires Graft. Existing usage-dashboard Graft viewer code appears in the allowlisted inventory, but its generated graph/data is not ingested.

## Manual regeneration

The visible **Regenerate** button sends only POST /graphs/api/regenerate with exactly {} (JSON). It repeats the same fixed-root deterministic scan/build/render used by auto-sync, never an agent, shell command or paid API. Automatic and manual requests share one job; repeated in-flight requests coalesce. A global 10-second manual cooldown applies even if an automatic scan is running. Source scan limits (600 files, 8 MiB total, 512 KiB/file), render output limits and the existing five-second draw.io subprocess timeout bound the work. The button reports scan/render/done/error; the last good model and all diagrams swap together only on success. A process-unique generation identity refreshes the selected diagram even for unchanged source hashes, without losing view, filter or zoom.

The origin/Host checks and exact content type/body/path validation are CSRF/resource controls, **not owner authentication**. The existing public route has no application owner login; this deliberately exposes only the same cheap nonprivileged operation already running automatically. It accepts no paths, commands, source text or options.

## AFP design alignment · 2026-12-01

User-authorized scope is the `/graphs/` architecture workbench. The user subsequently authorized `/graphs/infrastructure`; its isolated extension is now integrated and documented in `INFRASTRUCTURE-BRIEF.md`. The new shell inherits the approved AFP homepage and game palette/typography, while existing source-backed Graphviz diagrams retain their original rendering on a light work surface. `public/app.js`, extraction, inferred explanations and editable-export semantics are unchanged.

Barlow fonts are shared same-origin assets at `/hub-assets/barlow-400.ttf`, `/hub-assets/barlow-700.ttf` and `/hub-assets/barlow-condensed-800.ttf` with the hub’s existing OFL licenses. Only the four explicit graph/infrastructure HTML paths add `font-src self`; metadata APIs and other response policies remain as before. Standalone development falls back to system sans-serif unless the shared hub assets are routed. No runtime dependencies or broad file routes were added.

Run `npm test` for the regression suite including document-specific font-policy isolation. Run `EVIDENCE_DIR=/private/evidence node verify-graphs.mjs` for the local browser matrix. The verifier scans the existing checkout read-only, serves the staged architecture app and maps the already-existing hub fonts into the local browser fixture. It checks five widths, all three views, fit/zoom, search, preserved expanded files, metadata-only links, editable/SVG exports and real bounded local regeneration. `LIVE_URL=https://afp.mclement.ch EVIDENCE_DIR=/private/evidence node verify-graphs.mjs` checks public delivery without font interception or a public regeneration POST. `NO_SCREENSHOTS=1` runs behavioral confirmation without another visual pass. The harness requires the installed Playwright/Chromium.

Before release, compare live source to the preserved baseline and integrate only the explicitly reviewed files. Restart only `afp-graphs.service`; no Gateway, tunnel, unit, dependency, game, usage or infrastructure configuration changes. The authorized infrastructure UI is included in that same service release. Confirm served hashes and public render, and verify infrastructure data, interaction, label-layout and vendor bytes remain unchanged, and only the documented HTML font policy expands. Generated artifacts are still in-memory/read-only downloads; no rewrite of user-edited diagrams occurs.

For the integrated 3D map, run `EVIDENCE_DIR=/private/evidence node verify-infrastructure.mjs`; `LIVE_URL=https://afp.mclement.ch` checks public delivery. No production telemetry or configuration is read. After publication, wait for user feedback before redesigning `/security/`.


## Integrated release verification — 2026-12-01

The user subsequently authorized infrastructure, extending the original graph-only delegation. Independent final review: mobile label finding resolved; ship staged candidates. Combined regression suite: 40/40. Graph browser checks: 19/19 staged and 18/18 public (manual regeneration tested locally, not posted to production). Infrastructure: 9/9 staged and 9/9 public; all twelve default labels remain visible without collisions at every tested width, including 320px.

Published HTML/CSS/app.js/infrastructure.js bytes match reviewed sources. Both app.js files, scanner/model/render/export logic, topology data, interaction/label-layout modules and vendor files remain unchanged. Infrastructure JavaScript changes are exclusively eight palette expressions. Only the usage and graph services were restarted; game, homepage, Gateway and tunnel process identities were preserved. No service or scheduler configuration changes. Security awaits separate approval.

The font permission belongs only to /graphs/, /graphs/index.html, /graphs/infrastructure and /graphs/infrastructure.html. /graphs retains its native 308 canonical redirect; /graphs/infrastructure/ remains an unsupported path. API and other asset policies are unchanged. Browser verifiers await the selected hash view and account for the skip-link history entry. Fit width genuinely fits; 100%/125% preserve local scrolling. The details-panel capture supports panel readability only; intact overview captures and runtime checks establish WebGL rendering.


## Game UML extension · 2026-12-05 (source implementation, publication separate)

- **#game:** Friend 1v1 (host A, one guest B), Bot 1v1 (server policy with easy/normal/hard) and group voting. API modes are friend/bot/groups; omitted mode remains legacy online group voting. Host start includes 7157 ms countdown. No votes select a random available move, not defend. Numeric RULES attack/heal/special are legacy fallback values, not every named fighter's stats.
- **#component:** UML component stereotypes/icons, provided lollipops, required sockets and dashed dependencies. Browser commands and Fetch SSE meet the authoritative Node boundary; Arena depends on fighterStats and chooseBotMove. Presentation is local and cannot authorize HP changes.
- **#sequence:** One Friend host-A attack through /play with lifelines, activations, valid/invalid alt operands, return arrows, later tick/request resolution, coalesced SSE and staged rendering. Accepted HTTP state may precede damage resolution; the figure does not guarantee network arrival order. Guest B instead uses /vote.
- **#class:** Actual Arena/ArenaClient/BattlePresentation/BattleEvents/BattleWorld classes plus conceptual «record» shapes, field/operation compartments, composition diamonds and multiplicities. No mode subclasses, invented record methods, persistence or inheritance are inferred. Capacity bounds are defaults.

Each new view has five presentation points: what it shows, lecture concept, relevance, source evidence and trade-off. Source links remain metadata-only. They are authored interpretations guarded by parsed definitions; hashes/line evidence refresh, but changed function meaning still requires human review. Browser cache-version query imports are not in the extracted import inventory: browser dependency edges here are explicitly authored, not falsely labelled extracted.

### Extended model/UI contract

The existing view contract (id/name/summary/nodes/edges), node properties.description and provenance remain. New stable IDs are component, sequence and class. New views add type (same as ID), explanation: [{title,text}] with five entries, modes: [{id,label,detail}], and uml notation metadata consumed by the renderer. Nodes/edges remain in model.nodes/model.edges and are selected by the view's IDs. Class nodes expose stereotype, attributes and operations; properties.description also includes these as text. Game adds modes and rulesNote; display rulesNote above extracted legacy RULES values. No behavioral browser API changed.

Artifacts are /graphs/diagrams/{overview|game|usage|component|sequence|class}.{svg|drawio}; /graphs/diagrams/all.drawio contains all six pages. There is no all.svg. Unknown names remain denied. SVG title/description provide accessible notation summaries; native XML uses editable cells, not embedded images. Class compartments are grouped with their owning box and relationship endpoints attach to those boxes. Both exports carry matching semantic IDs; native XML additionally retains checkout-relative provenance links.

### Targeted verification

Run npm test, or node --test test/game-uml.test.mjs test/model.test.mjs test/server.test.mjs test/regenerate.test.mjs. The new tests compare SVG/XML primitives, labels, compartments, sockets, frame guards, activation geometry, ownership arrows and multiplicities; resolve provenance to current definitions; verify class operations really exist; exercise an isolated Friend attack with an injected clock; and check missing-definition omission. Existing serving tests validate all six editable routes, combined export, origin/path restrictions and regeneration recovery. Browser visual/keyboard/mobile confirmation and deployment are separate integration gates; no game backend restart is required for these explorer-only changes.


### Review corrections and editable layout limits · 2026-12-05

The two BattleEvents composition links now have owner-side 0..1 and owned-side 1, with an explicit constraint: every instance belongs to exactly one BattlePresentation OR BattleWorld, never both. These are separate instances of the same real class, not a shared object with two composite owners.

Editable component ports are grouped with their consuming/providing component; required stems attach to a component and its socket port, and provided stems attach to the lollipop and provider. Sequence headers group their lifeline, title and activations; message endpoints attach to the relevant header/lifeline anchors, including self-calls. The alt operator/guards are native children of the frame. These relationships preserve the initial shared SVG geometry and follow when the owner moves. **Remaining limit:** hand-positioned intermediate waypoints and free relationship/message labels do not automatically reflow after arbitrary component moves/resizing. Adjust those editable points/labels manually in diagrams.net; this is not an interactive UML auto-layout editor.

Class player/history/credential routes have been reordered into non-crossing channels, with labels kept outside those channels. The validator reports zero errors and zero warnings for the class, sequence and all three original pages. Component has exactly 17 intentional generic-validator warnings: 14 overlaps form the two tabs attached to each of seven UML component icons; three negative local X coordinates place the provided-interface lollipops outside their owning component. All global coordinates remain inside the page. The combined document therefore has 0 errors and those same 17 intentional component warnings. Tests assert the exact warning subjects/codes; warnings are not filtered and the vendor validator is unchanged.

Class field/operation and sequence message text now uses 14 px at native 100% (17.5 px at 125%, 28 px at 200%). Sequence canvas width is reduced from 1420 to 1220; class width remains 1280. Fit width is an overview on narrow panes; use 100%/125%/200% with canvas-local scrolling for laptop/projector reading. This does not imply that fit-width text is readable on a phone. Source notes remain the accessible small-screen alternative.

Manual-regeneration cooldown tests inject a clock through the local createDashboard constructor's now function (production default Date.now). They assert both 199 ms rejection and exact 200 ms acceptance without wall-clock sleeps, preserving the production 10-second cooldown and existing endpoint contract.

The builder's actual browser screenshot attempt was blocked by browser navigation policy; its isolated loopback preview was then closed. No fallback bypass was used. Rendered visual/zoom sign-off and native editor interaction still belong to integration review.

## Reproducible integration — 2026-12-05

The first integration commit records the minimal existing released explorer baseline (December 1 sources, fixed infrastructure assets, pinned packages and MIT vendor licenses); the second adds this UML extension. No unfinished requirements scaffold, deployment configuration, generated artifacts or gameplay changes are included. Presentation methods and the onPresent/onComplete flow are selected from parsed checkout evidence: committed gameplay completes visible HP at onComplete; checkouts with the actual impact method and onPresent call show contact-time HP instead. Both forms have regression coverage.

Optional browser verifier: install Playwright separately, or set PLAYWRIGHT_MODULE to its module entry. CHROMIUM_EXECUTABLE optionally selects its browser binary. For local font interception set HUB_ASSETS_DIR to the existing hub assets directory; EVIDENCE_DIR selects private output. LIVE_URL checks public delivery without local font interception. No workstation paths are embedded.


## Six-view audit · 2026-12-07

All six views include five teaching points with explicit limits. Corrections distinguish group cutoff from immediate direct-move deadlines; stored usage backups from live calls; optional skill-read evidence from execution; Arena's changed return from server-owned broadcast; and real classes from conceptual records. Component interfaces now assemble correctly, and ownership labels avoid connectors and each other. Missing operations/unverified callbacks are omitted.

Original flow arrows link parsed definitions and retain identity when another arrow disappears. Native Graphviz cells retain precise positions and boundary ports; UML SVG/native scenes remain equivalent. No scanner/security boundary, dependency, game source or runtime data access changed.

Final local architecture suite: **65/65 passed**. Graph browser checks: **34/34**; infrastructure checks: **10/10**, including five widths and responsive detail docking. All six diagrams and desktop/mobile infrastructure screenshots were inspected; no evident clipping or unintended overlap remains in those captures. Native exports: zero errors; only the 17 documented intentional component-symbol warnings remain. Native-editor interaction and public deployment are not verified by this audit. See the [source evidence and before/after ledger](../docs/architecture-dashboard.md#six-view-source-and-notation-audit--2026-12-07).
