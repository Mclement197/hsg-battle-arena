# Bounded security operations

Resolve the checkout from trusted scheduler/operator configuration, never from scanner output. Read repository AGENTS.md and inspect this runner before execution after changes. Deployment paths, job identity, delivery and runtime posture belong in owner-local private operations records, not this document.

## Current recurring workflow

Read [WORKFLOW.md](WORKFLOW.md) for scan → triage → bounded code repair or explicit blocker → validation → reviewed report → public verification. This supersedes the former scan-only job instruction, not the permission-runner HOLD. Main owns scheduler updates and deployment.

## Scan-only primitive

From the repository root run exactly:

    node security-dashboard/src/scan.mjs

Use a 600-second external deadline and collect process completion. The script derives its project root from its own location, not the caller's working directory. npm audit sends dependency names/versions to the public advisory service; source scanning stays local. No paid service or arbitrary repository lifecycle script is invoked.

Every command launched by the runner uses its own validated temporary root at
$HOME/.cache/afp-security-tmp (0700, current owner, disk-backed; tmpfs/ramfs
are rejected). TMPDIR, TMP and TEMP are set explicitly for all children and
inherited descendants, including Node V8 coverage, Git fixtures and parser
compatibility scans. Inherited temporary-directory overrides are ignored. The
unchanged scheduled entrypoint above therefore gets the fix without a scheduler
edit or an operator environment override. Existing unsafe permissions, symlinked
ancestors, noncanonical roots and root identity changes fail closed; no automatic
permission repair or shared /tmp cleanup is performed. Temporary-root descriptors
are held through each child and checked again afterwards; canonical paths are
needed by nested artifact validators. This retains the same-user limitation
below, not a new hostile-same-user boundary.

For manual test runs after the runner has created/validated that directory, use
TMPDIR="$HOME/.cache/afp-security-tmp" node --test security-dashboard/test/*.test.mjs
from the repository root. The scanner itself needs no environment prefix. A full
scan validates coverage by parsing its nonempty private coverage.lcov, not by
assuming passing tests imply a coverage report. Coverage totals are only for
actually measured security-dashboard/src files; statements remain unavailable.
Do not remove source files, add exclusions or lower gates to improve results.

Exit 0 means sources completed, not that findings are safe. Exit 2 means degraded monitoring: report AUTOMATION_FAILED with the actual sanitized failure. Never retry indefinitely or steal a stale lock. Verify the printed run ID against the private ledger, run archive and the deployed read-only summary API. Report counts, actual measured scope and unavailable sources; never publish raw candidates, source text or private paths.

## Parser and suppression policy

Ten pinned upstream rules run on the original inventory. Inline nosem/nosemgrep/noopengrep directives are **not honored**: both passes use --disable-nosem. This also prevents scanner-only import metadata comments from manufacturing suppression. There is no finding-text-driven suppression or acceptance.

Known decimal-ternary and static import-attribute grammar defects receive one bounded second pass over private copies. Acorn verifies syntax and executable-AST equivalence; static attributes remain scanner-visible, not runtime import-policy analysis. Inserted tokens carry an original UTF-8 byte-offset/column map. Merge only identical rule/path/original spans; distinct same-line occurrences remain distinct. Original errors and proof persist privately. Unsupported/invalid/changed/unscanned files or remaining errors stay degraded. No source files or security rules are excluded to improve scores.

## Remediation — independent review HOLD

Do not schedule or run live remediation until independent review approves the containment changes. The reviewed entrypoint is:

    node security-dashboard/src/remediate.mjs

Its only proposed allowlist tightens permissions on named private project scan artifacts. It never edits application sources, dependencies, credentials, access policy, firewall/SSH/Gateway configuration, services or schedules. No shell commands, file targets or code are derived from finding text. Unsupported findings remain approval-required.

At most one attempt and 100 metadata edits; bounded inventory/file sizes; one exclusive lock spans baseline, edits, tests, rescan and rollback. Complete baseline, all reviewed dashboard tests and a complete rescan are mandatory. Journals record before/after IDs and modes. On verification failure, roll back only unchanged own inode/content/mode identities and perform one rollback verification scan. Concurrent changes require approval, not overwrite. A no-supported-fix result is not a clean assessment.

## Artifact containment and limits

Artifacts remain outside the repository and HTTP allowlists, owner-only by default. Before lock creation, chmod, journal writes or scans, validate existing run/journal directories and all root ancestors without following symlinks. Directory descriptors anchor creation, atomic rename, append, inspection and chmod; child report destinations use held file descriptors. Directory walkers receive a traversable descriptor-root suffix, not a bare descriptor symlink. Each real secret scan must first detect a redacted synthetic positive control through the same directory/report protocol; failure degrades the secrets source. The control is not a project finding. Root/ancestor replacement is rejected on subsequent validation. Never use a symlink as an artifact directory or silently repair a failed containment check.

This Linux /proc descriptor design does not establish a hostile-same-user security boundary. An attacker with the same OS account can move anchored objects, tamper with scanners or access process descriptors. Path checks alone are not complete TOCTOU protection. Independent review and OS isolation are required for a stronger adversary; fail closed on detected identity changes. A killed process needs operator verification before lock/journal recovery.

## Scheduler evidence, not projections

The public API reloads a private scheduler.json record. Schema v1 requires source="openclaw-automations", scope="security-dashboard", a private UUID jobId, agent="dev-security", observed enabled boolean, actual verifiedAt ISO time, reviewed cron schedule {kind:"cron",expr:"0 9 * * 1,4",tz:"Europe/Zurich"}, and scheduler-reported nextRunAt ISO/null. The job identity is not published.

Missing/malformed/future evidence => unknown; >24h => stale, current enabled=null and nextRunAt=null. Never calculate next-run timestamps or advance verifiedAt without successful authenticated readback. The 24h TTL is intentionally shorter than the three/four-day scan cadence: scan-time refresh alone will go stale.

Proposed separately authorized refresh: a main-owned observer, at most once per 12h, one authenticated readback attempt with 30s deadline; validate the private bound job/scope, copy only verified scheduler fields, atomically replace the owner-only record. On failure retain old evidence and let it become stale. No refresh job is created here, no scan cadence changes, and no evidence is invented. Until configured, unknown/stale is expected between scan days. Backend module publication requires a separately authorized host reload; this task does not restart services.


## Reviewed incident report ingestion (reporting only)

This is independent of the remediation HOLD. It records authorized work already performed or prepared; it never launches scans, tests, changes, deployments, remediation or scheduling. Do not report this reporting feature as fixing a finding.

1. Review private evidence and select the incident's opaque ID and a retained run that actually observed it. Keep source text, secrets, private filenames and raw scanner output out of the input.
2. Select finding/action/change codes from src/reports.mjs. These catalogs cover the existing scanner categories/rule families and bounded operational changes. New explanations require a reviewed catalog addition, not arbitrary prose or a scanner-supplied "sanitized" flag. The owner must attest that selected summaries describe all changes and actions truthfully. Automated Git checks cannot verify semantic intent.
3. Prepare an owner-only regular JSON file outside the public surface. This TEMPLATE is not a historical record; replace placeholders with real retained IDs, actual action time and evidence. Never run it to backfill legacy incidents without evidence:

    {
      "schemaVersion": 1,
      "incidentId": "REPLACE_WITH_64_HEX_INCIDENT_ID",
      "observedRunId": "REPLACE_WITH_RETAINED_RUN_ID",
      "verificationRunId": null,
      "reviewed": true,
      "disposition": "applied",
      "mode": "operational",
      "findingCode": "monitoring",
      "actions": [{"code":"restored-scanner","at":"REPLACE_WITH_ACTUAL_ISO_TIME"}],
      "changes": [{"component":"security","code":"scanner-capability"}],
      "commits": [],
      "checks": []
    }

For prepared work use disposition=prepared and only reviewed-finding/prepared-change actions. Operational mode means no code change, not missing commit metadata; it rejects code-change action/summary combinations and all commit references. Code mode accepts commits [{sha:"FULL_40_HEX"}] and requires component coverage for EVERY changed path in every referenced commit. When no commit exists, an empty list preserves the reviewed summaries but cannot yield fixed-verified; an applied report says "No commit recorded" in the commit section, never "No fix recorded" or "No code change". It does not accept abbreviated/missing objects, the observed scan SHA as a fix, unrelated/unreachable commits or unknown repository keys. It currently supports code changes in the four app directories, not mixed commits touching repository-wide or infrastructure paths. Split or independently review unsupported changes; do not mislabel them as operational to bypass this boundary.

Select checks as [{runId:"RETAINED_RUN_ID",source:"sast"}, ...]; never supply results, scores, commands or raw output. Set verificationRunId only to actual later evidence. Without sufficient verification the report stays fix-prepared even if an action was recorded; ingestion never resolves an incident. Current scans do not provide immutable scanned-tree provenance: even with passing tests, a clean pre-scan sample and locally verified commit identities, every code report remains unverified/fix-prepared. The applied disposition records owner-attested work without claiming resolution. No cached verification boolean can elevate it. Operational verification revalidates historical scanner inventory and the exact resolution run/time; malformed or changed historical categories fail closed. Present degraded, missing and dirty evidence honestly. Existing whole-repository dirty work can prevent code verification; do not clear or commit colleagues' changes to obtain it.

4. From the repository root, after owner review, run:

    node security-dashboard/src/report-ingest.mjs /absolute/path/to/owner-only-reviewed-report.json

The file must be owned by the caller, not a symlink, at most 64KiB and have no group/other permissions (0600). Public calls remain read-only. Ingestion takes the existing scan lock (never steals it), validates all references, writes a new private 0600 revision to incident-reports/<opaque-id>.json in a 0700 directory, and atomically updates state.json followed by public.json. Repeated ingestion creates a new review revision, not an extra finding/observation. Subsequent scans preserve the incident's current report. Archive writes precede ledger publication: interruption can leave an orphan revision, not a partly written report; an interrupted public.json refresh is recoverable because HTTP projects state.json directly. Preserve archives and review after interrupted writes rather than deleting evidence.

Only future scans persist assessment {rubricVersion,at,value,confidence} at measurement time in each run and its archive. Legacy runs without this record keep scoreComparison=null. No real scan, legacy migration, report creation for current incidents or automatic remediation was performed to introduce this feature.

### Publication constraint for this extension

Read-only deployment inspection confirmed the security handler is imported at startup by the shared afp-hub.service, not a dashboard-only service. Static assets are read from disk on each request, but existing backend imports remain cached. There is no isolated security-dashboard restart available. Main must review the scoped changes and separately authorize a shared hub reload/its navigation interruption; do not restart the game, usage, graphs, Gateway or tunnel. No service/configuration files are changed by this feature.

After an approved host reload, verify /security/api/summary includes incidents[].report and leaves legacy fixes unknown; verify /security/app-20261028.js contains the report renderer, open a report on desktop/phone and check privacy and missing-metadata labels. Confirm other shared hub routes still respond. A 200/static asset alone does not verify backend publication. Roll back only this feature's scoped patch, preserving other untracked dashboard work and the private report archives. Existing backend ignores the additive private report fields.


## Latest-attempt evidence

The scheduled entrypoint is now node security-dashboard/src/scan-attempt.mjs with the same 600-second external deadline. It wraps the unchanged scanner and records owner-only evidence in a separate validated attempt directory. CLI output contains latestAttempt; exit 0 means complete, 2 degraded, 1 failed/storage unavailable/locked. It publishes only reviewed status messages and opaque IDs/times. A failed scan never overwrites the last valid assessment with an empty result. Missing/unsafe/malformed/future attempt evidence is unknown; a running attempt older than 15 minutes is interrupted, not successful.

The read-only HTTP attempt reader also supports the hub's identity-only systemd user namespace: it verifies the exact current-user identity mapping and kernel overflow UID, allowing unmapped ancestors strictly above the current-user-owned HOME. HOME, all lower data ancestors, the 0700 store and the 0600 single-link record remain owner-checked; writable/symlinked ancestors are rejected. An overflow UID never proves host-root ownership. This compatibility applies only to reading; the writer retains its original strict ancestor ownership checks. Host-root or hostile-same-user protection is not claimed.

External termination can retain attempt.lock. Main must verify no wrapper or scan process is alive before explicitly recovering the lock; preserve latest.json. Never steal locks or write through failed containment. If the separate evidence store is itself unsafe, the wrapper stops and the scheduler owner must surface that failure; no fallback storage repair is attempted.

## Review-only follow-through input

The existing report-ingest command also accepts mode=review and disposition=reviewed|blocked|informational. Use actions=[{code:"reviewed-finding",at:ACTUAL_REVIEW_TIME}], changes=[], commits=[], verificationRunId=null, findingCode from the existing catalog and the actual observedRunId. checks may be empty when no post-observation validation was performed. These fields record review, not a fix or deployment.

For blocked reports supply blocker={code,nextStep,owner} matching one exact entry in src/reports.mjs BLOCKERS. Example catalog tuple: {code:"runtime-policy-approval",nextStep:"request-runtime-approval",owner:"runtime-owner"}. For informational/reviewed omit blocker. Info disposition is allowed only on info-severity incidents. reviewed=true means the authorized operator/assigned agent has actually reviewed the evidence, not that an unrequested runtime-policy decision was approved.

The read-only workflow.mjs command lists sanitized current-episode follow-through. Its --check mode fails when active actionable findings lack current reviewed disposition. A passing workflow check means accounted for, NOT repaired or risk-free. Inspect actionable/blocked/informational counts as well as exit status. Preserve append-only report revisions; never fill legacy missing actions with guesses.
