# AFP Security

<!-- impeccable:product-schema 1 -->

## Platform
web

## Users
People inspecting AFP security evidence through the public read-only dashboard.

## Product Purpose
Show current assessment, confidence and freshness; let visitors filter incident reports, inspect sanitized evidence and source status, and understand scope and scoring limits.

## Capabilities and Constraints
Confirmed by the current implementation and existing requirements: GET/HEAD-only dashboard and /security/api/summary. No public scan, remediation, acknowledgement or mutation controls. Preserve all existing filtering, chart drilldowns, accessible tables, native disclosures, detailed reports, historical data, qualifiers and lifecycle semantics. Missing evidence is never a pass. Coverage is limited to security-dashboard/src, not repository-wide assurance. Private reports, snippets, secrets, paths and scheduler identities remain private. Scanners, scoring, scheduler, remediation hold, backend projection and other AFP pages are outside this visual change.

## Brand Commitments
The 2026-12-03 request continues the already-approved AFP page modernization. Inherit the established AFP homepage, usage and graph identity rather than inventing another visual world.

## Evidence on Hand
Existing README.md, API.md, REQUIREMENTS.md, DESIGN-SECURITY.md, public HTML/CSS/JavaScript and tests. Fresh baseline and approved graph screenshots exist in the parent evidence directory before/. Public summary is captured there for test use. Do not fabricate security achievements, safe-system claims, trends, dates, score improvements or new data.

## Product Principles
- Explain uncertainty alongside measurements.
- Preserve a public, read-only evidence boundary.
- Keep incident investigation quick on desktop and mobile.
- Reuse the current dependency-free UI and same-origin assets.
