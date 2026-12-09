# Clip6 review draft
Review artifact: `renders/06_your_campus_your_battle-review-draft.mp4`
Contact sheet: `evidence/final-contact-sheet.jpg`
Read `REVIEW.md` for measured evidence and visual-inspection limitation. Only Clip6, no master.

Local tooling already staged in parent tools directory. HyperFrames exact0.9.29 retained after latest upgrade check reported current.

```sh
export PATH="$PWD/../tools/root/usr/bin:$PATH"
export PYTHONPATH="$PWD/../tools/python"
HYPERFRAMES_PYTHON="$PWD/../tools/venv/bin/python" npx --yes hyperframes@0.9.29 tts "Your campus. Your battle. Play now." --voice am_michael --speed 1.1 --lang en-us --output assets/announcer.wav --json
python3 scripts/compose_audio.py
python3 scripts/build_composition.py
sh scripts/render_batches.sh
sh scripts/finish.sh
```
Native frame rendering resumable6-frame batches with atomic per-frame rename; source .blend never saved. Avoid deleting approved clips or their dependencies. Audio score emits only global25–30s.

Editable in the HyperFrames desktop app: reopen this isolated project with pinned `npx --yes hyperframes@0.9.29 preview --background`, and explicitly stop it when done. Delivery run opened/status-checked preview then stopped it; no server intentionally left running.
