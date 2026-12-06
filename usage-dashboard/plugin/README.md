# AFP prospective skill instruction observer

**Current verification (2026-12-06):** the authorized hot reload applied the read-path repair as generation 4 without a Gateway restart. Genuine relative/cursor-zero and canonical newly reviewed skill loads each added exactly one; all 39 earlier receipts and the durable activation/attribution start 2026-12-03T17:52:42.704Z were preserved. The v4 ledger and heartbeat remain healthy. Earlier blocked-activation notes below are historical. Do not bootstrap again or reload an already healthy observer merely to update the web service.

Local native OpenClaw plugin; Node standard library only. Source changes alone do not install, enable, reload or reconfigure it; the dated verification above records the separately authorized activation. This observes **successful named instruction-load calls**, not skill execution, compliance, or task success. There is no historical backfill and no transcript reader.

## Reviewed integration (operator only)

After security review, merge settings into existing OpenClaw config; preserve all unrelated plugin load paths, allow/deny entries, and settings. Prepare a canonical, local, private directory **outside this repository** owned by the Gateway user (directory mode 0700, files mode 0600). No symlink components, hardlinked files, network shares, or secrets belong here. The scoped collector maintains the allowlist using atomic replacement and reads events; rotation/retention remains an operator responsibility. The plugin does not create directories or change permissions.

Allowlist JSON: an array of exact session-key strings (objects are rejected):

~~~json
["agent:main:dashboard:project-example"]
~~~

No implicit child-session inclusion, prefix matches, global curator counts, or guessed attribution: the collector must explicitly allowlist each verified project session/child key before its first load.

Expected entry config, exactly two required absolute local paths. Map the collector’s allowlistPath directly and its skillEventsPath to the plugin’s eventsPath; do not pass the whole collector config:

~~~json
{
  "plugins": {
    "entries": {
      "afp-skill-observer": {
        "enabled": true,
        "config": {
          "allowlistPath": "/home/mathis/.config/afp-usage/sessions.json",
          "eventsPath": "/home/mathis/.config/afp-usage/skills.jsonl"
        }
      }
    }
  }
}
~~~

Schema: object, additionalProperties false, required allowlistPath/eventsPath; both strings starting '/', length 2–4096. Runtime also rejects controls, same-file paths, repository paths, unsafe permissions/ownership, symlinks, and hardlinks. Use this source directory via a **linked** local installation so its repository exclusion boundary remains correct. Copying/moving this plugin changes the inferred repository boundary and needs review.

Supported setup commands from the repository root, **documentation only, not executed**:

~~~sh
openclaw plugins install --link ./usage-dashboard/plugin --force
openclaw plugins enable afp-skill-observer
openclaw plugins inspect afp-skill-observer --runtime --json
~~~

Alternative: merge the absolute plugin directory into plugins.load.paths. Respect existing plugins.allow/plugins.deny restrictions. No conversation-access or prompt-injection grant is needed for this observing tool hook; do not grant one. Installed docs describe default hybrid config reload; no Gateway restart is requested here. Later code edits use the documented plugins reload command only when authorized.

## Observation and privacy

Registers api.on('after_tool_call', handler, { matcher: ['skills_read', 'read'] }).

- skills_read: params.name must be a valid bounded name and match successful result.details.name; details.content must exist. Code Mode skills.read invokes this real tool; the outer JavaScript is never parsed.
- read: successful text/truncated result for a bounded path/locator whose basename is exactly SKILL.md, including relative, absolute, ~/ and host-owned virtual paths (for example workspace-skill://). Extract the **actual document's** top-level frontmatter name, not the directory name. Only simple unquoted/single-quoted/double-quoted scalar names are accepted, within an 8 KiB frontmatter bound. Unsupported YAML, missing headers, noninitial continuation chunks, and other files are skipped conservatively. The initial position is offset omitted/1 and cursor omitted/0; an explicit zero cursor is not a continuation. This proves a skill document was read, not that it was registered/installed. A truncated result with a complete header is a partial instruction load, not proof the whole instructions were loaded.
- Valid names: [a-z0-9][a-z0-9._-]*, maximum 128 characters. Valid session keys begin agent:<agent>:<remainder>, no whitespace/control characters, maximum 500 characters.
- Missing session context is rejected. Fresh private allowlist is read for each eligible queued event; absent/malformed/unreadable allowlist fails closed. Authorization is checked immediately before append, not cached globally. A concurrent revocation can race an already-authorized append; serialize revocation with collection if this matters.
- Handler returns immediately, retains only a DTO in a bounded serial asynchronous queue, and never changes tool behavior. Logs contain fixed reason codes only, once per code per plugin instance; never exception text, paths, prompts, commands, arbitrary params, auth, or results.

Each JSONL line contains **only**:

~~~json
{ "eventId": "opaque-hash-or-uuid", "sessionKey": "agent:main:dashboard:project-example", "skill": "research", "at": "2026-10-12T11:00:00.000Z" }
~~~

- eventId: SHA-256 of sessionKey/runId/toolCallId when bounded IDs exist; otherwise random UUID. Raw IDs are not persisted. Collector should deduplicate eventId across plugin reloads/processes.
- sessionKey: exact host hook context identity, verified against collector allowlist.
- skill: exact successful installed skill name or actual read document frontmatter name.
- at: observer wall-clock UTC ISO timestamp at hook reception (not historical task/run start).

Limits: 64 KiB/1000-session allowlist, 128 pending DTOs, 4096 remembered event IDs, 32 MiB event file. New events are dropped best-effort on limits/errors; collector owns retention/rotation. Dedup cache is bounded and process-local. Separate real calls count separately, including rereads. With no call ID duplicate callbacks cannot be recognized. Pending events can be lost on shutdown/reload; there is no durability guarantee or global “all skills” coverage. A stuck local filesystem operation can stall this bounded queue but cannot block agent tools. Use one writer instance/file to avoid file-size-check races.

## Installed evidence and uncertainty

Reviewed installed OpenClaw **2026.10.2** under /home/mathis/.npm-global/lib/node_modules/openclaw (documentation/source only, no session transcript reads):

- docs/plugins/hooks.md:14–27, 142–154: typed api.on and optional ctx.sessionKey; api.pluginConfig is the supported config source.
- docs/plugins/hooks/reference.md:35–39,149: canonical matcher options and after_tool_call observing hook.
- docs/plugins/hooks.md:40–86: local package/manifest and install --link/enable commands. docs/plugins/manifest.md:21: manifest required. docs/plugins/architecture-internals/packaging.md:75–97: package.json openclaw.extensions.
- dist/channel-core-lfZRnmWl.d.ts:11112–11171: context and after-tool event fields.
- dist/module-export-BbYMQUy2.mjs:12–29: plain exported definition with register(api) supported; no SDK dependency required. dist/package-entrypoints-DCjwjOnD.mjs:3–8: .mjs supported.
- dist/openclaw-tools-Dxfbrtff.mjs:6567–6578,6611–6633: installed name lookup, instruction read, successful details {name,content}.
- dist/agent-tools.read-BolPX2yB.mjs:372–423: real read details text/truncated/not_found shapes.
- dist/code-mode-source-f8CZaGjY.mjs:381–384 maps skills.read to skillsRead; dist/code-mode-state-DRpUwJVv.mjs:642–662 maps skillsRead to skills_read via runtime.callExactId with {name}.
- dist/tool-search-DXY2nmzm.mjs:1006–1013,1037–1099 routes callExactId through executeTool; embedded adapter dist/builtin-openclaw-DkEpBBN1.mjs:20223–20225 forwards to the subscribed catalog executor.
- Same embedded source :12748–12778 wraps nested tools in subscription.runToolLifecycle; :12131–12156 calls finishToolLifecycle → handleToolExecutionEnd; :3342–3361 dispatches after_tool_call with sessionKey/toolCallId. Therefore the installed **embedded Code Mode path does emit nested tool observations**, not just the outer exec.

This is static source evidence, **not an enabled-plugin end-to-end verification**. Other harnesses, worker deployments, future releases, result sanitization/middleware, or missing context may omit/change observations; plugin fails closed. Main must verify one successful skills.read and one actual SKILL.md read in an allowlisted controlled session after authorized enablement, confirm a rejected session produces no event, then compare expected names/counts. Do not fabricate backfill or claim historical named attribution.

## Installation-wide aggregate opt-in (implemented, not activated)

The default above remains exact-session scoped. Installation aggregation is a **different explicit authorization**, not a wildcard session allowlist. The owner authorized prospective aggregate instruction-read telemetry; do not migrate existing scoped events or fabricate a historical start.

After independent review, an operator must inspect/merge the existing collector and plugin configuration (preserving unrelated settings):

- Collector: retain scopeMode: installation; add skillObservationScope: installation. Set allowlistPath to a **new dedicated installation policy** and skillEventsPath to a **new dedicated installation ledger JSON path**. Do not reuse the old scoped files.
- Plugin entry afp-skill-observer: add observationScope: installation; map those same allowlistPath and eventsPath. The manifest supports this optional exact enum. Its supported registerService lifecycle runs a 15-second private health receipt; the observing hook still matches only skills_read/read.
- Create the dedicated owner-private policy outside the repository, in a canonical local 0700 directory, with 0600 files. Its exact schema is { "schemaVersion": 1, "scope": "installation", "skills": ["research", "ponytail"] }. The example list is NOT the approved complete list: generate the selected names from reviewed data/public-metadata.json keys and review them. No session keys, task identifiers or content are needed. Policy validation is fresh per queued event and per sample; malformed/absent policy fails closed. The installation collector does not replace this policy with a scoped allowlist.
- Reuse the existing linked installation. Read-only help confirmed openclaw plugins reload [options] <ids...>; after inspecting/merging settings, use openclaw plugins reload afp-skill-observer --json only **after authorization**, then require its receipt to confirm an applied runtime generation without restartRequired; do not restart the Gateway or reinstall an already linked plugin. Restart only the web service when deployment is separately authorized. No activation/deployment was performed here.

Installation observations use an in-memory DTO containing scope, eventId, skill, at and observedSince. Persistence is now a **version-3 compact JSON ledger**, not an append-only JSONL installation log: schemaVersion, scope, observedSince, revision, previousHash, seenIds and daily. Daily records contain only reviewed name/date/count/lastUsedAt; seenIds bind each opaque SHA-256 identity to its reviewed skill and first event timestamp; a conflicting reviewed-skill receipt replaces that binding with a permanent null tombstone and removes the original count/last-used attribution. Conflicts add the public invalid_events gap, survive reloads, and are still excluded at capacity. Receipt-time changes for the same identity/skill are ordinary replay, not a new read. No raw session/run/call identifier is retained. No sessionKey, instruction text, path or task is persisted. Both the private observer and HTTP boundary independently enforce committed reviewed names, even when a policy admits an unknown name. Missing real hook session context is skipped. Observation start is generated by explicit authorized one-time bootstrap and preserved durably across reloads; existing scoped files are never converted/backfilled. Choose a new .json installation ledger path and do not pre-create or manually truncate it.

### Explicit bootstrap and reload procedure (not performed)

1. Obtain activation authorization; create/review the dedicated policy (0700 parent, 0600 policy). Choose genuinely new dedicated paths; do not pre-create the ledger. With the existing plugin still in scoped mode, run once from usage-dashboard:

~~~sh
node scripts/bootstrap-installation-skills.mjs --authorize-new-observation /absolute/private/installation-policy.json /absolute/private/installation-ledger.json
~~~

The flag is an explicit operator action, not proof of authorization by itself. The command validates private policy/path safety and exclusively creates eventsPath + '.initialized', then atomically writes the empty ledger and checkpoint. The permanent 0600 initialization receipt is never removed. Any existing ledger, health or initialization receipt refuses bootstrap; an interrupted bootstrap also fails closed and needs reviewed recovery. Ordinary startup/heartbeat/restart **never initializes**, even when both ledger and health are missing. No config, reload or deployment is performed by the command; the prospective observation window starts at bootstrap and all normal best-effort gaps still apply.

2. Inspect/merge both explicit scope settings above and matching dedicated paths, preserving unrelated settings. Ledger, status, initialization receipt and lock paths must be distinct from collector snapshot/config/policy/auth paths.
3. Use the supported authorized reload: openclaw plugins reload afp-skill-observer --json. The registered old service stop rejects new events, drains accepted queued events, then releases its lock; start awaits its initial health attempt. Require an applied runtime-generation receipt without restartRequired **and** a current successful health/checkpoint; a reload receipt alone cannot prove writer admission. Verify genuine tool counters before claiming activation; do not restart the Gateway.
4. Later reloads reuse the exact ledger and receipt; **never rerun bootstrap**. A lifetime 0600 eventsPath + '.lock' is acquired atomically with O_EXCL and records only private OS PID/random ownership token. Competing writers refuse without changing data/health; the admitted writer serializes operations and checks the durable generation before mutation. Stop/close checks inode and token before removing its own lock. Reader processes do not acquire writer locks.

Crash locks are deliberately **not auto-stolen** (PID existence alone is not safe ownership evidence). If lock contention survives a reload, stop and inspect; an authorized operator must establish that the owning generation/process is gone and no observer writer is active before removing **only the orphan lock**. Never remove initialization receipts or truncate/reset ledger/health to clear contention. Recovery needs genuine retained state; capacity/history loss remains explicit. No crash-lock removal was performed here.

The atomically published version-2 sidecar eventsPath + '.status.json' contains schemaVersion, scope, observedSince, heartbeatAt, gaps, state and checkpoint. Checkpoint contains byte length, SHA-256, monotonic revision and format; none of these private integrity fields reach the public API. The single observing service coordinates both writes, fsyncs files and their parent directory, and checks the durable checkpoint on reload/heartbeat. Missing, truncated, replaced, rewound or uncheckpointed state is **history_lost**, never fresh zero. A crash after exactly one ledger commit but before its health receipt is recoverable through the prior-hash/next-revision link; more distant or inconsistent generations fail closed. Lost-state receipts are sticky and require reviewed operator recovery from genuine retained state, never resetting counts. Public readers retain a previous valid aggregate and original receipts with observer_history_lost; without a previous valid aggregate they return unavailable. The reader also checks that a ledger file actually exists before publishing idle counts. Missing service activation means no installation observations.

The installation path accepts successful skills_read (including nested Code Mode skills.read) and complete text SKILL.md reads with actual frontmatter name. Noninitial offset/cursor reads are rejected **even when an EOF suffix is returned as kind: text and contains frontmatter**; only omitted offset or offset: 1 with omitted cursor or cursor: 0 is an initial document read. Truncated direct reads, searches, outer JavaScript/shell strings, failed/missing/pending calls and unreviewed names are not counted. Scoped mode retains its existing initial partial-read semantics, but also rejects suffix chunks and persists only reviewed names. The legacy checkpointed event parser resolves conflicting identities before review/policy filtering, so a reviewed/unreviewed conflict excludes both receipts.

Public optional installationDetails.skills:

- status: partial (always a known lower bound), reason: prospective_best_effort / observer_stale / observer_read_failed / observer_history_lost / observer_capacity_exhausted; source: after_tool_call.skill_instruction_reads; metric: successful_instruction_reads; sampledAt.
- rows: name/count/lastUsedAt; daily: name/date/count, grouped by **event-time Europe/Zurich day** in the requested range. Only committed reviewed skill names pass the independent HTTP allowlist. Different real reads count separately; event identities deduplicate retained events across reloads; conflicting identities are excluded. Public output has no event/epoch/private identifiers.
- coverage: observationStartedAt (durable initialization start), lastHeartbeatAt, lowerBound: true, historyComplete: false, freshness: fresh/stale, fixed-code gaps. Heartbeat older than 45 seconds is stale, not idle. Best-effort hooks, absent historical backfill and possible reload gaps are always explicit; queue/I/O limits and malformed/unknown events add gaps.
- No opt-in or no usable activation evidence: unavailable with rows: [] / daily: null, NOT zero historical use. Fresh initialized idle observation may return empty observed rows, but never an all-time zero-use claim.

Reads share the existing demand-driven five-second sampling and four-second deadline, coalesce visitors, create no new CLI processes and never write the backup snapshot. Skill-source failures preserve prior valid counts and original receipts with independent 10/20/40/60-second backoff; a stuck read retains the existing physical gate until settlement. The collector remains the sole backup writer.

The ledger preserves exact dedup identities and daily counts through atomic checkpointing; it does **not** silently stop at the old 1-MiB JSONL bound. It retains 366 Zurich calendar days of daily counts, compacting older count days during successful writes without evicting their dedup identities. Bounds are **8 MiB**, **50,000 durable identities**, **10,000 daily rows**, 128 queued DTOs; the 4096-entry fast cache is scoped-only and cannot mask installation identity conflicts. Reads parse a ledger only once; ledger validation reuses one timezone formatter and public date bounds are calculated once per sample. At any durable bound, new events are rejected and health immediately reports **capacity_exhausted** with a gap; known counts remain stale lower bounds, never fresh/complete counts. Identities are never silently evicted or manually cleared: exact lifetime anti-replay with bounded storage necessarily has a finite admission capacity. Monitor the private status and require reviewed capacity/recovery work before that limit. Isolated test fixtures exercise 18,000 admitted identities and continued exact counting beyond the former 1-MiB limit, plus the real 50,000-identity exhaustion boundary. This is bounded sustained operation, not infinite history or a production high-volume load/memory guarantee. There is no new config/scheduler/service edit for rotation, and manual truncation/reset is unsupported.

### Read-only activation evidence — 2026-10-13

openclaw plugins inspect afp-skill-observer --runtime --json reported the existing linked .mjs/plain-definition plugin **enabled/activated/loaded**, sourced from this repository, with an after_tool_call observing hook. This is installed-plugin inspection, not proof the running Gateway has loaded these new installation settings. The current private collector configuration is installation mode but has **no skillObservationScope opt-in**. The current observer policy is an empty scoped session array; no installation status sidecar exists. The private event source contains five older scoped observations with reviewed names browser-automation, impeccable, ponytail and responsive-design. They are real existing metadata, **not installation-wide observations and not backfill candidates**. No synthetic production events or raw transcripts/database/credentials were read.

Current installed-source evidence was rechecked: openclaw-tools-Dxfbrtff.mjs:6567–6578 and 6611–6633 deliver complete named successful details; code-mode-state-DRpUwJVv.mjs:642–662 invokes skills_read through the nested real tool lifecycle; builtin-openclaw-DkEpBBN1.mjs:3342–3361 emits after_tool_call with sanitized result and session/call context. agent-tools.read-BolPX2yB.mjs:372–423 supplies text/truncated/not_found envelopes; channel-core-lfZRnmWl.d.ts:19235–19243 and 21378–21382 support service start/stop registration. Search tools never enter the matcher.

**Activation blocker:** dedicated policy/files, both explicit scope settings and authorized plugin reload/web deployment are still required. After authorized activation, verify one genuine nested skills.read, one direct skills_read (if exposed), and one complete actual SKILL.md read; verify a search, failed read and unreviewed name add no count. Compare genuine private ledger identity/count changes against anonymous public name/count/date aggregates, wait five seconds after responses, confirm actual counter changes (not health receipts), then verify idle/stale behavior. These Gateway end-to-end checks remain unperformed; unit fixtures are confined to tests/private temporary directories.

## December 6 read-path audit and verified activation

A read-only isolated invocation of the installed runtime's actual read tool reproduced two omissions: a complete relative SKILL.md read and a complete absolute read with explicit cursor: 0 both returned kind: text and the genuine instruction body, but the prior extractor returned null. Its absolute/default-cursor control returned the skill name. The runtime read schema explicitly permits relative paths and defines cursor as a zero-based character position. The source repair accepts those initial reads and virtual locators without resolving or persisting their paths; the actual returned frontmatter still supplies the name. Virtual-path coverage is a hook-envelope regression, not proof of live virtual-host emission.

Regression coverage exercises extraction plus the actual observer, checkpointed v4 ledger and public read projection: distinct reads count separately, duplicate callbacks and replays after observer restart count once, and an outer exec does not add another read. Public reviewed-name/policy filtering, durable identities, DTO privacy and finite queue/storage limits are unchanged. The source patch alone performed no state/configuration change, backfill, plugin reload or service restart. The subsequent authorized activation applied generation 4, preserving all existing history. Two genuine controlled loads each produced one durable admission and their anonymous name/date/main-agent attribution; retained reads increased from 39 to 41. Public metadata and the private policy were merged to admit one individually reviewed descriptor, preserving prior entries and private permissions. The collector refresh and usage-only web restart followed; Gateway process, units, resource settings and schedule were unchanged. See ../evidence/2026-12-06-skill-count-repair.json for dated proofs and limits.

This does **not** establish all-method coverage. Shell cat/Python/exec, other native/external tool reads and automatically injected instructions have no trustworthy file-read receipt in this observer's two matched tool events. A successful command containing a SKILL.md string is not sufficient evidence that it returned that document; this observer never parses commands or outer Code Mode source. Installation mode still deliberately excludes truncated/partial reads and noninitial chunks, even if a full document is eventually assembled across calls. Counting those requires an explicit metric/policy decision and trustworthy read provenance, not name guesses from directory paths or reconstructed history. The complete-read lower bound must remain visible.

## Checks

~~~sh
node --test usage-dashboard/test/skill-observer.test.mjs usage-dashboard/test/installation-skills.test.mjs
node --check usage-dashboard/plugin/index.mjs
node --check usage-dashboard/plugin/observer.mjs
node --check usage-dashboard/plugin/installation-ledger.mjs
~~~

Tests use injected I/O and disposable private temporary files; they never read transcripts, modify real config/state or install/reload the plugin. Tests now cover real permissions/symlink/hardlink bounds and atomic status writes. Actual enabled Gateway installation-mode emission for the two repaired routes was separately verified on December 6; fixtures do not establish every runtime or virtual-host route.

Lifecycle regression diagnosis (2026-11-05): the registered-service test mixed real observer wall time with a snapshot fixed to 2026-10-13. The durable ledger correctly retained all three writes, but the reader correctly excluded their out-of-range day, leaving no public row. The test now selects the actual Zurich observation window (including midnight crossings), retains exact count assertions at both reader/public boundaries, and independently verifies every stopped generation’s durable revision, identities, count, initialization start and lock release. A second deterministic test blocks a real filesystem ledger commit, requests stop with another event queued, verifies writer exclusion while draining, then checks restart/replay preserves exact counts. No runtime observer/ledger change was warranted by this failure; neither date filtering nor fail-closed ownership was relaxed.

## December 2026 v4 implementation and activation procedure

Successful installation reads now retain only one additional attribution fact: the exact host-provided agent ID when present in reviewed public metadata, otherwise null. No agent name is parsed from authored tool parameters or content; session/run/call context is used only for the existing opaque event identity and is not persisted. Scoped JSONL behavior remains unchanged.

Version 4 retains the v3 fields and adds activatedAt and legacyIdentityCount. Each seenIds binding becomes [opaqueHash, reviewedSkillOrNull, firstTimestampOrNull, approvedAgentOrNull]. Existing tombstones acquire only a null fourth field. Migration is one ordinary previousHash-linked commit (revision +1), followed by a matching health checkpoint. The permanent .initialized receipt is untouched. New revision validation includes exactly one migration commit plus identity admissions and conflict tombstones. Legacy identities cannot gain retrospective agents on replay; new same-skill identities with contradictory agent receipts are permanently tombstoned, not merged or counted twice. Missing/unsupported agent IDs remain null and never become public private IDs.

At implementation time the existing installation directory had the October 13 initialization receipt, a revision-zero v3 ledger, no advancing heartbeat and no writer lock. The current activation verification above supersedes that old state. **Do not bootstrap again.** The following is the reviewed procedure for that transition, not an instruction to repeat it on an already active installation:

1. Inspect current collector and plugin settings, preserve unrelated keys and take owner-private backups. Review the dedicated policy against current data/public-metadata.json (including the eight newly reviewed descriptors); merge its approved skills list without resetting any ledger/health/receipt. Keep canonical owner-private 0700/0600 paths. Installation observer paths must remain the dedicated existing ones, not old scoped JSONL/session files.
2. Merge collector skillObservationScope: installation and plugin observationScope: installation, retaining collector scopeMode: installation and matching dedicated policy/events paths. This documentation is not an executed config patch.
3. Use the supported authorized command: openclaw plugins reload afp-skill-observer --json. Require an applied generation without restartRequired, a registered health service, a valid v4 checkpoint with first real activatedAt, and advancing heartbeat. The first installation writer start performs the migration; there is no migration/reset/bootstrap shell command to run. A supported reload can still refuse retained-work drain; a new schema inspection is not proof of successful reload.
4. Verify genuine nested skills.read and a complete initial actual SKILL.md read from approved agents. Compare actual private and anonymous count/agent/date increments after tool completion. Search/list, failed/missing reads, truncated reads, noninitial offset/cursor chunks and outer exec strings must add no reads. Verify replay/conflict behavior in tests, not synthetic production injection. Record the actual activation/attribution start and the incomplete interval after October initialization.
5. After separate deployment authorization, run the existing collector service and refresh only the usage web service/assets. Verify anonymous catalog/agent/count projections and the Skills page. No Gateway restart, credentials, grant expansion, infrastructure or new scheduler is required.

Recovery: stop on writer lock contention, history_lost, missing receipts or inconsistent checkpoints. One migration/write ahead of its old checkpoint is recoverable through the existing previousHash/revision link. A second uncheckpointed generation is not. Do not remove .initialized, truncate a ledger, reconstruct agent history, rerun bootstrap or overwrite newer state with a pre-migration backup. Older v3-only observer code must not be reactivated against a v4 ledger. Use reviewed forward recovery from genuine retained state. Orphan-lock removal still requires the operator to establish no owning generation/process is active; no automatic unlock/recovery command is provided.
