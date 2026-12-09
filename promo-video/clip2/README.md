# Clip2 — PvE Take on the Bot

Only Clip2. Root project remains approved Clip1. Current clip is a cinematic reconstruction of verified legal Bot exchanges, not gameplay capture. No Clips3–6/master.

## Reproduce
From promo-video:
```sh
node clip2/scripts/verify_mechanics.mjs
PYTHONPATH="$PWD/tools/python" python3 clip2/scripts/compose_audio.py
python3 clip2/scripts/build_composition.py
blender -b ../game/art/characters/v2/hsg-characters-v2.blend -t3 --python-exit-code 1 -P clip2/scripts/verify_geometry.py
sh clip2/scripts/produce.sh
```
Local Kokoro already generated exact script in assets/announcer.wav, voice am_michael speed1.1. Existing encoder/tools reused, no repeat installs.

HyperFrames desktop app can edit timeline/type by opening this clip2 project; preview is started for render then stopped to leave no service. Soundtrack raw/carved/voice/action/transition stems in assets; attribution ASSET-LEDGER.md; checks and contact sheet evidence/. Review state REVIEW.md.

Audio carve deviation: canonical helper cannot resolve @hyperframes/core/audio-carve in this existing project (evidence/canonical-carve.log). User prohibited repeat installs; retained offline FFmpeg spectral EQ + actual-voice sidechain carve in separate editable stem. This is not claimed to be canonical adaptive per-band HyperFrames carve.
