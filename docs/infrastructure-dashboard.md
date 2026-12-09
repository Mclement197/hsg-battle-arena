# Infrastructure map review

The request graph is browser → Cloudflare → laptop-hosted cloudflared → four local app services (hub, game, usage, graphs). The physical laptop is containment, not another router. The hub process also serves the security view; usage does not. The map is scoped to four AFP public-app processes, not every local process or software/data dependency. OpenClaw also runs on the laptop, but its admin routes and internal reporting dependencies are not drawn. Outbound tunnel establishment is distinct from incoming request direction. GitHub CI tests and scans source; it is not deployment. The hosting/request map was rechecked on 7 December 2026 against safe systemd/PID/listener metadata, the current hub/security/usage source and public routes. Private tunnel configuration/rule precedence was not inspected. This static map is never a health monitor. The earlier 27 October inventory is retained below as history.

## Laptop hosting clarification — 7 December 2026

A shaded group alone made the laptop look detached from the software it runs. The model now has five explicit typed hosting relations from laptop to connector, hub, game, usage and graphs, kept separate from directed request/change flows. White dotted links have no arrowheads. Selecting the laptop highlights its hosted programs' relations and exposes five clickable “Runs here” entries; each program links back with “Runs on: Physical laptop”. These work in the no-WebGL accessible list too. The tinted host boundary is redundant grouping, not a substitute for those relationships.

Green arrows still show browser → Cloudflare → laptop-hosted connector → selected AFP service. They do not add a fictitious laptop routing hop or represent tunnel-establishment direction. The lower row is an illustrative authorized-change workflow, not extra machines or an automatic deployment pipeline. Four AFP processes is a scoped count, not a claim that OpenClaw and all internal data dependencies have been drawn.

The security-ownership correction is evidenced by the current hub server importing/dispatching the security handler, the usage server having no security dispatch, and local requests returning /security/ 200 on hub versus 404 on usage. Public security HTML matched the security module. No configuration or routing was changed; only the map's explanation was corrected.

## Blender correction
Before screenshots demonstrated edge-on monitor, signpost, chart, source graph and magnifier silhouettes and a collapsed tunnel arch. These six sculptures were rebuilt as broad, shallow low-poly relief models; the six unaffected sculptures and camera remain unchanged. Editable source: architecture-dashboard/art/infrastructure.blend. Reproducible script: architecture-dashboard/art/build-infrastructure.py. Export: public/assets/infrastructure.glb (139040 bytes), embedded geometry/materials only, no textures or remote resources.

Run with Blender 5 and NumPy available to its Python environment:

```sh
blender --background --factory-startup --python-use-system-env --python architecture-dashboard/art/build-infrastructure.py
```

The installed host required PYTHONPATH pointing to its existing Python 3.14 NumPy directory. No package was installed. Vendored GLTFLoader, BufferGeometryUtils and SkeletonUtils reuse the project's maintained Three.js distribution under public/vendor/THREE-LICENSE.txt (MIT). Only exact static paths are served; editable art and arbitrary asset paths remain inaccessible. The binary reader retains no-symlink/type/size/containment checks without broadening the source scanner.

## Verification

Run scoped unit tests:

```sh
node --test architecture-dashboard/test/infrastructure*.test.mjs architecture-dashboard/test/scene-geometry.test.mjs architecture-dashboard/test/label-layout.test.mjs
```

Portable browser verifier: architecture-dashboard/verify-infrastructure.mjs. Optional environment: PLAYWRIGHT_MODULE, CHROMIUM_PATH, HUB_ASSETS, EVIDENCE_DIR, LIVE_URL, NO_SCREENSHOTS. Use a short TMPDIR when the Chromium sandbox socket path would otherwise exceed its limit. The local font harness serves only known fonts/favicons; the production security policy is unchanged.

At widths up to 600px, selected-component details occupy normal flow below the scene rather than covering sculptures or evicting labels. Opening details moves focus to their title; Escape/close restores the original component control. Desktop retains the anchored overlay.

The matrix covers five widths (320–1440), all 12 labels, label/detail collision bounds, responsive panel docking without clipping, 44px controls, no horizontal overflow, every component and keyboard connection navigation, search recovery, Escape/focus restoration, actual orbit drag/reset, reduced motion and WebGL/context-loss fallbacks. Unit geometry additionally checks six GLB bounds/finite vertices and default edge clearance from unrelated sculptures. Renderer remains on demand; model-load failure preserves the complete textual map.

Mechanical detector warning: unresolved server template BASE_PATH prevents linked-CSS resolution, causing a false flat-type-hierarchy report. Actual stylesheet and screenshot show 48–76px title, 18px map heading and 16px body.


## Historical snapshot — 27 October 2026

The prior evidence inventory is retained below as history, not a statement of current geometry, CI configuration or service health. The December audit above supersedes its camera, routing and detail-panel descriptions.

The interactive explorer is /graphs/infrastructure inside the existing /graphs tunnel route, linked from the project hub. Its primary view is a real WebGL Three.js scene: perspective camera, lit low-poly hardware, orbit/pan/zoom with bounded controls, raycast selection, and directional edges. Browser, Cloudflare, one physical laptop, and the four laptop app processes form the visitor path; cloudflared is a software connector on the same laptop. A separately colored update path distinguishes local edit, optional GitHub shared source, deliberate authorized change to the running checkout and public verification. Spatial positions are illustrative, not rack topology or physical distance. The expandable searchable keyboard-accessible component list contains all 12 nodes; connection buttons and on-demand detail bubbles retain the complete meaning without WebGL. Labels use measured button bounds and projected sculpture bounds to avoid collisions; on cramped or expanded views, some names are deliberately hidden and the visible count is shown. Select an exposed sculpture or open the complete list below the scene. Context loss falls back to text. Rendering is on demand, with capped pixel ratio and no automatic animation.

Three.js 0.186.1 (MIT, license in architecture-dashboard/public/vendor/THREE-LICENSE.txt) is copied from the existing game dependency and self-served with OrbitControls via the graphs static allowlist; no CDN, analytics or remote model requests. Node and edge facts are in architecture-dashboard/public/infrastructure-data.js. The origin server caches the allowlisted assets at startup, so publish these files by restarting only afp-graphs after tests. No runtime endpoint, private configuration or live health is exposed.

### Evidence inventory (27 October 2026)

- Running user units: afp-hub, afp-game, afp-usage, afp-graphs and cloudflared-afp were active via systemctl --user list-units. Their service working directories and startup commands point to the local hub and separate checkout apps; these app services bind to loopback.
- Routing: the owner-managed config-after-graphs-20261014.json snapshot documents path-scoped usage, game, graphs, hub root and hub-assets rules with a same-host fallback. This new page uses the existing graphs route; no tunnel, DNS, proxy or Gateway change. Preflight public / and /graphs/ worked; unscoped /infrastructure was 404.
- GitHub: checkout origin points to the HSG Battle Arena repo; hub links the public GitHub repository. Local branch animation/grounded-move-polish had extensive unrelated uncommitted game/usage changes. No .github/workflows found in this checkout. No push-triggered deployment mechanism was verified. The UI claims none.
- Source graphs describe code, not live service health. Laptop user services and tunnel connector must be available. Game deployment docs confirm in-memory rooms reset on process restart.
- No dedicated deployment dashboard or its authentication model was verified. The public usage and source-graph links inform rather than deploy. Authorized operator/agent checkout updates and affected-service restarts are deliberate acts, not public controls. Administration routing/authentication details, credentials, private IPs, personal usernames, config paths and account IDs are not rendered.

Visitor routing is Cloudflare Tunnel to loopback service processes. The GitHub/deployment passage is conceptual, not an undocumented automated pipeline; rollback requires intentional local change and independent verification.

### Verification

Run architecture-dashboard npm test and hub server/hub/github-metrics tests; inspect public HTTPS route, stylesheet, JS module MIME/CSP imports, hub link, desktop/360px layout, keyboard navigation and reduced motion. The projected-font fallback tests cover 322×420 and 1200×680 at default and alternate camera states, both with and without a detail bubble; they are not a substitute for browser-rendered verification. This snapshot never implies current health.
