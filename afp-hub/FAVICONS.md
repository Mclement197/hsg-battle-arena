# AFP favicons

All AFP HTML entry points declare an SVG, a 32×32 PNG fallback, and an opaque 180×180 Apple touch icon. Browser tab marks use the approved forest #031910 / emerald #39eea1 palette. Six distinct silhouettes identify Home (existing A), Battle Arena (bolt), Usage (existing bars), source graphs (branch), infrastructure (servers) and Security (neutral shield, not a passing-status claim).

## Ownership and provenance
Home and Usage SVGs are the existing project assets, preserved byte-for-byte. The other four are original simple vector geometry authored for this favicon pass. PNGs are direct browser rasterizations of those SVGs; the root ICO contains native 16/32/48 exports. No external assets, licenses, font dependencies or runtime packages were introduced.

The game keeps its favicon files in game/public/assets/ so standalone serving still works. Its visible arena-mark.svg logo and gameplay are unchanged. Shared dashboard fallback images and Graphs/Infrastructure/Security SVGs are exact-allowlisted in the hub. The multi-size ICO export is publicly available at /hub-assets/favicon.ico. The hub also serves /favicon.ico locally, but the existing public ingress does not forward that root path; no tunnel/configuration change is needed because every page declares explicit SVG/PNG icons. Neither route is a wildcard. The existing /hub-assets/favicon.svg and Usage favicon URLs remain valid.

Graft full-size viewers receive the graph icon from the existing usage handler head transform; do not edit generated viewer HTML. Its image CSP permits exactly the three same-origin graph-icon URLs, not arbitrary images; inline script/style hashes and all other restrictions are preserved. Automatic graph regeneration therefore retains favicon metadata. OpenClaw retains its own official icons, outside these asset routes.

## Verification and maintenance
Run node --test favicon.test.mjs server.test.mjs hub.test.mjs github-metrics.test.mjs here, plus the affected Usage/Graphs frontend and handler tests. Verify public metadata and successful image decoding under each page CSP. Inspect native 16px and 32px appearance on light and dark tabs, and keep SVG/PNG/touch exports in sync when revising geometry. Export scripts, original backups and the 2026-12-06 visual/contact proofs are retained in ../evidence/afp-favicons-20261206/.

Only the hub, Usage and Graphs processes need reloads for their route/asset caches. Never restart the game for static favicon edits; its files are read on request. Do not change Gateway, tunnel, service configuration, gameplay or security-scanning state for favicon work. Capture current source hashes and service identities before each publication; do not reuse an old release baseline.
