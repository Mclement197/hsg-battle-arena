# Continuous integration

The workflow in `.github/workflows/ci.yml` runs on pushes to `main` and all pull requests. It checks only the tracked `game/` application, which is the independently installable product documented by the root README; local dashboard directories are not a CI dependency.

Checks: locked `npm ci`, npm audit (fail on high or critical advisories), syntax checks across every source JS/MJS file, ESLint 10.14.0 static rules for unreachable code, debugger statements, constant conditions, and duplicate keys, the existing Node test suite with Node’s built-in coverage summary, and Gitleaks secret scanning. Coverage is reported in the test log, not uploaded or gated to a threshold because no baseline threshold is established. Node tests receive a 5-minute per-test timeout to accommodate the suite under coverage instrumentation.

Actions are pinned to full commit SHAs: checkout `11bd71901bbe5b1630ceea73d27597364c9af683`; setup-node `49933ea5288caeca8642d1e84afbd3f7d6820020`; and Gitleaks `ff98106e4c7b2bc287b24eaf42907196329070c7` (upstream v2.3.9). The workflow grants read-only contents permission and uses ordinary `pull_request`; it does not expose repository secrets or execute PR code with write privileges.
