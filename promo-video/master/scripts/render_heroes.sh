#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
for id in luca free-rider tryhard assessie trischli teacher; do
 blender -b ../../game/art/characters/v2/hsg-characters-v2.blend -t 8 --python-exit-code 1 -P scripts/render_heroes.py -- --eevee --only "$id" > "evidence/hero-$id.log" 2>&1
 ../tools/root/usr/bin/ffmpeg -v error -y -framerate 30 -start_number 1 -i "assets/renders/$id/%04d.png" -frames:v 36 -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p "assets/hero-$id.mp4"
 echo "Completed $id native 36frames"
done
