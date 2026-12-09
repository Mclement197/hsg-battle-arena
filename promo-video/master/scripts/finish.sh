#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="$PWD/../tools/root/usr/bin:$PATH"
export PYTHONPATH="$PWD/../tools/python"
python3 scripts/compose_audio.py
python3 scripts/build_master.py > evidence/build-delivery.log 2>&1
python3 scripts/check_timing.py > evidence/timing-delivery.stdout
sh scripts/hf.sh check --json --snapshots --samples 25 > evidence/check.json 2>&1
sh scripts/hf.sh timeline --json > evidence/timeline.json 2>&1
sh scripts/hf.sh snapshot --review > evidence/snapshot-review.log 2>&1
trap 'sh scripts/hf.sh preview --stop >> evidence/preview.log 2>&1 || true' EXIT
sh scripts/hf.sh preview --background > evidence/preview.log 2>&1
sh scripts/hf.sh preview --status >> evidence/preview.log 2>&1
sh scripts/hf.sh usage --json > evidence/usage-before-render.json 2>&1
sh scripts/hf.sh render --fps 30 --quality delivery --workers 2 --output renders/hsg_battle_arena_promo_master.mp4 > evidence/hyperframes-render.log 2>&1
sh scripts/hf.sh preview --stop >> evidence/preview.log 2>&1
python3 scripts/verify_master.py > evidence/artifact-verification.stdout
ffmpeg -hide_banner -nostats -i renders/hsg_battle_arena_promo_master.mp4 -af ebur128=peak=true -f null - > evidence/loudness.log 2>&1
ffmpeg -v error -y -i renders/hsg_battle_arena_promo_master.mp4 -c:v libx264 -preset medium -b:v 1100k -maxrate 1250k -bufsize 2500k -pix_fmt yuv420p -r 30 -c:a aac -b:a 96k -movflags +faststart renders/hsg_battle_arena_promo_discord.mp4
ffprobe -v error -count_frames -show_streams -show_format -of json renders/hsg_battle_arena_promo_discord.mp4 > evidence/discord-probe.json
