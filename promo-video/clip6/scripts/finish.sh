#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
export PATH="$PWD/../tools/root/usr/bin:$PATH"
export PYTHONPATH="$PWD/../tools/python"
hf(){ npx --yes hyperframes@0.9.29 "$@"; }
hf check --json --snapshots > evidence/check.json 2>&1
hf snapshot --review > evidence/snapshot-review.log 2>&1
trap 'hf preview --stop >> evidence/preview.log 2>&1 || true' EXIT
hf preview --background > evidence/preview.log 2>&1
hf preview --status >> evidence/preview.log 2>&1
hf render --fps 30 --quality looks --workers 2 --output renders/06_your_campus_your_battle-review-draft.mp4 > evidence/hyperframes-render.log 2>&1
hf preview --stop >> evidence/preview.log 2>&1
python3 scripts/verify_artifact.py > evidence/artifact-verification.stdout
ffmpeg -hide_banner -nostats -i renders/06_your_campus_your_battle-review-draft.mp4 -af ebur128=peak=true -f null - > evidence/loudness.log 2>&1
