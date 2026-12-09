# Private repair candidates — preparation only

**Preparation only:** This API does not integrate, deploy, publish reports, run scanners, or derive fixed-verified. WORKFLOW.md and RUNBOOK.md remain authoritative. Existing report provenance restrictions and the remediation HOLD are unchanged. Main owns integration and publication review.

## Existing mechanisms, deliberately limited

src/candidate.mjs uses Node 24 filesystem/crypto/test-runner/permission APIs and the existing Linux descriptor-anchored openArtifacts helper. No dependencies, new scanner, package scripts, shell interpreter, Git mutations, or custom security engine. Git worktrees were considered: a clean HEAD worktree would omit the actual dirty game changes and untracked dashboards. Instead, this API copies an explicit bounded selection of current working files. It is **not a complete repository or application snapshot** and never claims otherwise.

All arguments come from trusted operator configuration/review, **never finding text**, scanner paths, suggested commands or scanner-provided review flags. Main must review the source checkout, selected component, every selected file, test code/dependencies and publication roots. reviewed:true records that prerequisite; it cannot establish it. The module has no CLI, scheduler wiring, public endpoint, or automatic repair loop.

## API contract

Import prepareCandidate, verifyCandidate, validateCandidate from src/candidate.mjs in an operator-reviewed runner. Example configuration, not a command to run against the live checkout:

    const candidate = await prepareCandidate({
      sourceRoot: '/absolute/trusted/repository',
      component: 'game',
      paths: ['package.json', 'public/app.js', 'test/static.test.mjs'],
      storageRoot: '/absolute/private/non-served/candidates',
      servedRoots: ['/absolute/trusted/repository'],
      suite: {id:'reviewed-static-regression', reviewed:true,
              files:['test/static.test.mjs']}
    });
    // Retain candidate token privately, independently of its editable tree.
    // Review/edit only candidate.path, never the original checkout.
    const checked = await verifyCandidate(candidate);
    // Retain checked token (manifest and proof hashes) privately for Main.
    const gate = await validateCandidate(checked); // read-only, before integration

- sourceRoot is the existing canonical absolute repository root. Fixed component mapping: game → game, usage → usage-dashboard, architecture → architecture-dashboard, security → security-dashboard. Selected paths are relative to that component; the candidate tree is rooted at that component, not at the repository root.
- storageRoot must already exist, current-user-owned, exactly 0700, non-symlinked, beneath root/current-user-owned ancestors without group/other write access. The helper never repairs permissions. It holds descriptors for the complete directory chain through each operation and rechecks both held and current directory identities, ownership and modes before every preparation directory/file write, after child completion, and immediately before evidence-directory creation/proof publication. Detected unsafe ancestor chmod or replacement aborts without a new proof; these checkpoints do not eliminate TOCTOU. Every servedRoots entry must be a trusted canonical hosting root. Include **all** known hosting roots, including the source checkout; storage must not contain or be contained by any of them. This is an operator assertion about hosting configuration, not HTTP/server-discovery proof. Never later expose this storage via a handler, alias or symlink.
- Source files must be explicitly named regular single-link files owned by the current user. Absolute/traversal/empty/control/backslash/ambiguous case-folded/duplicate paths, symlinks (including ancestors), directories, special files and node_modules/.git selections are unsupported and rejected. Names are restricted to ASCII letters, digits, dash, underscore and dot, with slash separators; maximum relative path length 240. No directory recursion, glob expansion, external links or implicit dependency borrowing.
- Maximum 256 selected files, 2 MiB per file, 16 MiB total selected bytes; budgets also apply when checking edited candidates. Contents are copied to new 0600 files in new 0700 directories: no hardlinks, source chmod, source writes or cleanup of originals. File execute modes are not preserved. Preparation failure may leave an incomplete private directory for owner review; it does not undo or remove source work.
- For a NEW focused regression, supply optional regressions:[{path:'test/new-security.test.mjs', content:reviewedRegressionSource, sha256:expectedReviewedDigest, reviewed:true}], and include that path in suite.files (not source paths). EVERY new regression must be in the executed suite: omission rejects before any candidate directory/manifest publication. The operator/assigned agent must review this test source and retain its expected SHA-256 first; scanner text is never executable input. Only new test/*.test.mjs files are supported; existing source collisions, missing review, digest mismatches and shared file/byte budget overflow are rejected. These files are created only in the private candidate, pinned separately in manifest.regressions, and must remain absent from the original throughout validation. This permits red → candidate patch → green without editing a served test path.
- manifest.json binds a UUID, storage/source root identities, exact sourcePaths and combined paths, original per-file device/inode/mode/size/timestamps/SHA-256, separately reviewed private regression identities, initial copied path/size/SHA-256, reviewed suite and explicit-selected-files-only scope. Preparation rechecks the source after copying. Before validation, after tests and at Main's read-only gate, every selected original must still match its original identity/content; even an identical-byte inode replacement is stale. Unselected files are not measured.
- Retain the returned manifestSha256 outside the candidate and later retain proofId/proofSha256 likewise. Never re-compute trusted expected hashes from an unreviewed edited artifact. Candidate/proof bytes are not signed or immutable against the same OS user.

## Fixed validation, not arbitrary executable input

The only invocation is the running Node executable with fixed flags:

    node --permission --allow-fs-read=CANDIDATE_TREE --allow-fs-write=CANDIDATE_SCRATCH --allow-fs-read=CANDIDATE_SCRATCH --test --test-isolation=none --test-reporter=tap --test-timeout=90000 EXPLICIT_REVIEWED_TEST_FILES

Test files must be explicitly selected test/*.test.mjs paths, copied from reviewed originals or staged as separately digest-bound reviewed regressions. All selected test/ files must retain their reviewed hashes. Additional unselected files/directories and unreviewed test changes are rejected, not silently included. Tests cannot write the candidate tree or original checkout through the allowed filesystem APIs. Temporary writes are confined to per-candidate scratch. NODE_OPTIONS, NODE_PATH, V8 coverage and other inherited execution overrides are not passed; HOME/TMPDIR/TMP/TEMP point at scratch, PATH is the Node binary directory. No npm scripts, installs, child-process permission, worker permission, native addons or WASI permission is granted. Test isolation is explicitly none to avoid granting a child-process escape merely to run Node tests; suites that require process isolation are unsupported.

A 90-second process-group deadline and 256 KiB combined **raw** stdout/stderr limit stop the child on overflow (UTF-8 decoding may expand invalid bytes). Completion, exit 0, one unambiguous TAP summary, positive actual-test count, and zero failed/cancelled/skipped/todo tests are mandatory. Node's empty-file synthetic pass is rejected, including an empty regression mixed with passing nonempty regressions. TAP is evidence from trusted reviewed code, not an adversarial-proof reporting channel. Exact executable/arguments/cwd/timestamps/exit/counts/bounded output are retained privately, along with the complete selected candidate path/size/hash inventory before tests. The same inventory must match after tests.

verifyCandidate returns prepared only for a passing **selected** suite; ordinary test failure returns blocked with retained failure proof. ANY boundary, inventory, source/candidate identity or reviewed-test failure throws and writes NO new proof (including when a tree replacement is detected after tests). The caller must report this blocker externally; never retry writes through a failed boundary or invent evidence. Preparation alone returns prepared with tests:not-run. Neither result means full-app tests passed or a vulnerability was fixed. validateCandidate rechecks retained manifest/proof hashes, passing evidence, current candidate contents and current original identities; it does not apply anything. Any later edit invalidates the proof and requires fresh review/testing.

If the affected application's whole reviewed suite cannot run on this partial copy (missing imports/dependencies, sibling application assumptions, fixtures outside selection, subprocesses, workers, permissions or timeout), the repair stays **prepared with a verification blocker**. Do not run the original suite and attribute it to the candidate, lower gates, modify tests to green, or borrow served node_modules through links. Application-file additions/deletions, multi-component repairs, external dependencies and unrestricted application suites need a separately reviewed preparation mechanism; this minimal seam does not support them. The sole new-file exception is explicitly reviewed/digest-bound private regression tests.

## Limits and handoff

This is not an OS sandbox or a hostile-same-user security boundary. Node permissions are defense in depth for trusted reviewed tests, not protection from malicious JavaScript, symlink tricks, compromised builtins/tools, network activity, or a compromised same-user account. There is no network isolation or scratch disk/memory quota; do not execute untrusted tests. Stronger isolation requires separately approved OS controls. Descriptor/path/identity checks reject detected replacement, but do not establish an atomic immutable snapshot across concurrent edits or detect transient change-and-restore attacks. The inventory excludes unselected application files, runtime/environment/dependency identities, inherited repository semantics, and deployment state. Serialize operator editing/validation and retain evidence privately; raw output may contain sensitive fixture/source text and must not be published.

For Main retain the returned tokens, original identities, candidate tree, manifest and check JSON. Main independently reviews the patch/selected scope, validates the token just before any separately authorized integration, rechecks publication paths and full-app validation needs, and refuses stale identities rather than overwriting colleagues' changes. There is no automatic source integration, rollback, commit, scan ingestion or report-status elevation. Report disposition remains prepared, verificationRunId stays null. Immutable-candidate scan ingestion is still unsupported; existing mutable-tree scans cannot establish fixed-verified code provenance.

## Reproducible isolated check

From security-dashboard, with an already validated owner-only disk-backed temporary root (see RUNBOOK.md), copy only the helper, its existing artifact dependency and fixture suite to a fresh non-served directory; run checks **there**:

    candidate=$(mktemp -d "$HOME/.cache/afp-security-tmp/candidate-api-XXXXXX")
    mkdir -m 700 "$candidate/src" "$candidate/test"
    cp src/candidate.mjs src/artifacts.mjs "$candidate/src/"
    cp test/candidate.test.mjs "$candidate/test/"
    cd "$candidate"
    node --check src/candidate.mjs
    node --test test/candidate.test.mjs

Fixtures are isolated owner-only directories under the current HOME, not actual served paths; tests remove only their own fixtures. Git index setup and a FIFO are fixture-only (no commits). Real restricted Node tests exercise success, deliberate assertion failure, denied original-file write, incomplete application copy, empty/skipped/todo/over-budget/subprocess rejection; tests also cover source/candidate/manifest/proof identity drift, symlinks, hardlinks, special paths, copy budgets, a new privately staged red→green regression, a tree swap during real test completion that writes no new proof, mandatory regression execution, mixed empty/nonempty regressions, a real-window storage-ancestor chmod, and a safe-mode ancestor replacement that both abort with no proof. No application scan, live repair, scheduler/config/service changes, restart, install, integration or deployment is part of this check.
