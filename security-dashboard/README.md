# Security evidence dashboard

Public read-only route: https://afp.mclement.ch/security/ (redirect from /security). This replaces the previous manually maintained static page using the existing application origin. The old static HTML remains archived locally, not served by the live handler. No new app service, paid platform or persistent agent was introduced.

## Local checks

- npm test — deterministic incident, scoring, privacy, HTTP, lock, parser and interface regressions.
- node src/scan.mjs — bounded real scan; writes restricted local artifacts, prints only sanitized summary. Exit 2 deliberately records degraded monitoring. All scanner children and descendants use a validated owner-only disk-backed temporary root, independent of scheduler/operator TMPDIR; see RUNBOOK.md. This also protects Node V8 coverage generation from shared /tmp quotas.
- Node 24 required. Pinned Acorn 8.15.0 validates scanner compatibility views; install with npm ci --ignore-scripts. Node V8/LCOV measures lines/branches/functions for security-dashboard/src only; statements are unavailable, not estimated. No claim of repository-wide test/security coverage.

The existing hub imports src/handler.mjs. Exact assets, /security/ and /security/api/summary are GET/HEAD only. Public mutations, raw reports, arbitrary paths, query selectors and source files are denied. Arbitrary nested fields are dropped at the boundary. Secret matches and source snippets are never included, even when an upstream tool supplies them. There is no public acknowledgement, resolution, deployment or scanner-launch endpoint.

## Evidence and incident lifecycle

npm audit uses each of game, usage-dashboard, architecture-dashboard and security-dashboard lockfiles, including dev dependencies. Known advisories, vendor CVSS and CWE are ingested only when actually supplied. A CVE-specific total is N/A because npm does not consistently provide CVE identifiers.

Gitleaks 8.30.1 remains the only secret scanner. Its 222 bundled maintained rules are inherited by `gitleaks.toml`; two project semantic checks add browser-public sensitive configuration and credential-bearing database URLs. Provider tokens/private keys are not reimplemented. The same `secrets` source, incident lifecycle, score and dashboard projection are used; no dependency or second scan job is added. Opengrep 1.33.0 and its ten pinned rules are unchanged. See [secret coverage](SECRETS.md) for exact inventory, limitations and synthetic checks. This is bounded static analysis, not exhaustive coverage or exploitation testing.

OpenClaw security audit is read-only, with no fix/deep network probe. Every returned finding, including informational observations, is retained as an incident; only check IDs/severities are retained privately and public details use reviewed category-level descriptions. The connector installed version and independently observed running executable are compared with the reviewed October 2026 vendor minimum and with each other. This is not a current advisory feed or a full OS/runtime/fleet inventory. Historical connector remediation is a clearly marked resolved report, not a score bonus.

Fingerprint = SHA-256(source, finding kind, component, scanner-stable key). Unchanged findings produce additional observations, not duplicate reports or repeat lifecycle alerts. New, changed, reopened, resolved and accepted-risk states are representable. Verified absence only resolves an open finding when the exact scoped source completed. Accepted risk does not erase a finding or remove its score penalty. There is intentionally no automatic risk acceptance or public mutation. Private ledger edits require operator review; no mutation CLI is exposed.

state.json and public.json use same-directory temp files plus atomic rename and 0600 mode; root data directory is 0700. Per-run archives and append-only observation/event records retain evidence. The exclusive lock is never silently stolen, and each external process has a deadline; source scans are memory/file-size/worker bounded. The entire scheduled run must have a 600-second deadline. Private artifacts stay outside Git and every HTTP file allowlist.

## Score v1.0.0

Security-category weights: SAST 25, dependency advisories 25, secrets 20, configuration 20. Quality weights: measured line coverage 5 and test pass rate 5. These quality metrics are not security guarantees. Each measured security category starts at 100 and loses 40/20/8/2 per active critical/high/medium/low finding, floored at zero. Accepted risks remain active for scoring. Resolved history contributes nothing. Missing/failed categories earn zero and reduce measurement confidence (the available rubric weight); no missing value is synthesized as a pass. Older than 48h halves the weighted score; older than 7d scores zero. This is a transparent local prioritization index, not CVSS or an industry certification.

## Scheduling and bounded remediation

Scheduler truth is a separate verified-readback metadata contract, not a hardcoded authorization claim or a projected next-run timestamp. Main owns updating the existing Mon/Thu 09:00 Europe/Zurich dev-security job and populating scheduler.json. Missing metadata means unknown; evidence >24h means stale, never disabled/enabled by assumption. See API.md and RUNBOOK.md. This implementation does not change jobs or restart services.

The remediation entrypoint is on independent-review HOLD. Do not activate or run live remediation until containment changes are approved. After approval, node src/remediate.mjs permits only reversible permission tightening of named project scan artifacts. It preserves all source/dirty work, holds the scan lock throughout, caps edits/attempts, requires tests and a rescan, journals before/after, and rolls back only unchanged own metadata edits. All actual unsupported security findings remain approval-required. No runtime configuration or dependency upgrades are automated. Main must obtain independent review before scheduling it. Its external deadline is 900s (scan-only remains 600s).

Inline scanner suppressions are disabled in both passes. Distinct occurrences use original UTF-8 spans and are never collapsed by line. The parser integration retains all ten rules and original file inventory. One bounded second pass uses private AST-verified compatible copies for decimal ternaries and static import attributes. Original errors and per-file proof remain in private sast.json; unresolved errors still degrade monitoring. Import attributes are preserved as scanner-visible comments, not runtime import-policy analysis; application files never change.

## Containment, publication and rollback

Root ancestors and existing run/journal directories are validated before artifact mutation. Linux directory descriptors anchor owned artifact operations; child report paths use held file descriptors. Symlinks/identity changes fail closed. This is not a security boundary against a compromised same-user account; see RUNBOOK.md for the exact limitations.

The metadata TTL is 24h, shorter than the scan cadence. A separately authorized main-owned 12-hour authenticated readback observer is proposed, not configured. It may write evidence only after a successful exact-job readback; failures leave evidence to become stale. No next-run time is calculated. Unknown/stale between scan days is expected until independent refreshing exists.

No deployment, scheduler edit or service restart is performed by this change. Long-lived host imports need separately authorized reload before new backend contracts are live. Static assets and a public 200 are not proof of updated backend imports or browser verification. Deployment identifiers, runtime posture and exact operational rollback records stay in owner-local evidence outside this repository.

Permission rollback uses the private attempt journal and changes only unchanged own inode/content/mode identities. Implementation rollback must preserve other dirty work and review current source against the scoped patch; never restore an entire stale checkout or configuration. Rule provenance/license files remain alongside the pinned rules. No paid service or scanner upgrade is introduced.


## Detailed incident reports

Incident disclosures now separate the finding/impact, reviewed actions actually taken, component change summaries, locally verified fix commit references, scoped validation and optional measured before/after run scores. Pre-scan sampled source revision and dirty state are distinct from fix commits and do not establish immutable scanned-code provenance. Applied code reports remain owner-attested/unverified; current scans cannot produce a code fixed-verified status. Existing lifecycle and scoring are unchanged; no finding is fixed by adding reporting.

Legacy incidents explicitly say "No fix recorded" / "Not recorded". Operational remediation is labelled "No code change" only when recorded as such. Future operator-reviewed reports use the bounded local write path in RUNBOOK.md; arbitrary scanner prose, raw diffs, secrets and remote URLs cannot become public fields. Exact public repository links remain disabled until owner allowlisting. Future scans retain contemporaneous score measurements, never fabricated historical gains.

Focused report checks:

    node --test test/reports.test.mjs test/report-ui.test.mjs test/model.test.mjs test/handler.test.mjs test/frontend.test.mjs test/frontend-polish.test.mjs test/runner.test.mjs

Production backend publication needs the shared hub's independently approved reload; there is no isolated security-dashboard service restart. No activation, scan, remediation, service reload or scheduler change is part of this reporting implementation.


## AFP interface modernization — 2026-12-03

The Security page inherits the approved AFP forest/emerald system and existing same-origin Barlow fonts. A compact assessment keeps confidence, scan age, scheduler uncertainty and the limited coverage scope visible, with native section links into incident reports, scanner evidence and methodology. Search, severity/status/date filters, chart drilldowns, accessible tables and detailed incident disclosures retain their existing data contract. Keyboard focus, 44px targets, reduced motion, narrow-phone layouts and an honest no-JavaScript Home exit are covered.

The only client behavior correction is native Clear filters timing: render after the browser has reset control values, not from a microtask that may run before its default action. This pre-existing bug was reproduced on the original public UI and covered by a regression before the fix. No filtering rules or security facts changed. No-script CSS remains in the external same-origin stylesheet; no inline style permission is added.

The only server change grants font-src self to successful /security/ HTML GET/HEAD responses. APIs, JavaScript/CSS assets, redirects, errors, cross-origin restrictions and denied routes retain their original policies. Scoring, incident projection, scanners, private artifacts, scheduler and remediation logic are unchanged. The shared hub loads that handler; there is no isolated security-dashboard service to start.

Verification: npm test passes 120/120, including exact HTTP/CSP boundaries and the native reset regression. Candidate browser checks pass 27/27 at 1440, 1280, 768, 390 and 320 CSS pixels, covering native controls, full report disclosures, actual font loading, stale/expired/missing/zero evidence, source failures, initial-load and refresh recovery, no-JavaScript and reduced-motion states. Synthetic browser fixtures are explicitly TEST_ONLY and never persisted to live data. Publication additionally requires actual public byte/header/font verification and a smoke test after the shared hub reload; disk edits alone do not prove delivery. Owner-local evidence retains the captures and detailed results.


## Security follow-through — 2026-12-04

[WORKFLOW.md](WORKFLOW.md) defines the owner-authorized recurring agent assignment: publish scan findings, review each one, prepare scoped repairs in isolated non-served candidates for Main’s integration review, validate the candidate, ingest an incident report, and verify the public projection. Policy, trust, credential, dependency and deployment decisions remain explicit blockers with an owner/next step rather than blank reports or silent changes. The existing cadence is preserved; the scheduler remains the authority.

Review-only records support blocked/informational/in-progress work without fabricated code changes. Public workflow labels distinguish scanner recovery from an attributable fix. Applied code reports keep the immutable-provenance limitation; no fixed-verified code claim is introduced. Known runtime checks get source-reviewed issue explanations, never raw audit text.

Use scan-attempt.mjs as the scheduled scan wrapper. Separate latest-attempt evidence makes failed/interrupted attempts visible beside the last valid assessment. Read RUNBOOK.md for failure/lock handling. The permission-only remediation CLI is now explicitly disabled with HOLD, and its verification helper rejects empty, skipped, malformed or unreviewed test inventories. This guard is not activation of that runner.
