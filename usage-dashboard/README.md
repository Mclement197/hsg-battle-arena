# AFP Usage

A public, read-only, responsive AI usage dashboard at **https://afp.mclement.ch/usage**. This is a separate utility, not the HSG battle game.

## Current release — 2026-12-06

The confirmed undercounting repair is active: complete initial file reads now accept relative/virtual skill locators and explicit `cursor: 0`. The newly reviewed `chromium-temp-path-recovery` descriptor is also admitted by the public metadata and private policy. The Skills page permanently distinguishes observer health from read coverage.

- **Real before/after proof:** a genuine relative-path read with `cursor: 0` previously added zero; after the authorized observer hot reload it added **exactly one**. A genuine canonical read of the newly reviewed skill also added **exactly one**. The ledger increased from 39 to 41 retained reads with every earlier receipt and the original activation/initialization timestamps preserved. These two deliberate verification reads are included in the totals. Virtual-host emission is fixture-tested, not live-verified.
- The supported plugin reload applied generation 4 without a Gateway restart. The existing collector was refreshed and only `afp-usage.service` restarted at **15:54 CET**; units, resource settings and the collector schedule were unchanged. A first collector refresh failed and retained its prior snapshot; the bounded retry succeeded before deployment.
- **287/287 automated tests passed.** Anonymous release checks verify fresh observer health, dated main-agent attribution, 41 observed reads, 147 distinct published skills / 1,275 per-agent catalog rows, and exact served-asset parity. Counts are dated observations, not permanent expected values. **32/32 real public browser checks** also passed across five viewport sizes, plus fresh desktop/mobile checks of the visible disclosure, newly reviewed skill search and no-match recovery; no console or asset errors were observed. These are browser-emulated viewports, not physical-device testing.
- **Not all skill-loading methods are covered.** Genuine shell reads were reproduced as uncounted. Other native/external tools, automatically injected instructions, partial/chunked reads and unreviewed skills remain excluded. Supported OpenClaw `skills_read` / Code Mode `skills.read` are counted. No historical reconstruction, command-string counting or synthetic production events were added.

Prefer the canonical complete skill-read tool when available; allowed fallback routes may remain uncounted. Fresh health means the observer is running, not that every skill load is observable. Reload already-open tabs for the explicit coverage disclosure. See [dated verification evidence](evidence/2026-12-06-skill-count-repair.json).

## Previous release — 2026-12-04

The Skills repair is deployed and [source commit d8711b0](https://github.com/Mclement197/hsg-battle-arena/commit/d8711b0b3a506013212d3a3bd6d52c746b326759) is on GitHub main. The collector and observer had already advanced, but the web service was still serving older preloaded code/assets. The release also fixes optional inventory validation rejecting valid totals and the old eight-agent attribution limit.

- Anonymous public verification: **146 distinct skills**, **1,274 per-agent catalog rows** across **all nine reviewed configured agents**, genuine instruction-read counts and dated agent attribution. One unreviewed descriptor remains intentionally omitted.
- **284/284 automated tests**, repeated in a clean main-based checkout; **32/32 real public browser checks**, no asset/console errors. Fresh desktop/mobile Skills searches and empty-result recovery passed. Six concurrent anonymous requests all returned 200. The separate **39/39 local browser checks used a synthetic readability fixture**, not production observations.
- Restarted only the usage web service at **11:57 CET** after refreshing the existing collector. Its merged resource override uses the reviewed **512-MiB cgroup / no swap / 128-MiB parent heap** combination, preserving the original unit and PATH drop-in. No Gateway/plugin restart, ledger reset, observation-scope or infrastructure change. Bounded post-release memory events remained zero and no automatic service restart occurred.
- Existing installation observation was already active from **2026-12-03T17:52:42.704Z**. Counts remain incomplete, prospective successful instruction reads—not lifetime use or completed workflows.

The friends’ original intermittent full-page failure was not reproduced; current bounded anonymous access checks passed. Reload already-open tabs to load the new frontend. Installation skill/agent attribution is displayed inline; scoped-only detail panels are not an installation route contract. Older dated activation and deployment sections below are historical, not the current state.

See [sanitized release evidence](evidence/2026-12-04-skills-release.json) and the [repeatable release checklist](RELEASING.md).

## Time ranges

The time selector supports **Today, 7 days, 30 days and 90 days**, using inclusive Europe/Zurich calendar dates. The live installation is configured with `lookbackDays: 90`, so the longer view includes real retained history, not just an expanded filter over a 30-day snapshot. The default selected view remains 7 days; `?period=90` is shareable and survives refresh and browser Back/Forward.

Other installations keep their existing configured lookback (the setup default remains 30 days). Set `lookbackDays` to at least 90 in the existing private dashboard configuration, preserving its other settings, to supply the full selector range. Both the live reader and scheduled collector use that value. Missing/deleted history and pre-observation skill usage cannot be reconstructed; existing partial-coverage and cost labels remain in effect.

## Cost estimates

Cost is a usage estimate from the supported OpenClaw aggregate reports, **not an invoice or subscription charge**. A few incomplete records must not erase the known subtotal for a whole day, model, or agent.

- Strict `costUsd` stays `null` whenever the source declares incomplete costs. Additive `knownCostUsd` preserves the exact source subtotal, and `missingCostEntries` preserves its gap count where supplied. Neither field imputes missing prices or token usage.
- The UI displays a positive known subtotal with **+** and an explicit **partial estimate** note. A zero subtotal with gaps remains unavailable, not a free total. A complete recorded zero remains $0.00. Legacy snapshots without the new fields remain readable, without invented subtotals or gap counts.
- Today / 7-day / 30-day / 90-day selection sums the corresponding installation daily subtotals. Model filtering does not change the installation-wide headline. Model and agent attribution remain separate; agent costs cover the labelled full snapshot range.
- Model daily reports supply known amounts but no daily incomplete-record count. Their costs stay conservatively partial when the model's snapshot-range report is incomplete; no per-day gap allocation is invented.
- Incomplete records can reflect missing terminal usage as well as missing prices. Repricing known token totals cannot reconstruct unreported usage. The repair does not change model pricing, billing, observation scope, credentials, or retained history.

## What it shows

- Authoritative installation-wide daily tokens and known estimated cost from `usage.cost`, updated after completed responses (not a streamed token counter).
- When supported retained `sessions.usage` aggregates are available: per-model daily tokens/cost and recorded usage-record counts, plus approved per-agent totals for the full snapshot range. These detail totals may be partial or ahead of the separate authoritative totals and are never scaled to match.
- The separate live active-agent observation shows who is running now; it does not attribute installation tokens.
- Prospective, best-effort installation-wide named skill instruction reads appear only when the observer publishes verified evidence. Individual tasks/runs and provider HTTP request counts are not supported. Richer scoped snapshots may expose separately observed skill and activity detail.
- Today / 7-day / 30-day / 90-day filters, model filtering, activity search, accessible chart tables, and mobile navigation.

The dashboard opens without a password. Anyone with the URL can read the sanitized usage snapshot. OpenClaw and Cloudflare credentials, raw prompts, transcripts and private session identifiers are never published.

## Pages and drill-downs

- **Overview:** a concise entry point to the deeper views.
- **Models:** authoritative installation daily totals alongside independently attributed per-model daily records, with explicit reconciliation and per-model drill-down when available.
- **Agents:** sorted horizontal bars show exact attributed token totals and known estimated cost per approved agent for the explicitly labelled full snapshot range, with links to agent details. The bars are not affected by date filters; no agent daily breakdown or inference about currently running agents is available.
- **Skills:** when the installation observer supplies reviewed evidence, a named successful instruction-read chart (top eight) and all-skills table use Zurich-dated observations and Today / 7-day / 30-day / 90-day filters. Each count is a best-effort lower bound since the labelled observation start, not a completed workflow or reconstructed history. Observer heartbeat health is separate from the last successful read; stale/read-failed health retains known counts. The installed per-agent inventory remains independently visible when observation is unavailable; only its usage-count dimension is marked unavailable. Richer scoped snapshots retain their existing observed-read view.
- **Activity:** daily recorded usage-record counts from retained aggregates, not individual requests, tasks or runs (richer scoped snapshots can have metadata-inferred workstreams).

The page routes are /usage, /usage/models, /usage/agents, /usage/skills and /usage/activity. Selections and filters use query parameters so links can be shared and browser Back/Forward remains useful. Configuration does not establish that an agent is running or that a skill is executable in every context.

See [the interface brief](DESIGN.md) and [the baseline review](REVIEW.md) for scope and acceptance criteria.

## Architecture

Node.js 24, standard library only. No production npm dependencies, remote fonts, analytics or CDN assets.

- `src/server.mjs` binds only `127.0.0.1:18891`.
- `src/handler.mjs` serves exactly `/usage` and `/usage/*` with an allowlisted public-data projection.
- `src/collect.mjs` uses supported read-only OpenClaw reporting APIs, never raw session transcript files.
- `src/live-usage.mjs` shares installation aggregate reads between visitors, serializes CLI readers and recovers from a bounded private backup.
- `src/process-reader.mjs` owns canceled/timed-out CLI children until physical close, with SIGTERM followed by SIGKILL after 500 ms.
- `src/telemetry.mjs` validates scope and constructs a sanitized snapshot.
- `plugin/` observes successful named skill instruction reads; see its README for evidence and limits.
- `deploy/` contains user-systemd services and a five-minute collector timer.

The AFP hub owns public DNS/TLS/tunnel routing. Forward `/usage` and `/usage/*` to port 18891 **without stripping the prefix**. Other AFP routes belong to the hub. The laptop must be online for the local service and collection to work.

## Local setup

Prerequisites: Node.js 24, a working local OpenClaw CLI/Gateway, and this checkout at `~/hsg-battle-arena` (adjust unit paths if moved).

~~~sh
cd ~/hsg-battle-arena/usage-dashboard
npm test
npm run setup -- '<verified-root-session-key>'
npm run collect
npm start
~~~

Setup creates owner-private files in `~/.config/afp-usage/` (directory 0700, files 0600):

- `config.json`: explicit session scope and local paths.
- `sessions.json`: verified observer allowlist, maintained by the collector.
- `snapshot.json`: latest successful sanitized collection.
- `skills.jsonl`: prospective observations, once the observer is enabled.

Existing configuration is preserved. Legacy `auth.json` / `sign-in.txt` files may remain private on disk but are no longer read or used; new setup does not create them. `AFP_USAGE_CONFIG` selects another private config; `AFP_USAGE_STATE_DIR` changes the initial setup directory. Never put state or credentials inside the repository.

### Persistent operation

Inspect existing unit files before copying these examples. Merge changes rather than replacing unrelated settings.

~~~sh
mkdir -p ~/.config/systemd/user
cp deploy/afp-usage.service deploy/afp-usage-collect.service deploy/afp-usage-collect.timer ~/.config/systemd/user/
systemctl --user daemon-reload
systemctl --user enable --now afp-usage.service afp-usage-collect.timer
systemctl --user start afp-usage-collect.service
~~~

For manual refreshes, start the collector **service** instead of concurrent collector processes. Restart only `afp-usage.service` after source changes; static assets are preloaded. No Gateway restart is required for this web service.

~~~sh
systemctl --user status afp-usage.service afp-usage-collect.timer
journalctl --user -u afp-usage-collect.service -n 20 --no-pager
~~~

Diagnostics omit credentials and prompt text. While visible, the browser requests /usage/api/usage **5 seconds after the previous response finishes**, rather than on a fixed timer, and immediately after a hidden tab becomes visible. Running-agent status checks every **5 seconds** while visible and on resume. Each endpoint's client requests coalesce while one is pending; hidden tabs stop usage checks. Failed HTTP requests retain the previous snapshot, mark it stale, and retry after five seconds. A valid response with live.status of degraded or loading retains reported totals but labels the source unavailable or sampling pending. A stable accounting revision (and receipt-only changes) does not repaint charts or reset filters. Refresh triggers a read of the public usage endpoint; it does not make a model call.

The installation source performs an on-demand, process-wide, shared read of the supported aggregate reporting API; its 5-second normal retry bound starts after the read finishes. The frontend shows the last successful sample time separately from the latest rollup refresh, if supplied. source.refreshedAt is the latest rollup refresh across agents, **not** a completeness watermark for every agent or every recent response. Neither 5-second polling nor source receipts make this a live token stream: usage may only be recorded after the provider response completes, and upstream rollups can lag. Backend failures preserve the last successfully sampled totals with degraded status and 10/20/40/60-second bounded retry backoff. During degraded or missing-data operation, a shared backup read is allowed at most once per minute; a newer validated installation snapshot is adopted with its actual original sampling/source timestamps, never replacing newer in-memory data. Missing startup backups can recover without restarting. Backup files are bounded to 8 MiB, must be regular files, and cannot be symlinks. The five-minute collector remains the sole persistent snapshot writer; live reads never write that file.

The installed Gateway caches complete aggregate responses for up to **30 seconds**, invalidating that cache when usage rollups publish updates. Aggregate reads request supported background refresh when needed; there is no supported force-refresh flag. Even successful five-second sampling can return an older upstream report. Source reportUpdatedAt is aggregate assembly time; refreshedAt/sourceUpdatedAt is the latest merged rollup refresh, not proof that all responses or agents are current. A quiet installation can have a fresh report with an older rollup timestamp: detail expiry uses report freshness, not the last underlying data change. Original rollup timestamps remain visible; future timestamps, stale report receipts and invalid accounting are still rejected. Response completion, rollup work, Gateway cache reuse, polling cadence and outages determine real latency; no sub-second or token-stream guarantee is made.

One active-agent or usage CLI child may run at a time, with at most one queued read. Active-agent timeouts also cancel queued work before child admission. Cancellation/timeout sends SIGTERM and escalates to SIGKILL after **500 ms**; the slot remains held until child close, even if the HTTP sample timeout has already returned old data. The HTTP adapter admits at most **32 retained handlers** and **128 sockets**; excess handlers receive 503 with Retry-After: 5. Disconnects do not prematurely release an unfinished handler's admission. Normal source demand is capped to one aggregate read per five seconds after completion, regardless of visitor count; absent visitors cause no live polling. The existing five-minute backup timer remains unchanged. Read-only measurements found roughly 0.75–0.87 seconds wall time and 184 MiB peak RSS per CLI startup; serializing children avoids doubling that memory within the existing service limit, but frequent polling still has CPU cost.

After changing the frontend source, restart only `afp-usage.service` and reload already-open browser tabs to obtain the new polling code; the server preloads static assets. Verify the served `/usage/app.js`, anonymous `/usage/api/usage` (`Cache-Control: no-store`), and automatic requests before claiming the fix is deployed. Do not restart the Gateway.

### Named skills

The linked observer is active in the explicitly authorized installation scope; the December 6 read-path repair and live increments are documented above. Read-only verification on **2026-12-04** found a valid version-4 ledger, advancing healthy heartbeat, actual activation/attribution start **2026-12-03T17:52:42.704Z**, and genuine named reads attributed to reviewed agents. The October initialization receipt is not evidence of earlier monitoring. Historical October activation failures below remain dated evidence, not current status.

Named instruction reads are a separate **prospective opt-in**, not data supplied by usage.cost/sessions.usage. The version-4 ledger binds exact identities to reviewed skill and agent attribution, permanently excludes conflicts, uses exclusive writer ownership and retains 366 Zurich days of daily counts. Missing/truncated/rewound state remains unavailable or stale with known prior counts, never fresh zero. Do not bootstrap again, truncate/reset the ledger or infer historical reads. See [plugin/README.md](plugin/README.md) for integrity and privacy rules; no new observation scope, grants or Gateway reload is needed to deploy the web repair.

## Skills inventory and agent attribution repair — December 2026

The installation Skills page now separates **installed availability** from **observed successful instruction reads**. The implementation and deployment are separate: use the current release verification and [release checklist](RELEASING.md), not old source-only notes, to establish what is served. Historical deployment notes below describe their original dates.

- The five-minute collector calls supported read-only agents.list, then skills.status with an explicit agentId for each configured, reviewed agent. No session discovery, transcript access, refresh flag, or instruction-body API is used. CLI metadata reads have a four-second per-call deadline. Catalog rows publish only reviewed skill names, opaque skill IDs, hash-approved sanitized descriptions and availability booleans/source enums. Unknown agent IDs/labels and unreviewed skill descriptors are omitted, with counts of exclusions. A catalog describes these reviewed configured agents, not every possible runtime/session capability.
- Anonymous top-level skillCatalog contains per-agent descriptor rows; catalogCoverage contains source, status, sample time, exact approved agent IDs and each agent's available/stale/unavailable receipt. Failed optional reads retain original rows/timestamps as stale. A successfully empty catalog is distinct from missing metadata. Main and specialist catalogs may differ. Eligibility/visibility/installation never count as usage.
- Live requests do not fan out catalog CLI reads. They retain catalog metadata across accounting refreshes and inspect the existing bounded backup at most once per minute, including while accounting is healthy. A newer catalog may be adopted without rolling back newer token accounting. Catalogs age stale after ten minutes. Receipt-only refreshes do not change the accounting revision or repaint unchanged charts/search.
- The version-4 installation ledger adds approved host ctx.agentId attribution. Public installationDetails.skills.agentDaily is either unavailable (null) or dated name/date/agentId/count partitions. Partitions never exceed skill-day totals; historical/missing-agent reads remain unattributed. Today/7-day/30-day filters apply to these dated counts. Agent attribution is not inferred from token totals, currently active agents, labels, source paths, listing or searching.
- On the first authorized installation writer start, a valid v3 ledger is checkpoint-migrated once to v4 under exclusive ownership. Initialization receipts, all existing identities/counts/tombstones and their timestamps are preserved. The migration adds one revision and a durable activatedAt receipt; legacyIdentityCount prevents replayed legacy IDs acquiring invented attribution. Every new identity binds skill **and agent** (including unknown); contradictory agent receipts poison the identity and remove its count permanently. Existing capacity, privacy, fsync, crash-recovery, reload-drain and fail-closed history-loss rules remain.
- Public coverage retains observationStartedAt as the initialization/legacy lower-bound receipt, but exposes activationStartedAt and attributionStartedAt separately. October 13 initialization is not evidence that monitoring ran. Pre-activation coverage is incomplete; no historical skill/agent backfill is attempted. An idle healthy observer is not a zero-lifetime-use claim.

### Shared snapshot and public-response budgets

The storage writer, physical backup reader, live seed/adoption reader, collector fallback and anonymous HTTP projection share an **8-MiB UTF-8 serialized ceiling** in src/snapshot-budget.mjs. Existing schema/cardinality limits still apply, including 50,000 attributed agent-day partitions. Live adoption reserves 4 KiB for receipt/envelope changes. An oversized collector write is rejected before opening a temporary target or replacing the old usable backup; oversized seeds cannot replace usable in-memory data. This fixes the former independently hard-coded 1-MiB limits, which rejected an otherwise valid 1.2-MiB v4 observation with installed inventory.

Source and HTTP sanitization reuse immutable serialized generations rather than parsing/projecting the same large payload for every visitor. Live receipt text is cached for at most one second (health thresholds still age against the actual clock); retryAfterMs may consequently lag by less than one second. The physical HTTP adapter reserves at most **16 MiB of outstanding usage payloads**, rejects excess responses with 503/Retry-After: 5, streams with backpressure, and retains reservations until delivery completes or closes. An independent **15-second absolute response-delivery deadline** aborts/destroys stalled streams (not merely idle ones), releasing both byte and handler reservations; the HTTP request timeout is not a response deadline. The existing 32-handler/128-socket bounds remain; these byte reservations are additional, not a replacement. A single shared Zurich formatter avoids one native ICU allocation per attributed identity.

Tests include high-cardinality cold start/degraded/healthy polling, real collector fallback, oversized-write preservation, UTF-8 limits, delayed streaming delivery and the full 50,000-identity fixture (about 4.7 MiB serialized, below the finite ceiling). Synthetic QA fixtures are generated outside the repository and must never be ingested into production observation state.

**Bounded capacity validation (not deployment):** an explicitly authorized isolated transient user service passed under **MemoryMax=512M, MemorySwapMax=0 and parent Node --max-old-space-size=128**. Twelve cycles, spaced 5.1 seconds after prior completion, read a real private-format synthetic 50,000-identity ledger, delivered three full responses per cycle, ran 16 real supported read-only reporting CLI calls, and performed 12 real isolated Graft builds overlapping reporting. All 36 HTTP responses were 200; all CLI calls succeeded; the CLI concurrency peak was one. Kernel cgroup memory peak was **366.8 MiB**, sampled anonymous peak **343.1 MiB**, retained payload peak **13.64 MiB**; all memory.events counters and swap usage stayed zero. Runtime was approximately 89 seconds. The trial used only disposable observation files and an isolated loopback listener; no installed service/configuration/policy/ledger was changed.

This proves that bounded workload only, not sustained unrestricted traffic or the old 256-MiB limit. The validated capacity requires **both** a reviewed 512-MiB service budget and the explicit 128-MiB parent Node heap ceiling; do not infer that raising MemoryMax alone has been tested. The current example unit now specifies this combination. Preserve installed PATH, configuration selection and hardening when merging the reviewed resource settings; verify effective systemd properties after deployment. The earlier 256-MiB capacity HOLD is resolved only for a deployment with that tested combination, not by the source change alone.

Observer activation remains an independently reviewed operation. The existing installation was already active before the December 4 web repair; no bootstrap, history reset, scope expansion or plugin reload is part of that release. See plugin/README.md for the preserved initialization receipt and recovery precautions.

### Local browser/readability verification

The existing verify-usage.mjs script tests the real handler and frontend against an explicitly selected sanitized fixture, including 320/390-pixel skill-name, description and attribution widths, unbroken first skill name, contained horizontal table scrolling and no page overflow. The narrow-screen inventory deliberately scrolls internally instead of crushing text into tiny columns. A successful refresh hides its notice; the verification checks notice visibility, not old text retained in a hidden heading.

Use a **short, disk-backed TMPDIR** for Chromium's Unix-domain socket path. A long nested temporary root can exceed its socket pathname limit even when the profile and browser executable are otherwise valid. No browser isolation or sandbox flags need changing. For example, with an existing owner-reviewed public/synthetic fixture (never production observation injection):

~~~sh
cd ~/hsg-battle-arena/usage-dashboard
tmp=$(mktemp -d /var/tmp/afp-v.XXXXXX)
TMPDIR="$tmp" \
  SNAPSHOT_PATH="$HOME/.cache/afp-usage-work/skill-qa-fixtures/healthy-v4.json" \
  EVIDENCE_DIR="$HOME/.cache/afp-usage-work/verify-readability" \
  NO_SCREENSHOTS=1 node verify-usage.mjs
rmdir "$tmp" 2>/dev/null || true
~~~

Evidence output paths may be longer; it is the temporary Chromium socket/profile root that must stay short. The example fixture path is local test evidence, not a repository prerequisite or real accounting source. Remove NO_SCREENSHOTS when the intentionally larger full-page captures are needed.

## Accounting and privacy

- Default/project-only scope is the configured root, verified descendants, and optionally an exact registered project ID. Explicit all-conversations mode below admits all permitted main conversations and their approved specialist delegations; neither mode counts all computer/account activity.
- Only current session instances are included. Rotated physical history may be absent. Membership is revalidated before publication.
- **Installation recorded usage records** are model-attributed retained usage-bearing contributions from `sessions.usage`; parsing may include user or tool records and omit contributions with unknown model identity. They are neither assistant-only nor complete provider HTTP request, task or run counts. The separate `usage.cost` total remains authoritative.
- **Scoped model entries** are recorded usage entries, not guaranteed provider HTTP requests or human tasks.
- Normalized total tokens are authoritative. Cache buckets are not added to an already-inclusive total a second time.
- Missing token splits/prices remain `null` and display as unavailable, never invented zeroes.
- A populated verified rollup refreshed within 15 minutes may be used while an active session refreshes. Coverage notes disclose source freshness. Unusable reports preserve the previous snapshot.
- Activity descriptions are inferred from audit tool categories. No raw requests, prompts, commands, transcripts, session keys or filesystem paths are published. Unknown per-run tokens/models remain unattributed.
- Skill counts mean **instruction reads**, not completed workflows. They start at observer installation, may omit unsupported/missing events, and have no invented historical backfill. Repeated successful reads count separately. Observer limits are documented in its README.
- Local estimated costs, where recorded, are not a provider invoice.

No dashboard password, login endpoint, or session cookie is used. Public API requests omit credentials; the service only serves a validated, allowlisted snapshot and fixed static assets. Local collection state stays owner-private. OpenClaw authentication is unchanged. Hub, OpenClaw and usage share one trusted origin: paths are not browser security boundaries. Do not cohost untrusted applications here.

### Reviewed public metadata

Directories use the supported read-only agents.list and skills.status APIs. Agent accounting partitions only the admitted exact-instance session reports in the selected mode, never unfiltered account-wide totals. Scoped mode describes the root agent's skills; installation mode collects separate reviewed catalogs for every configured approved agent. Different agents can resolve different catalogs.

The public HTTP boundary validates the optional details through src/public-details.mjs. Authored runtime labels and skill frontmatter are not automatically safe to publish. The reviewed data/public-metadata.json file contains public names/roles, skill descriptions bound to a SHA-256 digest of the installed descriptor, and task titles/summaries keyed by the opaque exact-instance task identifier. It contains no private session keys or raw tasks. Changed or unreviewed descriptions remain unavailable until reviewed. New task instances do not inherit approvals merely because their labels match.

Tasks here are verified session/delegation workstreams, not a complete inventory of human requests. Lifecycle success does not prove product acceptance. Recorded session model selection is not substituted for historical per-run model attribution. Missing timing endpoints, model splits or tool evidence stay unavailable. Tool steps count deduplicated observations, not reasoning steps, and historical coverage is bounded by retention.

The optional detail fields are additive to snapshot v1. Old snapshots remain valid. A failed optional metadata source should mark that directory unavailable or partial while preserving valid core usage. No complete skill instructions, cached transcript summaries or raw task bodies are published.

## All-conversations accounting (explicit opt-in)

All mode requires both `scopeMode: all-conversations` and a **verified, explicitly authorized** `conversationProfileId` in the existing private collector configuration, plus a reporting context authenticated as that same person. Omitted or `scoped` retains the project-only behavior and old snapshot-v1 compatibility. The selected root key remains private configuration for reverting; in all mode it does not restrict accounting. Any old project ID or scope label is ignored for all-mode admission/labeling.

Admission uses the supported read-only Gateway APIs documented in the installed runtime's Gateway protocol **session control** and **system and channels**, with parameter shapes checked against its installed protocol schemas:

- Before any session read, require `users.self` to report the exact configured human profile. Missing identity, a merged/ambiguous profile, or a different person fails closed; never retry through a privileged shared-token/admin context. Then page `sessions.list` with `ownerId`, `creatorId` and typed `profileRelation: { profileId, relationship: owned }` for active/archived main roots, excluding subagents, cron/system and global/unknown sentinels. Independently validate both creator and effective owner as matching typed profile identities. Bare human/channel IDs, names, labels, agent IDs and participant/involvement matches do not authorize admission. No title, last-message or activity-summary projection.
- Read descendants only with `spawnedBy` anchored to an admitted parent; never scan independent specialist conversations. Admit only `main`, `dev-builder`, `dev-ui`, `dev-content`, `dev-scout`, `dev-review`, `dev-qa`, `dev-security`, with explicit spawn provenance and matching parent key **and parent instance ID**. Validate creator/default agent ownership against that admitted parent, or the authorized human profile. A child reassigned to another human or an ambiguously assigned agent is excluded. Private/draft, incognito, background/system, denied and missing visibility/sharing evidence are excluded at every level.
- Query `sessions.usage` separately with each admitted key and agent, `groupBy: instance`, Zurich date range and `mode: specific`. Deduplicate aliases by **agent + instance**, not instance ID alone or a family rollup. Re-list and compare exact membership/aliases, normalized ownership, creator provenance, parent-instance linkage and visibility before publication; recheck reporting identity as well.
- Visibility remains enforced by the authenticated human API context, not the CLI's broad machine authority. No visibility expansion, Gateway permission changes, transcript endpoint, raw database read, account-wide usage API or external provider request is permitted. An ACL or identity refusal is a blocker, never a reason to bypass it. Discord sender IDs are **not** Gateway profile IDs: only a supported verified channel link or an explicit human-approved profile assignment can establish the configured person. The channel-link reader requires administrator authority; do not enumerate unrelated people or escalate to it as a fallback.

All mode publishes **token/cost/model/per-agent aggregates only**, never conversation text, titles, task summaries, commands or private references (not even opaque per-conversation IDs). All-mode activity/task details, named skill reads and agent-run count charts are explicitly unavailable; `requests: []`, `tasks: null`, `skillDaily: null`, `agentRunDaily: null` are not zero-use claims. Approved static agent/skill descriptions remain distinct from observed accounting. The collector empties the observer allowlist in this mode rather than widening prospective observation to other conversations; reverting scoped mode restores verified admission at the next collection. The public boundary independently withholds detail if an all-mode snapshot accidentally contains old scoped activity.

“All conversations” means all **visible retained current instances**, across channels and projects, not complete lifetime history. Deleted, rotated, invisible, unattributed, private and lineage-unverifiable records cannot be reconstructed. Previously shared/machine-attributed roots are not guessed into human ownership. The scope badge and notes explicitly label retained history **partial**. Lookback remains the configured 30 days by default (1–366 supported). Paging is bounded at 20 pages of 100 per query, 2,000 admitted aliases; crossing a bound, invalid cursor, instance/membership changes, unavailable usage or API failure fails collection and retains the prior snapshot. The existing 80-query daily split budget remains: model-day totals survive, missing splits remain null. Unknown costs are null, not free; normalized totals do not add cache twice. Per-agent partitions recombine with the same null semantics.

### Separate human-profile mode (not activated)

The human-profile all-conversations mode remains unactivated and is separate from the installation aggregate mode deployed below. **Human-profile activation is blocked:** the current local CLI reporting context cannot resolve `users.self`; no verified Discord-sender-to-human-profile binding has been established. The prior broad-context 49-instance dry run is not evidence of authorized human coverage and must not be published. Minimum clarification: the authorized person's verified Gateway profile ID and an identity-bearing reporting context for that same person. The numeric sender ID, operating-system account and shared Owner profile are not substitutes. No privileged fallback was attempted. Once those are verified, merge both `"scopeMode": "all-conversations"` and `"conversationProfileId": "<verified-authorized-profile-id>"`, preserving every existing key/path and private 0600 permissions. Do not replace the config wholesale or change Gateway auth just to make this collector work.

Only after the identity/authority blocker is resolved through a supported authorized context, reviewing source/tests and making that human-authorized merge (these are deferred owner steps, not performed here):

~~~sh
cd ~/hsg-battle-arena/usage-dashboard
npm test
systemctl --user start afp-usage-collect.service
systemctl --user status afp-usage-collect.service
# After successful collection, load the updated HTTP projection/static assets:
systemctl --user restart afp-usage.service
node scripts/smoke.mjs https://afp.mclement.ch
~~~

Check anonymous `https://afp.mclement.ch/usage/api/usage`: `scopeMode` must be `all-conversations`, the scope must say retained partial history, and tasks/skillDaily/agentRunDaily must be null with no recent request records or private references. Reload already-open tabs. A failed collection intentionally leaves the previous project's label/data intact; do not describe it as activated until the new mode is actually served. Revert by merging `"scopeMode": "scoped"` and repeating collection/web-service refresh. Never restart the Gateway. No deployment, private config write, service restart or scheduler change was performed as part of this implementation.

## Installation aggregate mode (deployed)

The owner-authorized installation mode merges only `"scopeMode": "installation"` into the existing private configuration, retaining its other fields, paths, credentials and 0600 permissions. It uses the supported read-only `usage.cost` API with `agentScope: "all"`, the configured Zurich date range and 30-day lookback. It does not require or infer a human profile, discover conversations, read transcripts or expand permissions. A private backup is retained before activation.

Public usage contains authoritative daily installation-wide token/cost totals from `usage.cost` across all configured agents and retained history, including chat, delegation and background work. Independently sampled `sessions.usage` aggregates supply approved model rows and daily model records, approved full-range agent rows, and daily recorded usage-record counts through `installationDetails`. They never replace or scale the authoritative daily totals. Partial or `source_ahead` details remain usable with explicit reconciliation rather than being discarded. No returned session row is inspected or published. Agent daily records and individual requests/tasks/runs remain unavailable, never guessed. Named-skill reads are a separate prospective observer source only when valid reviewed evidence is present, never inferred from installation aggregates; each affected route explains its own limits rather than hiding all installation detail. The top-right running-agent status is independent of aggregate usage. The active-agent endpoint is a separate names-only live registry observation, not usage attribution. `status: "ok"` with an empty list means verified idle; `status: "unavailable"` means unknown, not idle. Only explicitly running active records count; queued/recently used sessions do not. The source is cached for at most 10 seconds with a 4-second timeout and 15-second age bound; the visible UI polls every 5 seconds.

Initial installation activation on 2026-10-13 used the existing collector service and restarted only `afp-usage.service` after validating a successful installation snapshot. An initial pending aggregate cache failed closed, preserved the prior snapshot, and caused private configuration rollback; activation succeeded after the supported cache became usable. Following independent security review, the integrated on-demand reader and official Graft export were deployed at **16:51:51 CEST on 2026-10-13** by restarting only `afp-usage.service`. The existing unit and PATH drop-in were inspected and preserved. No configuration, timer, Gateway, tunnel, DNS or auth changes were made; the five-minute collector remains the sole backup writer. Neither path is realtime token streaming. Reload already-open tabs to load the deployed polling code.

The earlier aggregate-only deployment verification passed **192/192 tests**, JavaScript syntax checks and the anonymous public smoke script. Two public usage responses, requested five seconds after the preceding response finished, recorded 30-day totals of **155,163,616 tokens at 16:53:20.850 CEST** and **155,363,921 tokens at 16:53:26.641 CEST** (+200,305 tokens in 5.791 seconds); today’s totals changed from 73,722,595 to 73,922,900 and the accounting revision changed. Sampling stopped at that actual accounting change, not at a timestamp-only update. HTTP response wall times were 1,454 and 789 ms; server attempt-to-successful-sample intervals were 1,256 and 744 ms. These measure collection/public observation, **not provider-response completion latency**. The live status was `ok` in both responses while source status changed from `refreshing` to `fresh`; aggregate-only projection, unavailable attribution and distinct sample/report/latest-rollup clocks were verified. Supported Gateway caching (up to 30 seconds), rollup lag and provider completion still bound freshness; latest rollup refresh is not an all-agent completeness watermark. Failure/degraded/loading, timestamp preservation and retry semantics passed source/frontend tests; production failures were not deliberately induced.

Concurrent normal active-agent reads stayed `ok` with the names-only dev-builder observation. A bounded six-request mixed-endpoint probe returned six HTTP 200 responses in 103 ms, with no unavailable status; those probe reads reused the source cache, not six new CLI children. Before restart, service cgroup current/peak memory was 21,983,232 / 130,957,312 bytes; after public verification it was 26,755,072 / 133,832,704 bytes (25.5 / 127.6 MiB), below the unchanged 256 MiB limit. All memory.events counters, including max/oom/oom_kill, remained zero and NRestarts stayed zero. This is bounded observed behavior, not a long-running load guarantee.

Public HTML, JavaScript, CSS, favicon, sanitized graph and official iframe export matched the source bytes; strict parent CSP and exact iframe script/style hashes plus SAMEORIGIN framing matched the handler. Private/config/source/raw-wiring and removed auth routes returned 404. An earlier active-agent check lacked the CLI PATH; the preserved existing 10-openclaw-path.conf drop-in supplies it now without an environment edit. Rendered iframe/top-right-list interaction remains unverified: one bounded post-deployment managed Chromium open attempt timed out, as earlier attempts had, with no isolation changes or repeated retries. HTTP byte/CSP checks and frontend tests are not rendered interaction proof.

### Model/agent detail deployment — 2026-10-13, 17:37:04 CEST

After independent security recheck, restarted **only afp-usage.service**. The installed service and existing PATH drop-in were inspected and their SHA-256 hashes remained unchanged. No config, timer, Gateway, infrastructure, credentials, commit or push changes. Full npm test passed **211/211** (zero failures), the three syntax checks and public smoke passed, and git diff --check passed. The regenerated official Graft graph/export are deployed with **32 files / 374 nodes / 1,063 internal edges**.

Anonymous public API sampling waited five seconds after each response finished and stopped within the 90-second bound on an **actual detail counter change**, not merely a changed receipt:

- **17:38:24.090 CEST:** HTTP 200 in **1,803 ms**, live status ok; six model rows, eight agent rows, 11 model-day rows and two usage-record days. Models/agents retained **171,266,648 attributed tokens** against the separate **171,088,182 authority tokens** as legitimate partial/source_ahead detail; refreshing cache did not erase these rows. Recorded usage records: **2,237** (today **1,381**).
- **17:38:30.547 CEST:** HTTP 200 in **1,454 ms**, live status ok; all three detail dimensions available/fresh. Attributed model/agent tokens **171,586,119**, now reconciled with authority; records **2,248** (today **1,392**). Detail counters increased **319,471 tokens / 11 records** in **6.457 seconds**. Authority independently increased **497,937 tokens**, with today moving from 89,647,161 to **90,145,098**.
- Detail sample/report/cache-refresh clocks were **17:38:24.056 / 17:38:23.794 / 17:38:23.685** then **17:38:30.531 / 17:38:30.322 / 17:38:24.630 CEST**. Authority sample/report clocks were **17:38:23.180 / 17:38:23.150** then **17:38:29.817 / 17:38:29.793 CEST**. These are accounting-observation intervals, not known provider-response completion latency. Supported aggregate caching up to 30 seconds and retained rollup lag still apply; latest rollup refresh is not an all-agent completeness watermark.

The byte-matched **served HTML/JS/CSS** were executed against that real anonymous API payload in the existing mock DOM integration harness: Models rendered all six model rows with exact full-range tokens/records and a separate authoritative headline; Agents rendered all eight full-range rows; Activity rendered both daily rows and 2,248 records. Relevant panels and model controls were not blanket-hidden. This is **DOM integration evidence, not visual browser proof**. No browser retry was attempted because managed browser startup had repeatedly failed earlier.

Public page routes, app.js, CSS, favicon, sanitized graph and regenerated official iframe matched source bytes. Parent frame-src policy, exact iframe inline script/style hashes and SAMEORIGIN framing matched the handler. Config/auth/source/private/raw-wiring paths and removed auth routes returned 404 (including POST auth checks in the smoke). Active-agent API stayed **ok**, names-only dev-builder, HTTP 200 in **569 ms**; six concurrent cached mixed-endpoint requests all returned HTTP 200/ok in **132 ms** wall time (30–132 ms individually). They reused source caches, not six new CLI children.

Service cgroup current/peak immediately after the probe was **25,210,880 / 134,377,472 bytes** (24.04 / 128.15 MiB); the final health observation recorded **87,695,360 / 138,334,208 bytes** (83.63 / 131.93 MiB), still below unchanged **256 MiB** MemoryMax. Service remained active/running, NRestarts zero, all memory.events counters including max/oom/oom_kill zero. This is a bounded normal-traffic observation, not a sustained-load guarantee. Exact public model/agent values, receipts, route checks, asset hashes and service evidence are saved in [the deployment evidence](evidence/2026-10-13-installation-details.json). Reload already-open tabs to load the deployed frontend.

### Agent-chart deployment and blocked skill activation — 2026-10-13, 19:16:54 CEST

Restarted **only `afp-usage.service`** with its unit/drop-in byte hashes unchanged. Anonymous public HTML, app.js, CSS, favicon, official Graft graph/export and iframe CSP/framing match the reviewed source. The actual public API payload passed the existing frontend DOM harness: **eight agent token bars**, sorted by measured full-range attribution, with exact numeric labels/links. At 19:19:18.408 CEST the bars were main 74,312,350; dev-builder 67,415,812; dev-ui 33,271,144; dev-scout 8,558,107; dev-security 7,486,511; dev-qa 1,749,267; dev-review 1,619,189; dev-content 26,726 tokens. These independently attributed rows remain partial and are not scaled to authoritative installation totals. Skills bars/table are deployed and fixture-tested, but production correctly shows unavailable rather than invented counts.

Created a **new dedicated owner-private installation policy** from all **137 committed reviewed metadata names**, backed up both configurations at 0600, and ran the authorized bootstrap **once**, at **2026-10-13T17:14:15.384Z** (19:14:15.384 Zurich). This is an initialization receipt, **not successful activation or historical observations**. The ledger remains revision 0 with no daily rows, no writer lock and no heartbeat advancement. Initialization/ledger/policy remain private and intact; never bootstrap again or remove/reset those receipts. Existing scoped state was not migrated or backfilled.

The supported `openclaw config patch` validated and merged the three observer fields without a Gateway restart. The running Gateway rejected `observationScope` as an additional property under its older cached manifest schema, although fresh CLI validation/inspection accepted the reviewed schema. `openclaw plugins reload afp-skill-observer --json` returned **Config invalid; run `openclaw doctor --fix` before managing plugins.** After restoring the original scoped configuration, the same authorized reload attempted to refresh reviewed code but returned **Plugin operation failed during drain: plugin afp-skill-observer admitted work did not settle within 60s; the previous plugin generation stays active**; generation **2 replacement not applied**. No `doctor --fix`, Gateway restart, timer/infrastructure edit or unrequested consent override was used. Both collector and plugin authored settings are restored to their pre-attempt values. A later controlled attempt must first reload reviewed code under valid scoped settings after retained/admitted work finishes, then merge the installation settings and reload again with the existing initialization receipt.

Genuine nested `skills.read(ponytail)` and a complete actual ponytail SKILL.md read succeeded (3,267 characters each); a genuine skill search, limited read and missing-file read also ran. Public skill samples before/after, separated by more than five seconds after tool completion, both remained **unavailable / no_installation_skill_instrumentation**, rows empty and daily null. No positive increment, negative exclusion or outer-call dedup integration proof is claimed while the installation emitter is inactive. No synthetic production events were injected.

`npm test` passed **247/247**, five JavaScript syntax checks, public smoke and `git diff --check` passed; twelve private/source/raw-wiring paths returned 404. Service remained active/running with NRestarts 0; memory current/peak **27,901,952 / 135,004,160 bytes**, below unchanged **268,435,456-byte (256 MiB) MemoryMax**, with all memory.events counters zero. Gateway PID/start/restart count remained unchanged. This is a bounded normal-traffic observation, not sustained-load proof. No blind retry of the known managed-browser launch failure: HTTP/source hashes and the real-payload DOM harness are not rendered browser-interaction proof. Receipts and exact public projections are in [deployment/activation evidence](evidence/2026-10-13-skill-activation-deployment.json). Reload already-open tabs for the deployed agent chart.

## Elephant–Goldfish setup — 27 October 2026

[EGM](https://github.com/google/elephant-goldfish-model) is an Apache-2.0 specification and independent-review workflow, not an LLM, training method, memory service, or unlearning mechanism. The Elephant drafts with project context; Goldfish reviewers read only the selected design and referenced source material in fresh contexts; a human approves architectural decisions. Upstream does not yet verify OpenClaw as a harness.

The approved integration preserves all nine configured agents, existing model selections, permissions and specialist no-delegation contracts. One unchanged complete upstream bundle is intended to supply all seven EGM skills globally, with reviewer personas and document standards kept beside them. Main alone coordinates fresh-context reviews. Persona read-only instructions are behavioral guidance, not a tool-enforced sandbox. Neither installation nor skill instruction reads prove a completed review. No private conversations or memories were sent to a new service or added to dashboard telemetry.

**Current status: saved locally, live activation blocked; not enabled.** Version 0.1.0 is pinned to upstream commit `b3a35956759bf7f024af2ff061b2e0b44b438e4c`. The supported Git locator failed before installation because this content-only repository has no package.json. The inspected complete local checkout was then copied by the supported bundle installer, detected as a Codex-compatible skills bundle (no providers, MCP servers, hooks, or executable runtime dependencies). No upstream files were modified or repository scripts executed.

The live Gateway returned: retained work for the existing skill observer and Discord did not settle within its 60-second drain budget; **generation 2 replacement not applied**. Its previous plugin generation stays active. Static CLI inspection of files is not proof of runtime activation. Authoritative `skills list --agent <id> --json` checks currently discover **0/7 EGM skills for each of main, dev-builder, dev-ui, dev-qa, dev-review, dev-scout, dev-content, dev-security, and game-sound-designer**. The extra historical agent-store directory is not a configured agent. Existing agent/default configuration, auth, Gateway settings, tool policy, and telemetry collection scope are unchanged. A private rollback copy and detailed receipts are retained outside this public repository. No Gateway restart was attempted.

Next decision: after retained work settles, main/operator may use the installer-reported supported `openclaw plugins reload egm` path, then repeat all nine authoritative skill checks. Do not repeatedly reinstall, bypass drain leases, change permissions, or restart the Gateway through agent exec. Only after live discovery succeeds should main run a hidden `sessions_spawn` with explicit `context: "isolated"`, existing reviewer identity/model, and a synthetic design artifact. Give it the installed `agents/design_critic.md` and an applicable document standard, no prior conversation; verify it identifies an intentionally omitted failure/authorization requirement. This narrow smoke is not an end-to-end brainstorm/draft/five-stage review certification. Keep all review artifacts private.

The dashboard setup note is static, dated, and separately labeled from usage accounting. Its status must change only with real activation/discovery/review evidence; it never adds private history or review content to public telemetry. Browser verification is separately reported; source/DOM tests are not screenshots.

The pending-status note was published by restarting only `afp-usage.service` at **15:01:25 CET**, preserving its unit and drop-in hashes. Anonymous HTTPS HTML exactly matches source (SHA-256 `3d0ea3489a20eaf462ec8601014fce013d96bedb21aa87939e729be52a093ad0`); unchanged JS/CSS also match. Public smoke passed all six dashboard pages, health/API access and removed-auth/private-file checks; six additional config/source paths returned 404. Gateway PID **2234**, start **13 October 2026 18:09:04 CEST**, restart count **0** remained unchanged. The focused frontend/public-boundary suite passed **73/73**. Full `npm test` passed **252/253**: the unmodified installation-observer service-stop/reload test fails at `test/installation-skills.test.mjs:389` because its expected row is absent; the same failure reproduces alone. No observer fix was attempted under this setup scope. Managed browser launch failed and its one permitted retry reported a cooldown after existing Chromium launch failures; **no rendered desktop/phone screenshot or independent review smoke is claimed**.

## Verification

~~~sh
npm test
node --check public/app.js
node --check src/server.mjs
curl --noproxy 127.0.0.1 -i http://127.0.0.1:18891/usage/healthz
curl --noproxy 127.0.0.1 -i http://127.0.0.1:18891/usage/api/usage
~~~

Expect health 200 and anonymous usage 200 after collection. `node scripts/smoke.mjs https://afp.mclement.ch` verifies public access without reading any credential files. Tests cover scope isolation, accounting, null-valued collector/UI contracts, public boot, privacy projection, removed auth endpoints, host/path restrictions, atomic private writes, and observer filtering. Synthetic fixtures are never served as real usage.

Before launch, also verify anonymous data access, public HTTPS, phone/laptop layouts, keyboard controls, and browser errors. Source tests alone do not prove deployed browser behavior.

### Skill and agent count charts

The count-based run and drill-down behavior in this section describes **scoped snapshots**. Installation mode instead uses the installed inventory and inline dated skill/agent attribution described above.

Overview and the Skills/Agents pages include ranked count bars (top 8), accessible tables (all observed entities), and links to filtered daily detail. Today/7/30 days use Zurich calendar dates intersected with snapshot coverage; query parameters preserve dates through details, refresh and Back/Forward. Model filters intentionally do not apply to these counts.

- **Skills:** deduplicated successful named instruction-read observer events across the already-selected scoped sessions, grouped by name and observer date. Repeated genuine reads count separately. These are not workflow executions, start only at observer installation, and retain the observer's key-only/best-effort limits. The catalogue still describes the root agent; counted reads can come from any admitted scoped session. No observation means unavailable, not a zero-use claim.
- **Agents:** distinct exact-instance audit run identities with at least one agent lifecycle event. Start/finish and duplicate receipts count once; tool-only groups do not count. A run is placed on its latest retained audit-observation date, matching recent activity dating, not snapshot sampling time. All retained groups are counted before the recent activity list's 100-row cap. These are observed runs, not sessions, tasks, provider requests, or all-time usage. Configured agents without evidence are not added as zero bars.
- Pagination/validation/observer-read gaps mark counts as partial known lower bounds. Available means the collection was usable, not historically complete. Older v1 snapshots without daily extensions show explicitly snapshot-wide skill counts and unavailable agent counts; timestamps of last skill reads are never used to guess historical daily counts.

The additive public fields are allowlisted daily aggregates only: skillDaily (name/date/count), agentRunDaily (safe agent ID/date/count), and coverage.usageCharts availability flags. No event IDs, private instance IDs, session keys, paths, task text, or raw transcript content are added.

### Graft code graph

The Graft sidebar embeds the **official @nanonets/graft 0.21.1 `viz --export` viewer** from `graft-integration/viewer/index.html`, fed only the sanitized structural `graph.json` (currently 32 supported JavaScript files, 374 nodes, 1,063 internal links). Code and Outline tabs are native Graft interactions; the custom `viewer.js` is retained for existing tests but no longer mounted in the dashboard. No battle game exists yet. See [graph provenance, safety and refresh instructions](graft-integration/README.md). The snapshot is static and ignores usage filters. The top-right active-agent list is separate: names only from `/usage/api/active-agents`, visible-tab polling every 5 seconds, with idle, unknown and stale statuses. Installation mode renders authoritative totals separately from supported model/agent attribution and recorded usage-record counts; unavailable sessions and individual requests/tasks/runs remain explicitly withheld. Reviewed named-skill instruction READ counts are a separate prospective, best-effort observer dimension when usable checkpointed evidence is present; otherwise that dimension remains explicitly unavailable. They are not completed workflows or historical backfill.

**Backend integration is implemented:** `src/server.mjs` preloads the fixed export and `src/handler.mjs` serves `/usage/graft/viewer/index.html` through an exact GET/HEAD asset route, never the dashboard-shell fallback. The parent retains its strict CSP with `frame-src 'self'`. The iframe response uses `frame-ancestors 'self'`, `X-Frame-Options: SAMEORIGIN`, exact per-export SHA-256 hashes for inline scripts/style blocks, and `style-src-attr 'unsafe-inline'` only for the official viewer's dynamic style attributes. Script attributes, connections and other asset sources remain denied in the iframe. Graft input directories and raw wiring files are not served.

### Automatic Graft refresh

The Graft page now updates automatically on allowlisted usage-dashboard JavaScript source/test changes (750 ms event debounce, single-flight isolated structural export, bounded retry). The served official viewer and its CSP swap with the sanitized graph; a visible iframe refreshes on its revision within 3 seconds. Game/architecture code and telemetry are not added to the existing reviewed scope. Runtime setup, privacy and failure behavior: [Graft integration](graft-integration/README.md).

## Homepage-aligned redesign · 2026-12-01

Scope: the `/usage` shell and its existing internal views only. The game, AFP homepage, architecture, infrastructure, security, Graft iframe contents, accounting, APIs and private telemetry boundaries are unchanged. The new interface inherits the user-approved forest/emerald palette, local Barlow typography, square data surfaces and angular control language. Historical EGM setup details remain available as a lower-priority disclosure. Null/unavailable and stale-source states remain explicit.

Shared font URLs are same-origin `/hub-assets/barlow-400.ttf`, `/hub-assets/barlow-700.ttf` and `/hub-assets/barlow-condensed-800.ttf`, already served by the AFP hub with OFL licenses. The standalone usage server has no new routes or dependencies; it falls back to sans-serif unless these shared paths are provided by the site router. The browser verifier maps those existing font files locally.

Regression commands:

~~~sh
npm test
EVIDENCE_DIR=/path/to/private-evidence node verify-usage.mjs
LIVE_URL=https://afp.mclement.ch EVIDENCE_DIR=/path/to/private-live-evidence node verify-usage.mjs
~~~

`verify-usage.mjs` uses the installed Playwright/Chromium and a saved public-snapshot fixture (override with `SNAPSHOT_PATH`). It does not start collection or read private config. The local fixture server uses the existing HTTP handler; recovery and scoped-mode fixtures stay local. Screenshots are captured together across desktop/mobile with five-width layout checks. Add `NO_SCREENSHOTS=1` for strictly functional follow-up. Production mode checks the real public origin without injecting fixtures.

Release only the reviewed static HTML, CSS, SVG and accompanying design/verification docs. Preserve the before-copy and compare it against live source to refuse concurrent edits. Static assets are preloaded: restart only `afp-usage.service` once after publishing, never the Gateway or other website services. Verify same-origin font delivery, served asset byte hashes, public routes, navigation/filter behavior and untouched protected-source hashes.

Review gate updated: the user subsequently authorized `/graphs/` and `/graphs/infrastructure` in separate candidates. After their review, wait for authorization before `/security/`.


## Release verification — 2026-12-01

Published after independent review. Final regression suite: 257/257; staged browser checks: 39/39; public browser checks: 32/32. Public HTML/CSS/app.js/favicon bytes match the reviewed source; local Barlow fonts load through the real public route. The no-JavaScript explanation includes a native Home exit. Existing data/accounting, polling and disclosure boundaries remain unchanged. The pre-existing usage source/freshness warning is not fixed or hidden by this visual release. Security remains held for separate approval.

Verification notes: use explicit UI-ready landmarks rather than networkidle for the polling application. Validate synthetic scoped fixtures through the real public boundary first (detail IDs are 32 hexadecimal characters). Test the visible .noscript-message child, not the zero-height noscript container. The full Graft integration suite requires the usage-dashboard directory name, its pinned .local/graft runtime and read-only Git HEAD context; do not weaken tests to work around an incomplete staging layout.
