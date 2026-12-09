# HSG Battle Arena — full master

The six approved5sec projects are immutable source references. This isolated master implements explicit longer pacing approval,50sec/1080p30.

- `renders/hsg_battle_arena_promo_master.mp4`: full-quality delivery.
- `renders/hsg_battle_arena_promo_discord.mp4`:1080p30 low-bitrate attachment under10MB; full-quality master retained.
- `timing-manifest.json`: exact frames, source ranges, speech placements, text hold windows.
- `REVIEW.md`: measured proof and honest inspection limitations.
- `evidence/final-contact-sheet.jpg`: extracted encoded deliverable frames, including both sides of every section seam.

Rerender locally: `bash scripts/render_heroes.sh` is resumable for216nativePNGframes; `bash scripts/finish.sh` builds stems/cut ranges, checks and renders. Python dependencies use preexisting `../tools/python`; local Blender,FFmpeg and pinned HyperFrames0.9.33. `sh scripts/hf.sh check --json`, `python3 scripts/check_timing.py`, `python3 scripts/check_coverage.py`, `PYTHONPATH=../tools/python python3 scripts/verify_master.py`, `python3 scripts/verify_endcard.py`. Wrapper asserts cachedCLIversion0.9.33 before any operation; restore via exact project scripts if cache changes, never silently use npx latest. No runtime network assets.

Editable in the HyperFrames desktop app by opening this master project. Managed preview is explicitly stopped after render; reopen with `sh scripts/hf.sh preview --background`.
