# Dawnward — named six-second lineup
Independent editable HyperFrames revision. Open this directory in the HyperFrames desktop app; all original projects/renders/source remain retained.

- Primary matching lineup: **9.200000–15.200000 s**, exactly 180 frames / six seconds total, not six extra seconds.
- Full runtime: **53.533333 s**, 1606 frames, 1920×1080 / 30 fps.
- Stable endcard: **49.033333–53.533333 s**, original 4.5-second hold.
- Full-quality file: `renders/hsg_battle_arena_promo_dawnward_lineup6_master.mp4`.
- Discord file: `renders/hsg_battle_arena_promo_dawnward_lineup6_discord.mp4` (under 10 MB).
- Editable source: index.html, compositions/roster.html, compositions/payoff.html, timing-manifest.json, scripts/build_revision.py. Unchanged scene source copies stay editable too.
- Evidence: evidence/verification.json, check-final-full.json, check-final-focused.json, native-mesh-bounds.json, final-contact-sheet.jpg and final-frames/.

From promo-video/:

	export PYTHONPATH=tools/python
	python3 master/revisions/dawnward-lineup6-20261201/scripts/build_revision.py
	sh master/scripts/hf.sh check revisions/dawnward-lineup6-20261201 --json --samples 25
	sh master/scripts/hf.sh render revisions/dawnward-lineup6-20261201 --fps 30 --quality delivery --workers 2 --output revisions/dawnward-lineup6-20261201/renders/picture-render.mp4
	sh master/revisions/dawnward-lineup6-20261201/scripts/export.sh

The build script reuses the original native lineup at 1× for 33 frames then holds its final pose, source roster display names/placement metadata, existing VO and exact SFX samples. The longer supplied Dawnward excerpt is continuous/native speed, sidechained against the six unchanged VO stems; old music is archival only and never referenced. Export remuxes an independently authored lossless stem sum, avoiding mono downmix attenuation or duplicate voice tracks.

No paid calls, external uploads or installs. Cached HyperFrames 0.9.33 is asserted by the original wrapper; local FFmpeg and existing Python packages are reused. Do not run master/scripts/finish.sh: it regenerates the superseded old score.

Reference attachment was visually inspected. Project frame inspection is blocked by the media-path policy; no workaround or aesthetic sign-off. Audio measured, not auditioned. See REVIEW.md for actual test results and limitations.
