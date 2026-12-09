from pathlib import Path
import json,hashlib,re,subprocess,wave
import numpy as np
from PIL import ImageFont
P=Path(__file__).resolve().parents[1]; M=P.parents[1]; R=M.parent; E=P/'evidence'
FF=str(R/'tools/root/usr/bin/ffmpeg');FP=str(R/'tools/root/usr/bin/ffprobe')
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def run(a):return subprocess.run(a,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
def decode(p):return np.frombuffer(run([FF,'-v','error','-i',str(p),'-ac','2','-ar','48000','-f','f32le','-']).stdout,'<f4').reshape(-1,2)
m=json.loads((P/'timing-manifest.json').read_text()); report={}
assert m['frames']==1606 and m['lineupRevision']['durationFrames']==180
h=(P/'index.html').read_text(); roster=(P/'compositions/roster.html').read_text(); pay=(P/'compositions/payoff.html').read_text()
assert re.search(r'id="roster-payoff-v"[^>]*data-start="9.200000000" data-duration="6.000000000"',roster)
assert re.search(r'id="payoff"[^>]*data-start="9.200000000" data-duration="6.000000000"',roster)
assert 'data-start="15.200000000"' in h
font=ImageFont.truetype(str(P/'assets/fonts/DejaVuSansCondensed-Bold.ttf'),30)
labels=m['lineupRevision']['labels']; widths=[]
for x in labels:
 assert x['displayName']==' '.join(x['lines'])
 assert f'aria-label="{x["displayName"]}"' in pay
 b=x['bounds'];assert b[0]>=192 and b[0]+b[2]<=1728 and b[1]>=108 and b[1]+b[3]<=972
 ws=[font.getlength(v) for v in x['lines']]; assert max(ws)<=b[2]-8,(x,ws)
 assert x['headXRange'][0]>b[0] and x['headXRange'][1]<b[0]+b[2]
 widths.append(dict(name=x['displayName'],lineWidths=ws,bounds=b))
for a,b in zip(labels,labels[1:]):assert a['bounds'][0]+a['bounds'][2]<=b['bounds'][0]
bounds=json.loads((E/'native-mesh-bounds.json').read_text())
assert len(bounds)==33
for frame in bounds:
 for f in frame['fighters']:
  x0,y0,x1,y1=f['bounds']; assert 96<x0<x1<1824 and 54<y0<y1<850,(frame['frame'],f)
report['lineup']=dict(start=9.2,endExclusive=15.2,seconds=6,frames=180,mappings=widths,meshFrames=33,allBodiesInsideActionSafe=True,textBelowAllMeshes=True)
B=M/'revisions/dawnward-20261201'
unchanged=[]
for f in (B/'compositions').glob('*.html'):
 if f.name not in ['roster.html','payoff.html']:
  assert sha(f)==sha(P/'compositions'/f.name);unchanged.append(f.name)
for i in range(1,7):assert sha(B/f'assets/vo-{i}.wav')==sha(P/f'assets/vo-{i}.wav')
report['unchangedCompositions']=unchanged
for a,b in zip(m['voice'],m['voice'][1:]): assert a['start']+a['duration']<b['start']
for name in ['action-effects.wav','transition-effects.wav']:
 def wavint(p):
  with wave.open(str(p),'rb') as w:return np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).copy()
 original=wavint(B/'assets'/name); actual=wavint(P/'assets'/name); cut=round(11.4*48000); delta=round(106/30*48000)
 expected=np.concatenate([original[:cut],np.zeros((delta,2),dtype='<i2'),original[cut:]])
 if name=='transition-effects.wav':
  lo=round((11.5+106/30)*48000);hi=round((11.72+106/30)*48000);seg=expected[lo:hi].copy();expected[lo:hi]=0;expected[lo+4800:hi+4800]+=seg
 assert np.array_equal(actual,expected),name
report['sfxPCMExactRipple']=True
# Longer supplied track is used directly; verify native excerpt against independent decode.
source=P/'assets/audio-revisions/dawnward-20261201/Dawnward-Stand-at-the-Pass-original.mp3'
assert sha(source)=='fdc3662d75cc97ac1c254ac46cf98605b0527b202fca935d91c6615c580bc80b'
a=decode(source)[:round(m['duration']*48000)]; b=decode(P/'assets/lineup-audio/music-excerpt.wav')
assert len(a)==len(b) and np.max(np.abs(a-b))<2e-7
voice=decode(P/'assets/lineup-audio/narration-reference.wav');music=decode(P/'assets/lineup-audio/music-carved.wav')
raw=decode(P/'assets/lineup-audio/music-excerpt.wav');ducks=[]
for v in m['voice']:
 lo=round(v['start']*48000);hi=round((v['start']+v['duration'])*48000)
 rms=lambda x:float(np.sqrt(np.mean(x.astype(float)**2)))
 ducks.append(dict(id=v['id'],start=v['start'],duration=v['duration'],voiceOverBedDB=20*np.log10(rms(voice[lo:hi])/rms(music[lo:hi])),rawToCarvedDB=20*np.log10(rms(raw[lo:hi])/rms(music[lo:hi]))))
 assert ducks[-1]['voiceOverBedDB']>0
report['audio']=dict(nativeSourceHash=sha(source),excerptSeconds=m['duration'],speed=1,loops=0,voiceStemsHashIdentical=6,voiceWindows=ducks)
outputs=[]
for kind in ['master','discord']:
 p=P/f'renders/hsg_battle_arena_promo_dawnward_lineup6_{kind}.mp4'
 probe=json.loads(run([FP,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(p)]).stdout)
 (E/f'{kind}-probe.json').write_text(json.dumps(probe,indent=2))
 vs=next(s for s in probe['streams'] if s['codec_type']=='video');au=next(s for s in probe['streams'] if s['codec_type']=='audio')
 assert int(vs['nb_read_frames'])==1606 and (vs['width'],vs['height'])==(1920,1080) and vs['r_frame_rate']=='30/1'
 assert abs(float(vs['duration'])-m['duration'])<1e-5
 if kind=='discord':assert p.stat().st_size<10000000
 pcm=decode(p);peak=float(np.abs(pcm).max());assert peak<1
 scheduled=round(m['duration']*48000);assert np.max(np.abs(pcm[scheduled-1200:scheduled]))<.0001
 # Entire 135-frame CTA is exactly pixel-stable at full resolution.
 start=m['endcard']['startFrame'];md5=run([FF,'-v','error','-i',str(p),'-vf',f'trim=start_frame={start}:end_frame=1606,setpts=PTS-STARTPTS','-an','-f','framemd5','-']).stdout.decode()
 hashes=[l.split(',')[-1].strip() for l in md5.splitlines() if not l.startswith('#')]
 assert len(hashes)==135
 endcard=dict(frames=135,distinctFullResolutionDecodedHashes=len(set(hashes)))
 if kind=='master': assert len(set(hashes))==1
 else:
  rb=run([FF,'-v','error','-i',str(p),'-vf',f'trim=start_frame={start}:end_frame=1606,setpts=PTS-STARTPTS,scale=320:180','-an','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
  images=np.frombuffer(rb,'u1').reshape(135,180,320,3).astype('i2'); difference=np.abs(images-images[0]); mae=float(difference.mean((1,2,3)).max());rmse=float(np.sqrt((difference.astype(float)**2).mean((1,2,3))).max())
  assert mae<.1 and rmse<.5
  endcard.update(maxMAE320=mae,maxRMSE320=rmse,note='Low-bitrate codec variation only; underlying full-quality CTA is pixel-identical for all 135 frames.')
 outputs.append(dict(path=str(p),bytes=p.stat().st_size,sha256=sha(p),frames=1606,duration=float(vs['duration']),containerDuration=float(probe['format']['duration']),audioPeakDBFS=20*np.log10(peak),clippedSamples=int((np.abs(pcm)>=1).sum()),endcard=endcard))
report['outputs']=outputs
# Each name panel has real encoded text ink throughout its exact frame interval.
p=P/'renders/hsg_battle_arena_promo_dawnward_lineup6_master.mp4'
rawframes=run([FF,'-v','error','-i',str(p),'-vf','trim=start_frame=276:end_frame=456,setpts=PTS-STARTPTS,crop=1920:94:0:850','-an','-pix_fmt','rgb24','-f','rawvideo','-']).stdout
ims=np.frombuffer(rawframes,'u1').reshape(180,94,1920,3);ink=[]
for x in labels:
 lo=x['bounds'][0];crop=ims[:,10:88,lo+4:lo+x['bounds'][2]-4,:];white=(crop.min(axis=3)>160).sum(axis=(1,2))
 assert int(white.min())>200,(x['displayName'],int(white.min()))
 ink.append(dict(name=x['displayName'],framesWithReadableInk=int((white>200).sum()),minimumInkPixels=int(white.min())))
report['encodedLabelInk']=ink
frozen=json.loads((E/'original-hashes.json').read_text()); changed=[p for p,d in frozen.items() if not (R/p).is_file() or sha(R/p)!=d]
assert not changed,changed
report['preservation']=dict(originalFiles=len(frozen),changedFiles=changed,originalDawnwardMasterSHA256=sha(M/'renders/hsg_battle_arena_promo_dawnward_master.mp4'),originalMasterSHA256=sha(M/'renders/hsg_battle_arena_promo_master.mp4'))
# Native source hash against the established read-only evidence.
old=json.loads((R/'clip6/evidence/read-only-sources.sha256.json').read_text())
native=R.parent/'game/art/characters/v2/hsg-characters-v2.blend'
assert sha(native)==old['../../game/art/characters/v2/hsg-characters-v2.blend']
report['nativeSourceSHA256']=sha(native)
report['nativeSourcePriorEvidence']=old
report['limitations']=['Reference image inspected successfully. Project extracted/rendered-frame view denied by local-media path policy; no aesthetic/semantic image sign-off or workaround.','Audio measured, not auditioned. HyperFrames motion subsystem disabled; native hold is separately frame/geometry tested.']
(E/'verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
