#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$PWD/../tools/root/usr/bin:$PATH"
export PYTHONPATH="$PWD/../tools/python"
blender -b ../../game/art/characters/v2/hsg-characters-v2.blend -t 8 --python-exit-code 1 -P scripts/render_clip2.py > evidence/blender-render.log 2>&1
ffmpeg -hide_banner -loglevel error -y -framerate 30 -start_number 0 -i assets/renders/%04d.png -frames:v 150 -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart assets/library-battle.mp4
npx hyperframes check --json > evidence/check.json 2>&1
npx hyperframes snapshot --review > evidence/snapshot-review.log 2>&1
trap 'npx hyperframes preview --stop >> evidence/preview.log 2>&1 || true' EXIT
npx hyperframes preview --background > evidence/preview.log 2>&1
npx hyperframes preview --status >> evidence/preview.log 2>&1
npx hyperframes render --fps 30 --quality looks --workers 2 --output renders/02_pve_take_on_the_bot-review-draft.mp4 > evidence/hyperframes-render.log 2>&1
npx hyperframes preview --stop >> evidence/preview.log 2>&1
python3 scripts/verify_artifact.py > evidence/artifact-verification.stdout
ffmpeg -hide_banner -nostats -i renders/02_pve_take_on_the_bot-review-draft.mp4 -af ebur128=peak=true -f null - > evidence/loudness.log 2>&1
npx hyperframes audio ./renders/02_pve_take_on_the_bot-review-draft.mp4 --only loudness,silence,envelope --quality fast --json > evidence/final-audio.json 2>&1
