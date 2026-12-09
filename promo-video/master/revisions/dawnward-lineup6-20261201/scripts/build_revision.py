"""Isolated six-second roster correction; never modifies source projects."""
from pathlib import Path
import json, shutil, hashlib, subprocess, re, wave
import numpy as np
P=Path(__file__).resolve().parents[1]; M=P.parents[1]; R=M.parent
B=M/'revisions/dawnward-20261201'; E=P/'evidence'; A=P/'assets'
FF=str(R/'tools/root/usr/bin/ffmpeg'); FP=str(R/'tools/root/usr/bin/ffprobe')
D=106/30; T=50+D; N=round(T*48000); CUT=350/30
E.mkdir(exist_ok=True); (P/'renders').mkdir(exist_ok=True)
def sha(p): return hashlib.sha256(p.read_bytes()).hexdigest()
def run(a): return subprocess.run(a,check=True,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
def savewav(p,a):
 with wave.open(str(p),'wb') as w:
  w.setnchannels(2); w.setsampwidth(2); w.setframerate(48000); w.writeframes(np.rint(a*32767).astype('<i2').tobytes())
def decode(p,mono=False):
 args=[FF,'-v','error','-i',str(p)]
 args+=['-af','pan=stereo|c0=c0|c1=c0'] if mono else ['-ac','2']
 return np.frombuffer(run(args+['-ar','48000','-f','f32le','-']).stdout,'<f4').reshape(-1,2).copy()
# Freeze every preexisting production file, excluding only generated CLI state/cache.
frozen=E/'original-hashes.json'
if not frozen.exists():
 files=[p for p in R.rglob('*') if p.is_file() and P not in p.parents and not any(x in p.parts for x in ['.hyperframes','node_modules','tools','__pycache__'])]
 frozen.write_text(json.dumps({str(p.relative_to(R)):sha(p) for p in files},indent=2))
for name in ['assets','compositions']:
 shutil.copytree(B/name,P/name,dirs_exist_ok=True)
shutil.copyfile(B/'hyperframes.json',P/'hyperframes.json'); shutil.copyfile(M/'package.json',P/'package.json')
# Exact source: six original native rigs; 33 frames of gentle nonrepeating pose/camera settle.
# Native 1.1-second motion, then final pose hold, no slow-mo loop/pop.
run([FF,'-v','error','-y','-i',str(R/'clip6/assets/native-lineup.mp4'),'-vf','tpad=stop_mode=clone:stop_duration=4.9','-frames:v','180','-r','30','-an','-c:v','libx264','-preset','slow','-crf','16','-pix_fmt','yuv420p',str(A/'lineup-six-seconds.mp4')])
h=(B/'index.html').read_text()
def shift_tag(m):
 tag=m.group(0); st=re.search(r'data-start="([^"]+)"',tag)
 if st:
  val=float(st[1]); ident=re.search(r'id="([^"]+)"',tag)
  if ident and ident[1]=='seam-0': val+=D+.1
  elif val>=CUT-1e-6: val+=D
  tag=tag[:st.start(1)]+f'{val:.9f}'+tag[st.end(1):]
 if 'id="roster"' in tag: tag=tag.replace('data-duration="11.666666667"',f'data-duration="{CUT+D:.9f}"')
 if tag.startswith('<audio') and 'data-duration="50"' in tag: tag=tag.replace('data-duration="50"',f'data-duration="{T:.9f}"')
 return tag
h=re.sub(r'<(?:div|audio)\b[^>]*>',shift_tag,h).replace('data-duration="50"',f'data-duration="{T:.9f}"')
h=h.replace('assets/audio-revisions/dawnward-20261201/music-carved.wav','assets/lineup-audio/music-carved.wav')
(P/'index.html').write_text(h)
r=(B/'compositions/roster.html').read_text().replace('src="assets/roster-payoff.mp4"','src="assets/lineup-six-seconds.mp4"').replace('data-duration="2.466666667"','data-duration="6.000000000"')
(P/'compositions/roster.html').write_text(r)
ids=['luca-di-grazia','free-rider','tryhard','assessment-hoodie','trischli-warrior','bad-teacher']
names=['Luca Di Grazia','Free rider','Tryhard','Assessie with HSG hoodie','Trischli warrior','Bad teacher']
lines=[['Luca Di','Grazia'],['Free rider'],['Tryhard'],['Assessie with','HSG hoodie'],['Trischli','warrior'],['Bad teacher']]
# Ground display names against read-only source roster rather than visual appearance.
roster=(R.parent/'game/public/fighter-data.js').read_text()
for ident,name in zip(ids,names): assert f"'{ident}': '{name}'" in roster
source_names=['Luca Di Grazia','Free-rider','Tryhard','Assessment','Trischli Warrior','Bad Teacher']
meta=[json.loads(l) for l in (R/'clip6/evidence/native-frames.jsonl').read_text().splitlines() if json.loads(l)['mode']=='lineup']
centers=[round(np.mean([x['headsNDC'][n][0]*1920 for x in meta])) for n in source_names]
labels=''; mapping=[]
for ident,name,ls,cx,sn in zip(ids,names,lines,centers,source_names):
 width=220 if ident=='assessment-hoodie' else 212
 labels+=f'<div id="lineup-{ident}" class="roster-label" data-var-text="{ident}" aria-label="{name}" style="left:{cx-width//2}px;width:{width}px">'+''.join('<div>'+v+'</div>' for v in ls)+'</div>'
 mapping.append(dict(id=ident,displayName=name,sourceScene=sn,centerX=cx,bounds=[cx-width//2,850,width,94],lines=ls,fontPx=30,headXRange=[min(x['headsNDC'][sn][0]*1920 for x in meta),max(x['headsNDC'][sn][0]*1920 for x in meta)]))
pay=(B/'compositions/payoff.html').read_text()
pay=pay.replace('</style>', '.roster-label{position:absolute;top:850px;width:220px;height:94px;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#101c19;color:#f3f1e4;font:30px/1.18 Promo;text-align:center;border-top:3px solid #b8e574;padding:8px 4px;letter-spacing:0}</style>')
pay=pay.replace('</div><script>',labels+'</div><script>')
(P/'compositions/payoff.html').write_text(pay)
manifest=json.loads((B/'timing-manifest.json').read_text()); manifest.update(frames=1606,duration=T)
for s in manifest['scenes']:
 if s['id']=='roster':s['durationFrames']+=106
 else:s['startFrame']+=106
for v in manifest['voice']:
 if v['start']>=CUT:v['start']+=D
manifest['endcard']['startFrame']+=106
# Only explicitly global text timestamps move; other sections retain scene-local timing.
for x in manifest['texts']:
 if x['id'] in ['rank-title','rank-qualifier','rank-rise','endcard-url']:x['startFrame']+=106
 if x['id']=='payoff-copy':x['durationFrames']=180
for x in manifest['sourceRetiming']:
 if x['id']=='roster-payoff':x.update(frames=180,rate=1,sourceOut=1.1,holdLastFrameSeconds=4.9)
manifest['lineupRevision']=dict(primary='roster-payoff-v',startFrame=276,durationFrames=180,endFrameExclusive=456,otherUse='final-roster-v callback remains unchanged at local 1.2–2.166666667',labels=mapping,motion='native 33-frame settle then 147-frame final-pose hold',seam0='Moved 3 frames after standard ripple so outgoing six-second hold is unobscured; incoming transition retains 6 frames')
manifest['musicRevision'].update(excerptSeconds=[0,T],speed=1,loops=0,note='Continuous longer native-speed Dawnward excerpt; downstream picture/VO/SFX rippled by 106 frames.')
(P/'timing-manifest.json').write_text(json.dumps(manifest,indent=2))
# Ripple effects without regenerating any SFX: their PCM/gain retained exactly.
for name in ['action-effects.wav','transition-effects.wav']:
 with wave.open(str(B/'assets'/name),'rb') as w:
  params=w.getparams(); a=np.frombuffer(w.readframes(w.getnframes()),'<i2').reshape(-1,2).copy()
 # Insert in silence before the pre-roll transition, never through its tail.
 q=round(11.4*48000); out=np.concatenate([a[:q],np.zeros((round(D*48000),2),dtype='<i2'),a[q:]])
 if name=='transition-effects.wav':
  lo=round((11.5+D)*48000); hi=round((11.72+D)*48000); segment=out[lo:hi].copy(); out[lo:hi]=0; out[lo+4800:hi+4800]+=segment
 assert len(out)==N
 with wave.open(str(A/name),'wb') as w: w.setparams(params); w.writeframes(out.astype('<i2').tobytes())
voice=np.zeros((N,2))
for v in manifest['voice']:
 a=decode(A/f"vo-{v['id']}.wav",True); q=round(v['start']*48000); voice[q:q+len(a)]+=a
AA=A/'lineup-audio'; AA.mkdir(exist_ok=True); savewav(AA/'narration-reference.wav',voice)
source=A/'audio-revisions/dawnward-20261201/Dawnward-Stand-at-the-Pass-original.mp3'
raw=AA/'music-excerpt.wav'; carved=AA/'music-carved.wav'
run([FF,'-v','error','-y','-i',str(source),'-af',f'aresample=48000,atrim=start=0:end={T},asetpts=PTS-STARTPTS','-ac','2','-c:a','pcm_s24le',str(raw)])
fadeStart=T-2.2; fadeEnd=T-.15
graph=f'[0:a]equalizer=f=1000:t=q:w=1:g=-3,equalizer=f=2500:t=q:w=1:g=-4,volume=0.75,afade=t=in:st=0:d=0.25,afade=t=out:st={fadeStart}:d=2.05[m];[m][1:a]sidechaincompress=threshold=0.018:ratio=4:attack=25:release=300:makeup=1:mix=1,apad=whole_dur={T},atrim=duration={T}[out]'
run([FF,'-v','error','-y','-i',str(raw),'-i',str(AA/'narration-reference.wav'),'-filter_complex',graph,'-map','[out]','-c:a','pcm_s24le',str(carved)])
mix=voice+decode(carved)+.6*decode(A/'action-effects.wav')+.6*decode(A/'transition-effects.wav')
assert np.abs(mix).max()<10**(-1.5/20)
savewav(AA/'full-mix.wav',mix)
report=dict(runtime=T,frames=1606,rippleSeconds=D,lineup=[9.2,15.2],endcard=[manifest['endcard']['startFrame']/30,T],musicExcerpt=[0,T],musicSpeed=1,loops=0,fadeOut=[fadeStart,fadeEnd],voice=manifest['voice'],mixPeakDBFS=float(20*np.log10(np.abs(mix).max())),mapping=mapping,filterGraph=graph,oldScoreUsed=False)
(E/'build-report.json').write_text(json.dumps(report,indent=2)); print(json.dumps(report,indent=2))
