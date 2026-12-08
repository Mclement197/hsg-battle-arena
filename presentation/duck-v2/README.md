# Yellow rubber-duck homepage candidate

Dependency-free yellow rubber duck for the existing AFP homepage. A new candidate, not the frozen white pixel-art rehearsal. The repository contains only this portable kit; the homepage is hosted separately.

## Release gate

Branch publication and merge are authorized. **Production activation is NOT authorized. Wait for explicit user approval before live writes, service restarts or deployment.** These tools never push, merge, restart or publish the website. Neither this document nor prior rehearsal activation language grants release permission.

## Behavior

Original inline SVG: round yellow rubber body, orange bill, alternating orange feet. Size 92×100 desktop and 74×80 mobile. Travel 76px/s with edge reversals and varied-height ballistic hops. Click, tap, Enter or Space boosts to 190px/s for four seconds and shows "I'm fixing bugs!" for 2.6 seconds. Repeat activation refreshes, never stacks. Hover, focus and Escape do not stop the duck.

Only the small button intercepts pointers; wrapper and bubble are click-through. Reduced motion keeps it static with speech feedback. Hidden tabs suspend animation; QR dialog and fullscreen hide it until closing. No dependencies, runtime network calls, sound, tracking or global layout changes. Preserve Usage dashboard → How it runs → Security testing → Architecture graphs and the existing GitHub language breakdown.

## Checks (Node built-ins only)

    node --test test.mjs
    node --test payload/yellow-duck.test.mjs
    node apply.mjs check --target /explicit/staged-homepage

No install/build required. For browser rehearsal, first create a complete private copy of the current homepage and assets, excluding backup directories. prepare creates patch fixtures ONLY, not a runnable website. Until production approval, enable only in private staging:

    node apply.mjs prepare --source /explicit/disabled-homepage --target /explicit/new-fixture
    node apply.mjs enable --target /explicit/staged-homepage --check
    node apply.mjs enable --target /explicit/staged-homepage
    node apply.mjs check --target /explicit/staged-homepage
    node apply.mjs disable --target /explicit/staged-homepage --check
    node apply.mjs disable --target /explicit/staged-homepage

Run the staged homepage's full Node suite and desktop/mobile browser acceptance separately: yellow artwork, both travel directions, hops/feet, click/touch/Enter/Space boosts, speech expiry, hover/focus continuity, reduced motion, hidden tabs, pointer pass-through, QR/fullscreen suppression, original navigation order and CSP/console errors. Emulation does not establish physical-phone/projector smoothness.

## Guarded application and rollback

Manifest hashes cover nine kit files, excluding manifest.json itself. SHA256 detects integrity errors; it is not a signature. Review source before trusting it. Whole-file before/after hashes guard index.html, server.mjs, server.test.mjs and README.md; only minimal changed lines are exported. New payloads: hub-assets/yellow-duck.css, hub-assets/yellow-duck.js and yellow-duck.test.mjs. All seven paths preflight before writes. Unrelated edits or payload mismatches block. Never weaken hashes to bypass drift; rebase and capture a newly reviewed kit instead.

Explicit targets are mandatory; symlinks/nested kit-target paths are refused. check and --check never write. Repeated actions are no-ops. Disable restores exact baseline integration and retains inert payloads/tests. Originals are owner-only files under .duck-demo-backups in the target: never publish those directories.

Writes are atomic per file, not a site-wide transaction. Enable stages payloads before homepage references, disable removes homepage references first. No concurrent editors should modify targets. Known interrupted states can resume; unknown drift blocks. The application owner separately handles ownership/ACL preservation, route reload and deployment after approval.

## Refresh and publication hygiene

Use a fresh reviewed tool copy without manifest.json. Supply complete private disabled/candidate trees without backup directories; disabled capture inputs omit the three retained payload files. Complete candidate edits and review before capture:

    node capture.mjs --before /explicit/private-before --candidate /explicit/private-candidate
    node --test test.mjs
    node --test payload/yellow-duck.test.mjs

Capture rejects changes outside the seven allowed paths and private home paths in exported snippets. Review integration.json and payloads manually; path checks are not a full secret scan. Publish ONLY manifest.json and its exact files-map paths under presentation/duck-v2. Never publish private homepage copies, operator runbooks, browser checks/evidence, environment files, operational originals or backup directories. Tests retain scratch fixtures locally; exclude these from publication.

## Deployment plan AFTER approval

Recheck disabled live baseline read-only. Recreate a private complete staging copy from current live files and repeat tests. Inspect service state; verify exact tested hashes and keep private originals outside public paths. Stage only reviewed assets and allowlisted routes, retaining old index. If routes need reload, restart only the homepage service after approval, wait for socket readiness and verify loopback asset SHA256. Publish reviewed integration files with index.html last. Verify public HTTPS hashes, desktop/mobile behavior, unchanged navigation/QR/CSP and unrelated service PIDs. On drift, stop rather than overwrite newer files. Rollback uses the reviewed disable operation and exact known originals, never an old full-site copy.
