# Clip 1 production only

BRIEF.md is authoritative; SPEC.md maps shots; ASSET-LEDGER.md records provenance. Only this folder is authored. Clips 2–6 remain locked.

## Reproduction
Dependencies live under tools/, using normal Ubuntu package downloads and PyPI. No global install, sudo, proxy/auth/TLS changes.

```sh
blender -b ../game/art/characters/v2/hsg-characters-v2.blend -t 8 -P scripts/render_shots.py -- --eevee
sh scripts/encode_shots.sh
PYTHONPATH="$PWD/tools/python" python3 scripts/compose_audio.py
PATH="$PWD/tools/root/usr/bin:$PATH" npx hyperframes check --json
PATH="$PWD/tools/root/usr/bin:$PATH" npx hyperframes snapshot --review
PATH="$PWD/tools/root/usr/bin:$PATH" npx hyperframes preview --background
PATH="$PWD/tools/root/usr/bin:$PATH" npx hyperframes render --fps 30 --quality looks --workers 2 --output renders/clip1-review-draft.mp4
python3 scripts/verify_artifact.py
npx hyperframes preview --stop
```

Voice: `PYTHONPATH="$PWD/tools/python" npx hyperframes tts "Six fighters. Zero chill." --voice am_michael --speed 1.1 --output assets/announcer.wav --json`.

The HyperFrames desktop app can edit timing/type. Preview is stopped after render to leave no unmanaged service. Review status is recorded in REVIEW.md; never claim a finished cinematic pass if tool-policy restrictions prevented visual inspection or audio audition.
