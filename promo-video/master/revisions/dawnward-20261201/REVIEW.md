# Audio-only revision review

## Source and excerpt
User-supplied Dawnward: Stand at the Pass MP3, 961,305 bytes, stereo 44.1 kHz/128 kbps, container duration 60.026689 s. SHA256 fdc3662d75cc97ac1c254ac46cf98605b0527b202fca935d91c6615c580bc80b. Original copied unchanged into authorized local revision assets; no external media upload or generation.

Measured source: integrated -20.4 LUFS, true peak -2.7 dBFS. At -45 dBFS/150 ms silence detection there is no leading silence; trailing silence begins 55.839955 s. Select native decoded 0–50 s, the requested beginning preference, safely before trailing silence. No looping or speed/pitch change. Fade in 0–0.25 s; fade out 47.8–49.85 s; 150 ms clean ending inside the 50 s picture.

## Mix
Original six dry VO stems used once, at 9, 12.2, 20.6, 28.7, 37.2, 44.5 s, native speed/unity gain. Mono is duplicated at unity to stereo, not attenuated by FFmpeg's default mono-to-stereo conversion. Original action and transition effects remain at authored gain 0.6 and original timing. No filter or master limiter changes the voice; no clipping/headroom correction was needed.

Reuse established local offline spectral-carve + actual all-six-voice sidechain workflow. Bed gain 0.75; EQ -3 dB at 1 kHz and -4 dB at 2.5 kHz; threshold 0.018, ratio 4:1, attack 25 ms, release 300 ms. Canonical carve helper needs unavailable @hyperframes/core; no installation or scope expansion. Offline fallback is documented, not claimed identical to canonical adaptive spectral automation. Measured music ducking is 4.59–9.72 dB through all six voice windows; original narration remains 4.29–12.26 dB over the bed in RMS windows. Only supplied music, original VO and original SFX enter the sum. Null residual -88.44 dBFS proves expected exact stem reconstruction within PCM quantization; old-score residual coefficient -1.35e-7, not old music underneath.

## Picture and delivery
Full master and Discord picture streams are stream-copied from their respective approved originals. Packet hashes match exactly, both 1920×1080/30 fps, 1500 frames, precisely 50.000 s. No visual rerender, retiming, cropping or picture recompression. Original 464 master files (including original delivered renders, source stems, index, timing manifest, notes) hash-identical after this revision. Original frozen six projects untouched.

New full master: renders/hsg_battle_arena_promo_dawnward_master.mp4, 53,364,383 bytes. New Discord: renders/hsg_battle_arena_promo_dawnward_discord.mp4, 6,505,477 bytes (under 10 MB). Both have one H.264 picture stream and one AAC stereo/48 kHz stream. Audio, video and container durations all exactly 50 s. AAC decode returns 256 padding samples after the scheduled 2,400,000, all silent; no content overflow/truncation.

Full master integrated -22.5 LUFS, true peak -2.1 dBFS; Discord -22.6 LUFS/-2.2 dBFS. Zero clipped samples in both; final 25 ms silent. AAC-to-lossless mix correlations 0.99991 and 0.99820.

## Checks and limitations
- remix_dawnward.py completed, followed by verify_dawnward.py PASS. Detailed input analysis, probes, null tests, all-six ducking measurements, video identity hashes, loudness and source-preservation report are in ../../evidence/dawnward-20261201/.
- Pinned HyperFrames 0.9.33 full check of the independent revision: PASS, zero errors/warnings; 9 layout samples, 16/16 contrast, 400 craft samples, audio checks. Motion subsystem disabled, not claimed an independent motion review. Snapshots retained.
- Initial symlinked composition revision made the old bundler skip compositions: that result is NOT accepted as validation. Replaced symlinks with actual self-contained file copies and reran successfully; final report is hyperframes-check-final.json.
- Initial sidechain check caught old guide's different resampler. Rebuilt a revision-only reference directly from unchanged VO files. Excerpt resampling is before trimming to avoid resampler-edge artifacts.
- Audio measured, NOT auditioned: no listening tool available. Visual review tool denied the project media path; no access-policy bypass attempted. No new aesthetic/semantic sign-off claimed. Bit-identical video-stream proof is the objective preservation check.
- No paid services, game sound changes, commits, pushes, deployment or gateway changes. No unrelated edits.
