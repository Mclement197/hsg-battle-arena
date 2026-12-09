# AFP architecture explorer

Platform: web. The user approved the AFP homepage redesign, authorized /usage, then explicitly requested /graphs next on 2026-12-01. /usage is being finished separately; /graphs is authorized concurrently. The user then explicitly authorized /graphs/infrastructure. Security remains held for later approval.

Public source-backed explorer at /graphs/ has repository, battle game and usage views, source/inference explanations, searchable metadata-only inventory, fit/100%/125% scaling, automatic source refresh, bounded manual regeneration, SVG downloads and native editable draw.io export. This is source architecture, not runtime health. Preserve all data and controls.

Pinned design: match the approved homepage/game forest-black #031910, panel #092b20, emerald #39eea1, white #f0fff7, muted #b1cebf, border #3d6957, local Barlow and Barlow Condensed 800 italic. Apply the identity as a readable workbench, not decorative game art. Existing Graphviz SVGs/exports stay unchanged on a light drawing surface for readability. No external service, framework, new dependency, fake metrics or glows.

Scope: index.html/styles.css and targeted docs only for delegated UI work. Main handles a minimal document-only CSP allowance for existing same-origin /hub-assets/ Barlow fonts. All app.js polling/state behavior, scanner/render/export semantics must remain unchanged. The separately authorized infrastructure extension changes only its HTML/CSS and eight palette-only JS expressions; topology, geometry and interactions remain unchanged. No credentials, telemetry, config, service or live files may be edited by the child.

Local source: /home/mathis/hsg-battle-arena/architecture-dashboard (read-only until main publishes). Before captures and copies: ../../before/. Approved homepage visual reference: /home/mathis/.openclaw/workspace/afp-hub/. Existing maintained @viz-js/viz and native DOM cover this task; no new custom rendering library is needed.
