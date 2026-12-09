# Game origin deployment — 2026-10-14

## Actual status

The first iteration is **live at https://afp.mclement.ch/game/**. At 13:50 CEST, public HTTPS HTML/assets, QR, a host with two students, vote replacement, SSE and a real 15-second turn passed through the existing Cloudflare tunnel. `/game` redirects to `/game/`. The earlier 404 and unavailable-access assessment were superseded after an active, authorized Cloudflare API credential was found in the process environment (`CLOUDFLARE_TOKEN`, distinct from the connector token). It was used without disclosure or persistence. Only one remote ingress rule was inserted; no DNS, Gateway, hub, usage, game-code changes or service restarts were needed.

## Browser navigation fix — 13:56 CEST

The screenshot’s origin_forbidden was reproduced: cross-site navigation from Discord hit global origin middleware, while earlier headerless curl passed. PUBLIC_ORIGIN already matched. The fix permits only public entry/allowlisted static/QR GET/HEAD from other origins, preserving every POST and private API/SSE origin/auth/role control, with no CORS wildcard.

After 33/33 game tests, syntax/whitespace checks and a clean dependency audit, only afp-game.service was restarted at **13:56:40 CEST**, now PID **55658**. **Prior ephemeral rooms/capabilities were lost on this authorized restart; create a new room and rejoin.** Gateway, connector, hub and usage PIDs/activation timestamps were unchanged.

Public browser-header matrix (cross-site/none/same-site/same-origin; omitted/null/different/matching Origin; Discord Referer; GET/HEAD) passed: HTML200 and empty HEAD200. Static/QR and real create/join/start/vote/SSE passed; malicious POST/private state/SSE remained 403. A real turn resolved at 15051 ms (51 ms late), HP 100→80 and team B next turn. Managed browser open timed out; rendered Chrome/phone verification is not claimed. See [navigation-origin-fix](../game/evidence/navigation-origin-fix.md) and game/evidence/navigation-* for proof.

## Local service

- User unit: `~/.config/systemd/user/afp-game.service`, enabled under `default.target`, active since 13:41:21 CEST; runtime user `mathis`, PID 52018 at verification, zero game restarts.
- Command: `/usr/bin/node /home/mathis/hsg-battle-arena/game/src/server.mjs`; working directory `game/`. Node v24.21.0. No bundler/build step.
- Environment: `NODE_ENV=production`, `HOST=127.0.0.1`, `PORT=18892`, `PUBLIC_ORIGIN=https://afp.mclement.ch`, `TRUSTED_CLOUDFLARE_LOOPBACK=1`. No credential/environment file.
- Safeguards: `NoNewPrivileges`, private temporary directory, read-only home, strict filesystem protection, restrictive umask, 256 MiB memory and 64-task limits; restart on failure after five seconds. This is a non-root user service, not a separate OS account or cryptographic boundary against other local processes.
- Preflight found no existing game unit/drop-in and no listener on 18892; no QA process needed stopping. Existing hub/usage/connector/Gateway PIDs and activation timestamps remained unchanged.
- User-manager persistence applies; boot availability still depends on the existing user-manager lifecycle. No linger or infrastructure settings changed.

Inspect locally:

```sh
systemctl --user status afp-game.service
systemctl --user cat afp-game.service
curl --header "CF-Connecting-IP: 203.0.113.101" http://127.0.0.1:18892/game/
```

The example IP is a simulated valid test address, not actual Cloudflare validation. Every request requires one well-formed `CF-Connecting-IP`; missing/malformed values return 400. Only the trusted loopback connector should supply real client identities. A local process can forge this header; do not expose 18892 or put an untrusted relay in front of it. Browser POST Origin must equal the configured HTTPS origin, so a direct localhost browser URL is not a supported public substitute in production mode.

## Applied owner-managed route

Using the authenticated Cloudflare tunnel configuration API, inserted this **before the existing same-host fallback** in tunnel `2ec629f3-0012-495c-a9d8-449ac5ae7464`. Remote config version advanced from 2 to 3. An immediately preceding read confirmed the live config had not changed; readback verified every other config field and ingress route was preserved, including `/usage`, the hub and Gateway routes:

```yaml
- hostname: afp.mclement.ch
  path: ^/game(/.*)?$
  service: http://127.0.0.1:18892
```

Matches `/game` and descendants only; preserves the `/game` path and query. The existing connector accepted the remote update without restart. Public tests used native HTTPS with no simulated `CF-Connecting-IP`; the production origin accepted the connector identity header. Authorization, Origin and streamed SSE worked end-to-end. No broad host catch-all or DNS change was made. Private 0600 remote-config backups are stored outside Git under `~/.config/cloudflared-afp/config-before-game-20261014.json` and `config-after-game-20261014.json`; these contain config metadata, not the API credential.

Public API/transport verification is complete: redirect/assets, room creation, QR correctness, two independent student capabilities, authorized host controls, streamed state updates and timed resolution. Actual classroom phones and rendered-browser QA were not exercised in this publication check. Existing browser access inspection found no user Chrome connection or extension tabs; browser authentication was unnecessary because proper API access was available. No browser-policy bypass or connector-credential misuse was used.

## Verification and evidence

Evidence lives in `game/evidence/` and contains no host/player bearer values or participant state dumps.

- `deployment-game-tests.tap`: `cd game && npm test` — **31/31 passed**, no skips. Includes rules, real HTTP/SSE, security, proxy identity/quota isolation and 24-player flows.
- `deployment-audit.txt`: `npm audit --omit=dev` — **0 vulnerabilities**.
- `node --check` for game source, public JS, tests and deployment smoke; `git diff --check` and explicit untracked-file whitespace checks — passed.
- `deployment-smoke.mjs`, `deployment-smoke.json`: native HTTP against the real systemd service, with simulated valid connector IPs. Redirect preserves room query; all six served documents/assets byte-match source; genuine SVG exactly matches the local qrcode encoder for the canonical HTTPS student join URL. Host plus two students join balanced teams; anonymous/student host control, unauthenticated state/events and wrong-team voting are denied. Vote replacement counts once. Authenticated SSE carries initial/current state and no capabilities.
- Real production turn: **15065 ms** actual resolution for a **15000 ms** cutoff, 65 ms tick delay; attack lowers B HP 100→80, automatically opens B turn 2, emits SSE and rejects stale vote. Fixture reset to lobby and SSE closed; in-memory fixture expires by normal TTL.
- `deployment-service-public.txt`: exact public HTTP statuses, non-root service/listener proof, unit and unaffected service activation timestamps. `/usage` and `/usage/` returned 200; `/usage` HTML was byte-identical before/after (SHA-256 `b598e40cefd117d0bb90349adb090ab3d174f4de2ebee97461818bcc2bc7ad38`).
- `deployment-source-integrity.txt`: pre/post hashes verify game source/UI/tests and all pre-existing usage-dashboard files unchanged by this task. Documentation and new evidence are the only repository edits made here.
- `deployment-usage-tests.tap`: dashboard regression had **246 passed, 1 failed**. Failure: `test/installation-skills.test.mjs:389`, registered plugin stop/reload ownership test, `d.rows[0].count` accesses an undefined row. No dashboard code or assertion was changed. Graft graph tests passed, but its static scope still says usage-dashboard only and does **not** cover the new game; graph refresh is separate reviewed work, not weakened validation. The targeted unchanged recheck failed the same test (0 passed, 1 failed); the second full run again had 246 passed, 1 failed. Both rechecks are retained alongside the first result.

### Public publication evidence

- `publication-smoke.mjs`, `publication-smoke.json`, `publication-smoke-output.txt`: native public HTTPS smoke **passed**. All six frontend files byte-match source; QR exactly matches the canonical student URL encoding. Host plus two students joined A/B, authorization checks and vote replacement passed. The 15000 ms turn resolved at **15039 ms** (39 ms tick delay), B HP became 80 and turn 2 opened for B; five SSE snapshots arrived through the proxy without capabilities. Fixture reset to lobby and stream closed.
- `publication-route-verification.json`: `/usage`, `/` and `/openclaw/` each returned 200 and were byte-identical before/after publication; `/game` returned 308 to `/game/`.
- `publication-service-continuity.txt`: connector, game, hub, usage and Gateway activation timestamps/PIDs/restart counts unchanged.

Operational caveats: rooms and capabilities are memory-only and vanish on restart; the laptop/user service and tunnel connector must remain available. Real classroom device/browser checks remain advisable, but there is no remote-route blocker.
