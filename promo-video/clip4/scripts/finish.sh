#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$PWD/../tools/root/usr/bin:$PATH"
export PYTHONPATH="$PWD/../tools/python"
HF=/home/mathis/.npm/_npx/702923228c2ce1e6/node_modules/.bin/hyperframes
ffmpeg -v error -y -framerate 30 -start_number 0 -i assets/renders/%04d.png -frames:v 69 -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart assets/mensa-battle.mp4
"$HF" check --json > evidence/check.json 2>&1
"$HF" snapshot --review > evidence/snapshot-review.log 2>&1
trap '"$HF" preview --stop >> evidence/preview.log 2>&1 || true' EXIT
"$HF" preview --background > evidence/preview.log 2>&1
"$HF" preview --status >> evidence/preview.log 2>&1
"$HF" render --fps 30 --quality looks --workers 2 --output renders/04_three_arenas-review-draft.mp4 > evidence/hyperframes-render.log 2>&1
"$HF" preview --stop >> evidence/preview.log 2>&1
python3 scripts/verify_artifact.py > evidence/artifact-verification.stdout
ffmpeg -hide_banner -nostats -i renders/04_three_arenas-review-draft.mp4 -af ebur128=peak=true -f null - > evidence/loudness.log 2>&1
