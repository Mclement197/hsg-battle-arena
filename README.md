# HSG Battle Arena

A browser-based, turn-based classroom battle game inspired by Pokémon and themed around student life at the University of St. Gallen (HSG). Two audience teams vote from their phones to control original fighters on the projector.

## Project documents

- [Project proposal](docs/project-proposal.md) — the group’s proposed experience, features, and gameplay.
- [Repository rules](AGENTS.md) — working agreements for contributors and coding assistants.
- [Development workflow](docs/development-workflow.md) — project organization, scoped assignments, review, and integration.

## Current status

The first game implementation is available under `game/`: a Node authoritative HTTP/SSE backend and browser presenter/student UI. The dedicated user service `afp-game.service` is enabled and running on `127.0.0.1:18892`; local multiplayer, SSE and a real 15-second turn were verified. The game is live at https://afp.mclement.ch/game/ through the existing Cloudflare tunnel. Public HTML/assets, QR, host plus two students, vote replacement, SSE and a real 15-second turn were verified. See [deployment status and evidence](docs/game-deployment.md). `usage-dashboard/` is separate dashboard work and is not part of the game.

## Local development

Requires Node 22 or newer and npm.

```sh
cd game
npm ci
npm test
npm start
```

Open http://127.0.0.1:3210/game/ . No build step or paid service is required. See [game setup](game/README.md), [HTTP/SSE contract](game/API.md), and [architecture/security boundaries](docs/game-architecture.md) for configuration, limits and the optional trusted Cloudflare connector mode.

## Group

Mathis Clement, Lara Mileto, Noam Méndez, Nolan Naeser, Kay Wullschleger, Philippe Verdeja.
