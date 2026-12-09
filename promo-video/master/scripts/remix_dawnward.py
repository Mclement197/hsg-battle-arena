"""Audio-only revision; never rerender/retime or overwrite the approved picture.
Run: PYTHONPATH=../tools/python python3 scripts/remix_dawnward.py
Optional attachment path argument; default is the byte-identical locally adopted file.
"""
from pathlib import Path
import sys, json, subprocess, hashlib, shutil, wave
import numpy as np
P=Path(__file__).resolve().parents[1]
FF=str(P.parent/'tools/root/usr/bin/ffmpeg'); FP=str(P.parent/'tools/root/usr/bin/ffprobe')
A=P/'assets/audio-revisions/dawnward-20261201'; E=P/'evidence/dawnward-20261201'
A.mkdir(parents=True,exist_ok=True); E.mkdir(parents=True,exist_ok=True)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def run(args):
 r=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
 return r
source=A/'Dawnward-Stand-at-the-Pass-original.mp3'
if len(sys.argv)>1:
 incoming=Path(sys.argv[1]); assert incoming.is_file()
 if source.exists(): assert sha(source)==sha(incoming)
 else: shutil.copyfile(incoming,source)
assert source.is_file(), 'Pass the attachment path on first run'
baseline=E/'source-baseline.json'
if not baseline.exists():
 files=[p for p in P.rglob('*') if p.is_file() and '.hyperframes' not in p.parts and 'dawnward-20261201' not in p.parts and 'dawnward' not in p.name.lower()]
 baseline.write_text(json.dumps({str(p.relative_to(P)):sha(p) for p in files},indent=2))
(E/'input-probe.json').write_bytes(run([FP,'-v','error','-show_format','-show_streams','-of','json',str(source)]).stdout)
analysis=run([FF,'-hide_banner','-nostats','-i',str(source),'-af','silencedetect=noise=-45dB:d=0.15,ebur128=peak=true','-f','null','-'])
(E/'input-analysis.log').write_bytes(analysis.stderr)
# Native-speed decoded 0..50s. No loop, tempo modification, old-score input or source overwrite.
raw=A/'music-excerpt.wav'
run([FF,'-v','error','-y','-i',str(source),'-af','aresample=48000,atrim=start=0:end=50,asetpts=PTS-STARTPTS,apad=whole_dur=50,atrim=duration=50','-ac','2','-c:a','pcm_s24le',str(raw)])
# Reuse the established offline spectral-carve/sidechain workflow; canonical helper
# requires an unavailable @hyperframes/core dependency. No installs/network needed.
# The voice itself is NOT filtered, compressed, retimed, faded or normalized.
carved=A/'music-carved.wav'
graph='[0:a]equalizer=f=1000:t=q:w=1:g=-3,equalizer=f=2500:t=q:w=1:g=-4,volume=0.75,afade=t=in:st=0:d=0.25,afade=t=out:st=47.8:d=2.05[m];[m][1:a]sidechaincompress=threshold=0.018:ratio=4:attack=25:release=300:makeup=1:mix=1,apad=whole_dur=50,atrim=duration=50[out]'
# Use exact authored VO clip timing, not an inference from the old mixed MP4.
manifest=json.loads((P/'timing-manifest.json').read_text()); n=2400000
voice=np.zeros((n,2),dtype=np.float64)
for v in manifest['voice']:
 b=run([FF,'-v','error','-i',str(P/f"assets/vo-{v['id']}.wav"),'-af','pan=stereo|c0=c0|c1=c0','-ar','48000','-f','f32le','-']).stdout
 a=np.frombuffer(b,'<f4').reshape(-1,2); start=round(v['start']*48000)
 assert abs(len(a)/48000-v['duration'])<1/48000
 voice[start:start+len(a)]+=a
# Rebuild the sidechain reference from the exact retained VO decode, not the old
# guide's linear-interpolation resampler. Never alter the original guide/stems.
reference=A/'narration-reference.wav'
with wave.open(str(reference),'wb') as w:
 w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000)
 w.writeframes(np.rint(voice*32767).astype('<i2').tobytes())
run([FF,'-v','error','-y','-i',str(raw),'-i',str(reference),'-filter_complex',graph,'-map','[out]','-c:a','pcm_s24le',str(carved)])
# Lossless intermediate mix; the old master audio is never mapped or decoded.
inputs=[carved,P/'assets/action-effects.wav',P/'assets/transition-effects.wav']
mix=voice.copy(); parts=[]
for f,g in zip(inputs,[1,.6,.6]):
 b=run([FF,'-v','error','-i',str(f),'-ac','2','-ar','48000','-f','f32le','-']).stdout
 a=np.frombuffer(b,'<f4').reshape(-1,2); assert len(a)==n
 mix+=a*g; parts.append({'path':str(f.relative_to(P)),'gain':g,'sha256':sha(f)})
peak=float(np.abs(mix).max()); assert peak<10**(-1.5/20), f'Headroom check failed: {peak}'
fullmix=A/'full-mix.wav'
with wave.open(str(fullmix),'wb') as w:
 w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000)
 w.writeframes(np.rint(mix*32767).astype('<i2').tobytes())
# Separate editable entry: change ONLY the bed reference/gain. All picture/VO/SFX tags unchanged.
html=(P/'index.html').read_text()
old='id="music-carved" src="assets/music-carved.wav" data-start="0" data-duration="50" data-volume="0.72"'
new='id="music-carved" src="assets/audio-revisions/dawnward-20261201/music-carved.wav" data-start="0" data-duration="50" data-volume="1"'
assert html.count(old)==1
revision=P/'revisions/dawnward-20261201'
revision.mkdir(parents=True,exist_ok=True)
(revision/'index.html').write_text(html.replace(old,new))
# The pinned bundler does not traverse symlinked composition directories.
# Copy actual editable sources/media, excluding unused native PNG intermediates.
for name in ['assets','compositions']:
 target=revision/name
 if target.is_symlink(): target.unlink()
 shutil.copytree(P/name,target,dirs_exist_ok=True,ignore=shutil.ignore_patterns('renders'))
(revision/'hyperframes.json').write_bytes((P/'hyperframes.json').read_bytes())
revision_manifest=dict(manifest)
revision_manifest['originalPictureGrid']={'bpm':revision_manifest.pop('bpm'),'beats':revision_manifest.pop('beats')}
revision_manifest['musicRevision']={'source':'Dawnward-Stand-at-the-Pass-original.mp3','excerptSeconds':[0,50],'speed':1,'loops':0,'note':'Picture/grid unchanged; supplied soundtrack is not claimed to be 144 BPM.'}
(revision/'timing-manifest.json').write_text(json.dumps(revision_manifest,indent=2))
outputs=[]
for kind,video,bitrate in [('master','hsg_battle_arena_promo_master.mp4','320k'),('discord','hsg_battle_arena_promo_discord.mp4','128k')]:
 out=P/f'renders/hsg_battle_arena_promo_dawnward_{kind}.mp4'
 run([FF,'-v','error','-y','-i',str(P/'renders'/video),'-i',str(fullmix),'-map','0:v:0','-map','1:a:0','-c:v','copy','-c:a','aac','-b:a',bitrate,'-t','50','-movflags','+faststart',str(out)])
 outputs.append({'path':str(out),'bytes':out.stat().st_size,'sha256':sha(out)})
report={'source':str(source),'sourceSHA256':sha(source),'excerptDecodedSeconds':[0,50],'speed':1,'loops':0,'fadeIn':[0,.25],'fadeOut':[47.8,49.85],'finalSilenceSeconds':.15,'voiceStarts':[v['start'] for v in manifest['voice']],'voiceSpeed':1,'voiceGain':1,'sfxGain':.6,'musicPreDuckGain':.75,'spectralCarveDB':{'1000Hz':-3,'2500Hz':-4},'sidechain':{'threshold':.018,'ratio':4,'attackMs':25,'releaseMs':300,'source':'exact native-speed all-six-voice decode; revision narration-reference.wav'},'filterGraph':graph,'mixInputs':parts,'preEncodePeakDBFS':20*np.log10(peak),'limiterNeeded':False,'oldMixedAudioMapped':False,'picture':'stream copied from corresponding approved master/Discord original','outputs':outputs,'audition':'Measured, not auditioned: no audio listening tool available.'}
(E/'mix-report.json').write_text(json.dumps(report,indent=2)); print(json.dumps(report,indent=2))
