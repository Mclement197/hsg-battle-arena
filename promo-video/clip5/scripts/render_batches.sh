#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
for start in 0 10 20 30 40 50 60 70; do
 blender -b ../../game/art/characters/v2/hsg-characters-v2.blend -t 8 --python-exit-code 1 -P scripts/render_native.py -- --batch "$start" > "evidence/native-batch-$start.log" 2>&1
 echo "Completed native batch $start"
done
../tools/root/usr/bin/ffmpeg -v error -y -framerate 30 -start_number 0 -i assets/renders/%04d.png -frames:v 75 -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart assets/native-faceoff.mp4
