# Clip 1 — rendered review draft, not an aesthetic sign-off

## Artifact
`renders/clip1-review-draft.mp4` — 3,736,966 bytes, 1920×1080 H.264/AAC, exactly 150 decoded frames at 30/1 fps and 5.000 seconds. SHA-256: `705d9cd00661a89e18c3a30d374e5a3e28dcd8a50762830f914467778d2e138c`.

## Creative calls
Original source six-character geometry and native special actions, perspective dolly hero shots, warm key/cyan fill/green rim, charcoal contact stage. Opening/IDs/payoff/chalk wipe remain editable HyperFrames sub-compositions. Original synthesized 144 BPM score and SFX, local Kokoro four-word voice. No later clips, stock characters, paid media, reference imitation, or game-audio edits.

## Actual verification
- `hyperframes check --json`: OK; zero lint, runtime, layout, contrast, or audio errors. Layout inspected nine times; contrast 4/4 pass. Motion audit is disabled in this CLI result, so this is not an independent motion-craft sign-off.
- Four craft warnings retained because the user explicitly fixed the timeline: CLASS IS OVER and LUCA DI GRAZIA hold .5s; final two lines hold 1.1s, below generic reading/closing floors. No duration extension silently made.
- Native Blender rendered 15 unique PNGs for each of six hero shots and 33 for lineup; all 123 hashes unique within each shot. Camera and rig action both advance. 12 additional frames hold the last lineup image behind the outgoing wipe only.
- `snapshot --review`: 49 images plus beat, eight seam, and phone contact sheets generated in `.hyperframes/artifacts/snapshots/b474e4b8-86b8-4762-9d9d-709403774629/`.
- Final MP4 decoded/extracted at frames 0,22,37,52,67,82,97,117,149; objective RGB inspection confirms varied/non-flat hero and lineup frames and 100% chalk-color final coverage. `evidence/final-contact-sheet.jpg` and `evidence/final-frames/` are from the actual encoded deliverable.
- FFprobe verifier passed exact dimensions, frame count, fps, duration and codecs. Source .blend hash unchanged.
- Audio measured, NOT heard: -19.6 LUFS integrated, -2.5 dBTP, no clipped samples, no detected silence. Voice source duration 1.813333s placed at 3.05s. Music phase zero at sample zero; exact 144 BPM synthesis. Final mix has both voice and bed.
- Render: beginframe capture, hardware Intel Arc GPU, 15.8s HyperFrames render; local Blender production completed first. Preview is stopped; no render task remains.

## Open review blocker
The image inspection tool refuses this project path as outside its allowed media directories; browser navigation to the local preview was policy-blocked, and file:// unsupported. The read-image tool returned only a marker in this Code Mode session. No access restrictions were bypassed or images copied outside the authorized write scope. Therefore I cannot honestly claim to have visually inspected faces, framing, seams, or phone legibility, and cannot endorse this as a finished cinematic pass. The artifact is a clearly named **review draft with audio**, not a silent draft or a placeholder. Coordinator/human must inspect the attached MP4/contact sheet and audition audio before calling it final. The fast name reads are the known weakest timing decision; preserve the requested duration unless the user changes it.
