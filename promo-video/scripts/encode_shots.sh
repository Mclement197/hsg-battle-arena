#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
FF="$PWD/tools/root/usr/bin/ffmpeg"
for id in luca free-rider tryhard assessie trischli teacher; do
 count=$(find "assets/renders/$id" -maxdepth 1 -name '*.png' | wc -l)
 test "$count" -eq 15
 "$FF" -hide_banner -loglevel error -y -framerate 30 -start_number 1 -i "assets/renders/$id/%04d.png" -frames:v 15 -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart "assets/$id.mp4"
done
test "$(find assets/renders/lineup -maxdepth 1 -name '*.png' | wc -l)" -eq 33
"$FF" -hide_banner -loglevel error -y -framerate 30 -start_number 1 -i "assets/renders/lineup/%04d.png" -vf 'tpad=stop_mode=clone:stop_duration=0.4' -frames:v 45 -c:v libx264 -crf 16 -preset medium -pix_fmt yuv420p -movflags +faststart assets/lineup.mp4
