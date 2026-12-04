# Automatically refreshed Graft code graph

/usage/graft embeds the official self-contained Graft 0.21.1 viewer (upstream trailhq/Graft commit fe30ead39d5e6f0c921018d364da2bdbc9d4b3ad), Code and Outline tabs. The maintained upstream structural builder and exporter are reused; no AI/provider calls, deep indexing, telemetry, new service or recurring scheduler is involved.

## Reviewed scope and privacy

The fixed allowlist remains **usage-dashboard-only**: immediate .js/.mjs files in plugin, public, scripts, src, test and graft-integration. This is not every repository file. The game and architecture explorer now exist, but are deliberately outside this existing reviewed Graft scope. Adding another product requires an explicit allowlist/privacy review. Documentation, HTML/CSS, configuration, manifests, private agent/session state, transcripts, ledgers and source text are not published. Symlink files are skipped and symlink source directories rejected. The snapshot is bounded to 160 files, 512 KiB each, 8 MiB total and 1,000 directory entries per source directory.

Only this vetted source is copied into a private temporary directory. The subprocess receives a minimal environment with telemetry disabled and no provider credentials, runs structural buildGraph (no LLM, no LSP, no real-checkout writes), then sanitizeGraph projects relative id/name/kind/path/span and internal source/target/relation/confidence. Signatures, bodies, summaries and unresolved targets are dropped. Only the sanitized graph is fed to official exportViz. Exports are checked against the sanitized embedded graph before publication. The upstream MIT license remains in UPSTREAM-LICENSE.

## Automatic updates

The existing usage service watches the six exact source directories using filesystem events. Relevant edit/add/delete events are debounced 750 ms. One snapshot hash suppresses unchanged builds. A single in-flight export and one dirty flag coalesce event bursts; edits during a build get one trailing check. Generated graph.json, nested viewer files, .local runtime/cache, data and evidence do not trigger this watcher. There is no every-second full scan and no generated-output feedback loop.

Each build uses a fresh isolated directory, a 192 MiB Node heap ceiling, a 30-second process deadline, bounded subprocess output, and automatic cleanup. Failure retains the previous graph and official viewer and retries with exponential backoff from 2 seconds up to 60 seconds. Successful graph+HTML+source hash are persisted together by atomic rename in the ignored private .local/graft-current.json bundle, then synchronously swapped into preloaded server assets. Restart loads that bundle before checking source. The source checkout's graph.json and viewer/index.html remain reviewed fallback artifacts, not write targets of the running service.

GET /usage/api/graft returns only ready/refreshing/stale/unavailable/loading status, source-hash revision and generatedAt. While visible, the Graft page checks every 3 seconds and refreshes its iframe/full-size link on a new revision, even though the usage server preloads other web assets. It retains the old iframe on errors and pauses while hidden. No manual regenerate button or mutation endpoint belongs to Graft.

The exact HTML route receives CSP hashes derived from that generation's inline script/style, SAMEORIGIN framing, connect-src none, no raw source endpoints. The parent retains frame-src self and its existing strict CSP. These are embedding/privacy controls, not a new authentication scheme; existing dashboard access policy is unchanged.

## Runtime and reproducible setup

Production uses ignored usage-dashboard/.local/graft, not /tmp. This deployment copied the existing clean, already-built pinned upstream runtime (dist, node_modules, package files and license). No install or paid dependency was run. For another checkout, obtain/review that exact upstream commit and build its locked dependencies in an isolated tool checkout; no automatic network installation occurs. Then, from usage-dashboard:

~~~sh
node scripts/setup-graft-runtime.mjs /path/to/reviewed/already-built/Graft
npm test
~~~

The explicit offline bootstrap checks upstream Git identity, clean tracked state and package version and refuses to overwrite an existing runtime. If reconstructing upstream from source, use its own locked npm ci and npm run build at the pinned commit, review its install scripts first, then the same bootstrap. Preserve the runtime's platform-specific native dependencies on an equivalent host. Missing runtime leaves the last good graph available with an honest stale/unavailable status; restore it explicitly, never silently install.

After changing integration source or public assets, restart only afp-usage.service to load the new implementation. Later allowlisted source edits update graph, served viewer, matching CSP and the visible iframe without a service restart. No Gateway, game, tunnel or infrastructure change is required.

## Checks

npm test includes a real isolated-source filesystem-edit test using the actual maintained Graft builder/exporter and a live HTTP viewer. It proves automatic output and served-HTML/CSP changes without pressing a button, failure preservation/retry, exclusion of generated output, and cache reuse on restart. Frontend tests cover iframe revision changes and loading/error retention. Existing scoped telemetry/spinner tests remain independent. Legacy viewer.js/viewer.css are retained only for backwards compatibility.
