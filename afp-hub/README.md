# AFP project hub handoff

Root page: `index.html` → `/`. Scoped assets: `hub-assets/hub.css` and `hub-assets/hub.js` → their matching `/hub-assets/` paths. The local server in `server.mjs` also serves `/hub-assets/github.json` with normalized public repository counts; it does not proxy or implement the navigation targets.

The page links to `/game/` (HSG Battle Arena) and `/usage` (the separate usage dashboard), plus `/graphs` (the source architecture explorer). The static infrastructure explainer is linked at /graphs/infrastructure under the existing graphs route. OpenClaw is intentionally not displayed on the hub; its existing direct route is unchanged. These services have routing outside this server.

## Public feature release checklist

When publishing a user-authorized public app or page under this domain, add a matching navigation link in `index.html` before marking the release done. Confirm the destination is actually public, verify the root link and destination through `https://afp.mclement.ch`, and run `node --test server.test.mjs`. Keep existing links intact. Do not list private or internal tools automatically.

Requires Node 24. From this directory:

```sh
node server.mjs                  # http://127.0.0.1:18890
PORT=18891 node server.mjs       # optional local port override
node --test server.test.mjs hub.test.mjs github-metrics.test.mjs # deterministic API/security/UI tests
```

The server binds only to `127.0.0.1`, uses exact GET/HEAD allowlisted paths, and returns 404 for all other paths. It is not an internet-facing server or a replacement for an authenticated reverse proxy. No service installation or deployment is included.

## Homepage redesign (1 December 2026)

The user requested a sequential redesign of /, /usage, /graphs/, /graphs/infrastructure and /security/. This release changes **the homepage only**. Wait for user review before starting the next page.

The hub inherits the game’s forest-black/emerald identity, locally served Barlow fonts, square panels and angular primary action. A game-art feature sits beside a four-link dashboard directory; the repository strip keeps the original GitHub logo, eased eyes, real metrics and compact motif. See PRODUCT.md, DESIGN.md, HOMEPAGE-BRIEF.md and ASSETS.md for scope and provenance. These documents and provenance sidecars are deliberately not HTTP-allowlisted.

The supplied 512×512 GitHub PNG is unchanged. SVG eyes retain their original coordinates; pupils use frame-rate-independent 85ms exponential easing, bounded to a 12×17-unit ellipse. Frames stop when settled. Leave/cancel eases to center; blur, visibility, resize and preference changes reset immediately. Reduced-motion, coarse-pointer and touch users get static centered eyes. The thin line motif keeps its original 82px slot, 10px gaps and 30/52px vertical bars, with vertical-only animation and an offscreen pause; it is hidden below 1050px because it is decorative.

No runtime dependency, external font or analytics was added. The server exact-allowlists the copied fonts, three game WebP images, favicon and font licenses. CSP remains same-origin-only, without unsafe-inline/eval. All navigation and repository information remain available without JavaScript. Responsive layout changes at 1050px/760px, with a narrow-phone adjustment at 380px; reduced-motion and forced-colors preferences are supported.

Verification: node --test server.test.mjs hub.test.mjs github-metrics.test.mjs covers original interactions, source metrics, route security and new asset MIME/allowlisting. verify-home.mjs is an optional local Playwright smoke harness (uses the existing host install, no new dependency); LIVE_URL selects public verification and EVIDENCE_DIR sets screenshots/report output. Managed-browser startup is unavailable on this host; the isolated existing Playwright renderer works. Desktop and mobile screenshots, five viewport checks (320–1440px), keyboard skip, reduced motion and JavaScript-disabled behavior are recorded under ../evidence/afp-home-20261201/. The previous homepage is retained in that evidence directory’s before/ folder.

Metrics are rendered before the HTML response, so there is no client-side loading transition or late layout shift. A cold/expired cache may wait up to four seconds for GitHub, then displays an explicit unavailable state rather than fake counts. Reload the page to refresh its displayed snapshot.

The only upstream is the public GitHub API for `Mclement197/hsg-battle-arena`: repository metadata, one commit on the explicitly selected default branch, and contributors with anonymous contributors included. With `per_page=1`, GitHub's last pagination page gives the count; canonical repository-ID pagination links are accepted but never fetched. Contributor data may itself be cached by GitHub. Stars were deliberately omitted.

The process-local cache refreshes on demand every 10 minutes, coalesces concurrent requests and backs off on failures (honoring Retry-After/rate-limit reset). Last successful counts may be served for up to 24 hours with a visible stale label and fetch timestamp. A private/missing repository clears the cached counts. The JSON route returns 503 and null counts when unavailable; stale/fresh snapshots return 200. Cache resets on service restart. All responses remain no-store.

Upstream reads share a four-second deadline, reject redirects and bodies over 64 KiB, validate the repository/branch/pagination, and escape upstream branch labels. No request URLs, cookies, client IPs or incoming headers are forwarded to GitHub. Exact route allowlisting and loopback binding remain intact; navigation destinations retain their existing external routing/auth.

Deployment uses the existing dedicated `afp-hub.service` user service; only restart that service after tests. No gateway, reverse proxy or service configuration changes are needed. Publish new allowlisted assets and server routes first, verify their readiness, then atomically replace the homepage CSS and template. Use Node `http.request` for loopback readiness checks: the shell environment may proxy global `fetch` even for 127.0.0.1. Keep the old template active until readiness succeeds.

## Live security integration (28 October 2026)

The manual-only /security/ snapshot is superseded by the measured security dashboard in /home/mathis/hsg-battle-arena/security-dashboard. The original security/index.html remains a local historical artifact; it is no longer on the HTTP allowlist. The live handler permits only the reviewed page, frontend assets and GET/HEAD /security/api/summary. It projects private scan state through a nested public allowlist and does not expose raw reports, source, arbitrary files or mutation controls.

Only afp-hub.service is used for this integration; no extra dashboard service/timer. Before module deployment, run the hub tests and security-dashboard backend tests. Main owns the final combined frontend/backend publication and must not overwrite concurrent frontend work. Only restart this hub service when necessary; never restart the game, connector or Gateway for a dashboard update. The narrowly scoped existing tunnel security rule admits /security and descendants at this same origin; all other ingress rules are preserved. Scheduling remains explicitly BLOCKED until authenticated owner/operator activation and a real automation-tool-triggered execution are proved.

See the security-dashboard README.md and RUNBOOK.md for scanner scope, incident lifecycle, score v1, restricted evidence, proposed automation and operational limits. The API is evidence publication, not an authorization mechanism for remediation.

## Website QR sharing (7 December 2026)

The homepage header now exposes a local QR thumbnail and a persistent clickable
address, afp.mclement.ch. The QR encodes exactly https://afp.mclement.ch/.
Clicking the image opens a viewport-filling native dialog with a large QR and URL.
It also enters browser fullscreen when supported; rejection or lack of that API
leaves the full-viewport dialog working. Close/Escape restores focus and scrolling.
The native dialog must be opened AFTER fullscreen entry resolves, otherwise
Chromium can put the fullscreen root above the dialog. Existing fullscreen is not
owned or exited by this feature. Without JavaScript, the address still works and
the thumbnail links directly to the SVG.

The static black-on-white SVG was generated locally with the already-installed
MIT-licensed qrcode 1.5.4, medium error correction and a four-module quiet zone.
It adds no runtime dependency, QR service, analytics or CSP relaxation. Only
/hub-assets/join-qr.svg is newly allowlisted; provenance stays private.

Checks: node --test server.test.mjs hub.test.mjs github-metrics.test.mjs favicon.test.mjs qr.test.mjs.
Browser scripts and before/after evidence are in ../evidence/afp-qr-20261207/.
They check 320/390/768/1440px, keyboard closing/focus, JavaScript-disabled fallback,
native fullscreen and denied-fullscreen fallback, landscape, scroll locking and
QR/image occlusion. An independent jsQR decoder reads both rendered thumbnail and
large image and verifies the exact payload. Decoder tooling is evidence-only,
not served or used by the website.
