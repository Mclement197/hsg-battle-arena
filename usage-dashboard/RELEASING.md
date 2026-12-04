# Releasing the usage dashboard

Treat collector, observer and web server versions as separate until verified. Editing source is not deployment: the web server preloads its modules and static assets. A fresh collector snapshot does not prove the public API can publish its new fields.

## Preserve boundaries

- Publish only the reviewed `usage-dashboard/` changes. Inspect Git status, branch, remote and staged diff; preserve unrelated game work. Commit and push the validated release to the intended GitHub branch without force-pushing.
- Keep configuration, observation policies/ledgers/receipts, `.local/`, credentials, private memory and synthetic fixtures out of Git.
- The dashboard is anonymous/read-only. Do not add login requirements, widen Gateway grants, change DNS/tunnel routing, or publish raw conversations to repair data access.
- Never bootstrap/reset existing observation history. A healthy, advancing observer needs no reload merely because the web service is outdated. Observer-code changes require a separate supported OpenClaw reload and compatibility review.

## Validate before deployment

```sh
cd usage-dashboard
npm test
node --check public/app.js
node --check src/server.mjs
node --check scripts/smoke.mjs
git diff --check
systemctl --user cat afp-usage.service
systemctl --user show afp-usage.service -p MemoryMax -p MemorySwapMax -p ExecStart
```

Inspect the existing unit and all drop-ins before merging. Preserve its PATH, private configuration selection and hardening. The reviewed large-snapshot budget is **512 MiB for the service**, **no swap**, and **128 MiB for the parent Node heap** (`node --max-old-space-size=128`). The reporting CLI and Graft worker share the service cgroup; changing only one budget does not reproduce the bounded capacity test. The example unit in `deploy/` documents the combination. Do not copy over unrelated local settings.

Once source, tests and any resource merge are reviewed, reload systemd only if unit settings changed, refresh the existing collector service, and restart **only** `afp-usage.service`. Do not restart the Gateway, game, hub or tunnel.

## Verify what anonymous visitors receive

```sh
NO_PROXY=127.0.0.1,localhost no_proxy=127.0.0.1,localhost node scripts/smoke.mjs http://127.0.0.1:18891 --skills-release
node scripts/smoke.mjs https://afp.mclement.ch --skills-release
systemctl --user show afp-usage.service -p ActiveState -p NRestarts -p MemoryCurrent -p MemoryPeak
```

`--skills-release` requires a nonempty installed catalog, per-agent catalog coverage, a fresh observer receipt with genuine nonzero instruction-read counts and per-agent attribution, and exact deployed/source bytes for all fixed frontend assets. It is a release check for this activated installation, not a requirement that every new installation already have observed reads. The normal smoke mode remains usable without observation. Both modes verify anonymous/no-cookie/no-store access, the current sanitized schema, measured usage, page routes and rejection of private/auth endpoints.

Also verify the real public origin in fresh desktop and mobile browser contexts: navigate to Skills, search, change date filters, refresh and use Back/Forward. Check known counts and the inventory separately; missing prices/history must remain explicitly unknown rather than invented zeroes. Use the existing `verify-usage.mjs` harness with an explicitly chosen sanitized fixture and a short disk-backed TMPDIR; private test evidence stays outside the repository. Test concurrent visitors with bounded traffic and honor Retry-After. Do not inject test observations into production.

Record observed test counts, real public data/asset results, resource health, limitations and the pushed commit. Already-open tabs need a reload to load a newly deployed frontend. Source tests, HTTP success, receipt-only changes and configuration alone are not proof of rendered data or real skill reads.
