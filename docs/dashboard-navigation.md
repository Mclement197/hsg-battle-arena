# Dashboard navigation and Skills evidence — 5 November 2026

## Owned dashboard inventory

The live hub links to usage, architecture, infrastructure and security. Bounded checks of their actual HTTP allowlists and frontend navigation found:

- /usage and /usage/: overview.
- /usage/models, /usage/agents, /usage/skills, /usage/activity: the same shell, including query-selected entity details, search/date filters and trailing-slash forms.
- /usage/graft: embedded Graft Code/Outline graph; /usage/graft/viewer/index.html: independently opened full-size graph.
- /graphs redirects to /graphs/; its #overview, #game and #usage views share a header.
- /graphs/infrastructure: infrastructure map, component details and accessible component list.
- /security redirects to /security/; incidents, checks, method and expanded incident/check details share a header.

All these owned shells now expose a visible native **Home** link to https://afp.mclement.ch/, with the accessible name “Home — AFP project hub”, a 44px minimum touch target and a keyboard focus indicator. The standalone/embedded Graft header is decorated at the owned HTTP integration boundary, before computing its exact CSP hashes; _top navigation exits the iframe correctly. Regenerating the graph cannot remove the link. Installed upstream viewer JavaScript is untouched.

The project hub / is already the destination and has its existing header Home brand. /game/ participant/presenter screens are game UI, not dashboards, and were not changed. Native diagram/source downloads are resources, not dashboard shells. /openclaw/ is the vendor Control UI, not one of these owned apps; no installed OpenClaw files or Gateway lifecycle were changed. The historical hub security/index.html is not on the live HTTP allowlist.

## Skills finding: unavailable observations, not broken client routing

An anonymous public GET of /usage/skills returned HTML 200. The public /usage/api/usage returned 200 with scopeMode: installation, installationDetails.skills.status: unavailable, reason no_installation_skill_instrumentation, empty skills and null daily skill observations. Served app.js matched the checkout byte for byte.

Executing the real frontend with this public response and dispatching its actual delegated Skills click listener successfully changed history to /usage/skills, selected the Skills page and rendered “Skill reads unavailable”, with no request/error notice. Direct routes and browser-history callbacks behave the same. Therefore an actual failed Skills navigation was **not reproduced**. The measurable missing feature is skill-read evidence: this installation has not enabled its separate observer. The existing README records that activation was previously blocked during plugin reload and restored to scoped configuration.

The frontend explanation now explicitly says observation is **not enabled**, rather than implying a navigation failure or zero use. No counts are invented and no global collection is enabled as a workaround. Activating installation-wide skill telemetry would require separate, reviewed operator authorization outside this dashboard-source assignment, a working supported plugin-reload path and actual successful observation receipts. It must not be “fixed” by reading transcripts, publishing instruction bodies, reinitializing private ledgers or restarting the Gateway. Skill usage counts remain unavailable until that blocker is resolved.

## Verification

Regression coverage dispatches the actual click handler, tests direct and trailing-slash Skills routes, Back/Forward callbacks and failed refresh with retained data. Existing tests also cover observed, empty, stale, malformed and unavailable skill snapshots. Navigation regressions cover each owned HTML header and successive Graft exports, preserving scripts and exact stylesheet CSP hashes.

Managed browser opening timed out twice (initial attempt plus one permitted retry). No alternate browser launch or policy bypass was used. DOM-harness and HTTPS evidence are not rendered desktop/phone or real-browser click verification.

## Published verification

Published at 10:40:35 CET by restarting only afp-usage.service and afp-graphs.service. The hub serves security HTML/CSS from disk and needed no restart. Both dedicated origins remain active with NRestarts 0. Gateway PID 6271 and hub PID 6267 were unchanged; no service configuration, auth, telemetry scope, timer or installed vendor bundle changed.

- Focused usage frontend/HTTP plus dashboard inventory: 73/73 pass.
- Security suite: 44/44 pass. Hub integration suite: 27/27 pass.
- Full usage suite: 255/256 pass; the already-documented, unchanged installation-skills service-stop/reload test still fails at line 389 with a missing count row. It is not used to claim observer activation.
- Architecture suite: 38/39 pass (also with serial file execution from its documented directory); unchanged regeneration cooldown test expects 429 but sometimes receives 202. The same regeneration file passes 3/3 alone. No server/regeneration implementation changed.
- Anonymous public HTTPS: 18 route/query/trailing-slash variants returned 200 after redirects and contained the accessible header Home link. Seven served HTML/CSS/JS assets exactly matched local source hashes. Home destination/hub navigation passed, and eight private/source/state URLs returned 404. Graft reports ready after automatic regeneration.
- JavaScript syntax and git diff --check pass. No commit or push.
