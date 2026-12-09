"""Targeted reproducible integrity/stream/audio checks for the Dawnward revision."""
from pathlib import Path
import json, subprocess, hashlib, re
import numpy as np
P=Path(__file__).resolve().parents[1]; E=P/'evidence/dawnward-20261201'; A=P/'assets/audio-revisions/dawnward-20261201'
FF=str(P.parent/'tools/root/usr/bin/ffmpeg'); FP=str(P.parent/'tools/root/usr/bin/ffprobe')
def run(a): return subprocess.run(a,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def decode(p): return np.frombuffer(run([FF,'-v','error','-i',str(p),'-vn','-ac','2','-ar','48000','-f','f32le','-']).stdout,'<f4').reshape(-1,2).astype(np.float64)
def db(v): return float(20*np.log10(max(float(v),1e-12)))
def video_hash(p): return run([FF,'-v','error','-i',str(p),'-map','0:v:0','-c:v','copy','-f','hash','-hash','sha256','-']).stdout.decode().strip()
baseline=json.loads((E/'source-baseline.json').read_text()); changed=[s for s,h in baseline.items() if not(P/s).is_file() or sha(P/s)!=h]; assert not changed,changed
manifest=json.loads((P/'timing-manifest.json').read_text()); n=2400000
voice=np.zeros((n,2)); speech=np.zeros(n,dtype=bool)
for v in manifest['voice']:
 b=run([FF,'-v','error','-i',str(P/f"assets/vo-{v['id']}.wav"),'-af','pan=stereo|c0=c0|c1=c0','-ar','48000','-f','f32le','-']).stdout
 a=np.frombuffer(b,'<f4').reshape(-1,2); q=round(v['start']*48000)
 voice[q:q+len(a)]+=a; speech[q:q+len(a)]=True
music=decode(A/'music-carved.wav'); full=decode(A/'full-mix.wav')
expected=voice+music+.6*decode(P/'assets/action-effects.wav')+.6*decode(P/'assets/transition-effects.wav')
residual=full-expected; assert np.abs(residual).max()<4/32768
# Null residual proves no old bed is layered in and exact retained VO/SFX at authored gains.
old=decode(P/'assets/music-carved.wav'); old_coefficient=float(np.sum(residual*old)/np.sum(old*old)); assert abs(old_coefficient)<.0001
source=A/'Dawnward-Stand-at-the-Pass-original.mp3'; excerpt=decode(A/'music-excerpt.wav'); original=decode(source)
assert len(excerpt)==n and np.abs(excerpt-original[:n]).max()<2e-6
# Compare the sidechain result to the SAME carved/faded bed without voice ducking.
graph='equalizer=f=1000:t=q:w=1:g=-3,equalizer=f=2500:t=q:w=1:g=-4,volume=0.75,afade=t=in:st=0:d=0.25,afade=t=out:st=47.8:d=2.05'
b=run([FF,'-v','error','-i',str(A/'music-excerpt.wav'),'-af',graph,'-f','f32le','-']).stdout
unducked=np.frombuffer(b,'<f4').reshape(-1,2).astype(np.float64)
ducks=[]
for v in manifest['voice']:
 q=round((v['start']+.1)*48000); end=round((v['start']+v['duration'])*48000)
 rms=lambda a: np.sqrt(np.mean(a*a))
 ducks.append({'voice':v['id'],'musicReductionDB':db(rms(music[q:end])/rms(unducked[q:end])),'voiceToMusicRMSDB':db(rms(voice[q:end])/rms(music[q:end]))})
assert all(v['musicReductionDB']< -1 for v in ducks)
outputs=[]
for kind in ['master','discord']:
 f=P/f'renders/hsg_battle_arena_promo_dawnward_{kind}.mp4'; oldf=P/f'renders/hsg_battle_arena_promo_{kind}.mp4'
 j=json.loads(run([FP,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(f)]).stdout)
 (E/f'{kind}-probe.json').write_text(json.dumps(j,indent=2))
 assert len(j['streams'])==2
 v=next(x for x in j['streams'] if x['codec_type']=='video'); a=next(x for x in j['streams'] if x['codec_type']=='audio')
 assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',1500)
 assert float(v['duration'])==50 and float(a['duration'])==50 and float(j['format']['duration'])==50
 assert a['codec_name']=='aac' and int(a['sample_rate'])==48000 and a['channels']==2
 vh=video_hash(f); assert vh==video_hash(oldf)
 snd=decode(f); peak=db(np.abs(snd).max()); clipped=int(np.sum(np.abs(snd)>=1)); assert not clipped and peak< -1
 assert len(snd)>=n and len(snd)-n<1024
 assert np.abs(snd[-2400:]).max()<1e-5
 loud=run([FF,'-hide_banner','-nostats','-i',str(f),'-af','ebur128=peak=true:framelog=quiet','-f','null','-']).stderr.decode()
 (E/f'{kind}-loudness.log').write_text(loud)
 summary=loud.split('Summary:')[-1]; lufs=float(re.search(r'I:\s*([-\d.]+) LUFS',summary).group(1)); tp=float(re.search(r'Peak:\s*([-\d.]+) dBFS',summary).group(1)); assert tp< -1
 if kind=='discord': assert f.stat().st_size<10_000_000
 outputs.append({'path':str(f),'bytes':f.stat().st_size,'sha256':sha(f),'duration':50,'frames':1500,'videoPacketHash':vh,'videoIdenticalToApprovedOriginal':True,'audioStreamSeconds':float(a['duration']),'decodedAudioSamples':len(snd),'codecPaddingSamples':len(snd)-n,'audioSamplePeakDBFS':peak,'truePeakDBFS':tp,'integratedLUFS':lufs,'clippedSamples':clipped,'last25msPeakDBFS':db(np.abs(snd[-2400:]).max()),'aacCorrelationToLosslessMix':float(np.corrcoef(full.ravel(),snd[:n].ravel())[0,1])})
# Confirm editable entry differs ONLY by its single approved audio-bed replacement.
h=(P/'index.html').read_text(); r=(P/'revisions/dawnward-20261201/index.html').read_text()
r=r.replace('src="assets/audio-revisions/dawnward-20261201/music-carved.wav" data-start="0" data-duration="50" data-volume="1"','src="assets/music-carved.wav" data-start="0" data-duration="50" data-volume="0.72"')
assert r==h
report={'ok':True,'originalFilesChecked':len(baseline),'changedOriginalFiles':changed,'mixResidualPeakDBFS':db(np.abs(residual).max()),'oldMusicCoefficientInResidual':old_coefficient,'musicExcerptMatchesFirst50Seconds':True,'duckingPerVoice':ducks,'editablePictureAndVoiceTagsUnchanged':True,'outputs':outputs,'audition':'Measured, not heard; no listening tool available.'}
(E/'verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
