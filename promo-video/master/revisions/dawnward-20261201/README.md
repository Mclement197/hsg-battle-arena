# Dawnward soundtrack revision — 2026-12-01

User-supplied music replaces the old score completely. This is an independent editable HyperFrames project: open this directory in the HyperFrames desktop app. All approved picture, scene timing, six native-speed voice lines, and SFX placements/gains are retained. The original master directory entry, renders and source stems are not overwritten.

The supplied MP3 is retained byte-identical under assets/audio-revisions/dawnward-20261201/. Music is preprocessed into music-carved.wav; the project references that new bed only, alongside the six original voice files and two original SFX stems. Unused old score files are archival assets, never mounted. The baked music stem makes offline editor preview and mix reproducible without an effects plugin or external provider.

From the original master directory:

`PYTHONPATH=../tools/python python3 scripts/remix_dawnward.py`

`PYTHONPATH=../tools/python python3 scripts/verify_dawnward.py`

`sh scripts/hf.sh check revisions/dawnward-20261201 --json --samples 9 --snapshots`

Do not run the original scripts/finish.sh for this revision: that regenerates the old score. The remix script copies editable sources/media here (unused native PNG intermediates excluded), and stream-copies the corresponding approved master/Discord picture to the two Dawnward render outputs. No visual rerender or additional lossy picture encoding is needed.

See REVIEW.md and ../../evidence/dawnward-20261201/verification.json for measured results and limitations.
