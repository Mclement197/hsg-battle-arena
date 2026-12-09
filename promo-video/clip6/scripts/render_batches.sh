#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
for mode in library lineup; do
 for start in 0 6 12 18 24 30; do
  [ "$mode" = library ] && [ "$start" -ge 12 ] && continue
  blender -b ../../game/art/characters/v2/hsg-characters-v2.blend -t 8 --python-exit-code 1 -P scripts/render_native.py -- --mode "$mode" --batch "$start" > "evidence/$mode-batch-$start.log" 2>&1
  echo "Completed $mode batch $start"
 done
done
for mode in library lineup; do
 ../tools/root/usr/bin/ffmpeg -v error -y -framerate 30 -i assets/renders/$mode/%04d.png -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart assets/native-$mode.mp4
done
