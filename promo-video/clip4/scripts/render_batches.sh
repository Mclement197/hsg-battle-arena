#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
for start in 0 12 24 36 48 60; do
 blender -b ../../game/art/characters/v2/hsg-characters-v2.blend -t 8 --python-exit-code 1 -P scripts/render_clip4.py -- --batch "$start" > "evidence/blender-batch-$start.log" 2>&1
 echo "Completed native batch $start"
done
