# Architecture publication

The existing supervised origin serves this checkout under /graphs/. This integration does not install or change a service, tunnel, proxy, scheduler or Gateway. After source verification, restart only the existing afp-graphs.service with systemctl --user restart afp-graphs.service. The service preloads the UI and JavaScript modules, then builds all six SVG/editable diagrams in memory. npm run generate is optional and writes ignored offline artifacts.

Run node deploy/verify.mjs for read-only public six-view, mode, explanation, artifact and security-route verification. VERIFY_ORIGIN optionally selects the origin. The browser matrix is separately available in verify-graphs.mjs; see the main README for portable environment options.

Before publication, preserve exact source hashes and copies outside Git. Rollback only the changed runtime files after verifying they still match this release, then restart only graphs. Preserve unrelated dirty source and infrastructure files; do not reset the checkout or restart other services.
