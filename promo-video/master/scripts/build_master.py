"""Frame-exact shot assembly; approved files only read, no mixed-AV stretching."""
from pathlib import Path
import json,shutil,re,subprocess,hashlib
P=Path(__file__).resolve().parents[1];R=P.parent
FF=str(R/'tools/root/usr/bin/ffmpeg')
# Each tuple maps approved native source seconds to authored frame-count. Impacts retain 1x.
shots=[]
def cut(id,source,a,b,n):
 out=P/'assets'/f'{id}.mp4'
 shots.append(dict(id=id,source=source,sourceIn=a,sourceOut=b,frames=n,rate=(b-a)/(n/30)))
 if out.exists():
  probe=json.loads(subprocess.check_output([str(R/'tools/root/usr/bin/ffprobe'),'-v','error','-show_streams','-of','json',str(out)]))
  meta=out.with_suffix('.json')
  if int(probe['streams'][0].get('nb_frames',0))==n and meta.exists() and json.loads(meta.read_text())==shots[-1]:return
 subprocess.run([FF,'-v','error','-y','-i',str(R/source),'-an','-vf',f'trim=start={a}:end={b},setpts=(PTS-STARTPTS)*{(n/30)/(b-a)},fps=30,tpad=stop_mode=clone:stop_duration=0.2','-frames:v',str(n),'-c:v','libx264','-crf','16','-preset','fast','-pix_fmt','yuv420p',str(out)],check=True)
 out.with_suffix('.json').write_text(json.dumps(shots[-1]))
# Build each battle as meaningful shot windows: mode, anticipation, snap/contact, recovery.
for id,source,a,b,n in [
 ('pve-est','clip2/assets/library-battle.mp4',0,.7,60),
 ('pve-anticipate','clip2/assets/library-battle.mp4',.7,1.2,30),
 ('pve-formula','clip2/assets/library-battle.mp4',1.2,2,24),
 ('pve-guard','clip2/assets/library-battle.mp4',2,2.6,36),
 ('pve-contact','clip2/assets/library-battle.mp4',2.6,3.2,18),
 ('pve-finish','clip2/assets/library-battle.mp4',3.2,3.8,18),
 ('pve-victory','clip2/assets/library-battle.mp4',3.8,4.3,55),
 ('pve-page','clip2/assets/library-battle.mp4',4.3,5,9),
 ('pvp-est','clip3/assets/trischli-battle.mp4',0,.8,60),
 ('pvp-throw-pre','clip3/assets/trischli-battle.mp4',.8,1.3,30),
 ('pvp-throw','clip3/assets/trischli-battle.mp4',1.3,2.1,24),
 ('pvp-decoy-pre','clip3/assets/trischli-battle.mp4',2.1,2.7,36),
 ('pvp-decoy-hit','clip3/assets/trischli-battle.mp4',2.7,3.3,18),
 ('pvp-copy-pre','clip3/assets/trischli-battle.mp4',3.3,3.8,30),
 ('pvp-copy-hit','clip3/assets/trischli-battle.mp4',3.8,4.4,18),
 ('pvp-recover','clip3/assets/trischli-battle.mp4',4.4,5,34),
 ('arena-mensa-est','clip4/assets/mensa-battle.mp4',0,.6,33),
 ('arena-chalk-pre','clip4/assets/mensa-battle.mp4',.6,1.2,30),
 ('arena-chalk-hit','clip4/assets/mensa-battle.mp4',1.2,1.8,18),
 ('arena-guard','clip4/assets/mensa-battle.mp4',1.8,2.3,22),
 ('arena-library','clip4/assets/library-insert.mp4',0,.8,45),
 ('arena-trischli','clip4/assets/trischli-insert.mp4',0,.8,45),
 ('arena-promise','clip4/assets/mensa-battle.mp4',.6,2.3,57),
 ('rank-face','clip5/assets/native-faceoff.mp4',0,1.2,42),
 ('rank-chalk','clip5/assets/native-faceoff.mp4',1.2,1.6333333,16),
 ('rank-pen','clip5/assets/native-faceoff.mp4',1.6333333,2.0666667,16),
 ('rank-wide','clip5/assets/native-faceoff.mp4',2.0666667,2.5,16),
 ('final-chalk','clip6/assets/native-library.mp4',0,.4,12),
 ('final-beer','clip6/assets/trischli-source.mp4',1.3,1.7,12),
 ('final-guard','clip6/assets/mensa-source.mp4',1.2,1.6,12),
 ('final-roster','clip6/assets/native-lineup.mp4',0,1.1,29),
 ('roster-payoff','clip6/assets/native-lineup.mp4',0,1.1,74),
]:cut(id,source,a,b,n)
(P/'evidence/source-retiming.json').write_text(json.dumps(shots,indent=2))
for i,src in enumerate(['assets/announcer.wav']+[f'clip{k}/assets/announcer.wav' for k in range(2,7)],1):shutil.copy2(R/src,P/'assets'/f'vo-{i}.wav')
# Approved source subcompositions, kept editable and isolated.
for name in ['opening','payoff']:
 shutil.copy2(R/f'compositions/{name}.html',P/f'compositions/{name}.html')
(P/'compositions/endcard.html').write_text((R/'clip6/compositions/endcard.html').read_text().replace('id="ranked"','id="endcard-ranked"').replace('#ranked{','#endcard-ranked{'))
# Assembly helpers: media stays local to the scene clock. Text windows carry read floors in manifest.
texts=[];scenes=[]
def text(id,copy,start,dur,where='title',size=64):
 texts.append(dict(id=id,text=copy,startFrame=start,durationFrames=dur,kind=where))
 return f'<div id="{id}" class="clip txt {where}" data-start="{start/30:.9f}" data-duration="{dur/30:.9f}" data-track-index="{3+len(texts)}" style="font-size:{size}px"><div>{copy}</div></div>'
def video(id,start,n,src=None):
 return f'<video id="{id}-v" class="clip" src="assets/{src or id}.mp4" muted playsinline data-hf-media-start-basis="local" data-start="{start/30:.9f}" data-duration="{n/30:.9f}" data-track-index="0"></video>'
def sub(id,start,n):
 return f'<div id="{id}" class="clip" data-composition-id="{id}" data-composition-src="compositions/{id}.html" data-start="{start/30:.9f}" data-duration="{n/30:.9f}" data-track-index="1" data-track-kind="graphics" data-width="1920" data-height="1080"></div>'
css="""#root{position:absolute;inset:0;width:100%;height:100%;font-family:'Promo';color:#f3f1e4}.clip{position:absolute;inset:0}#opening,#payoff,#endcard{z-index:7}video{width:100%;height:100%;object-fit:cover}.txt{z-index:5;display:flex;align-items:flex-start;justify-content:flex-start;padding:110px 200px;pointer-events:none}.txt>div{background:#101c19;padding:14px 24px;max-width:1520px}.title{align-items:center;justify-content:center;text-align:center}.name{align-items:flex-end;padding-bottom:124px}.badge{padding-top:110px;font-size:32px}.note{align-items:flex-end;padding-bottom:110px;font-size:29px}.right{justify-content:flex-end}.action{padding-top:260px}.green{color:#b8e574}#ranked-graphics{z-index:8}"""
def scene(id,start,n,markup,tween=''):
 # Sharp title/name arrivals; child transforms preserve framework clip lifecycle.
 if id!='finale':
  for el in re.finditer(r'<div id="([^"]+)" class="clip txt[^>]+data-start="([^"]+)"',markup):
   tween+=f"tl.fromTo('#{el[1]}>div',{{x:-18,opacity:.5}},{{x:0,opacity:1,duration:.10,ease:'power3.out'}},{el[2]});"
 body=f'<template><style>{css}</style><div id="root" data-composition-id="{id}" data-width="1920" data-height="1080">{markup}</div><script>const tl=gsap.timeline({{paused:true}});{tween}window.__timelines["{id}"]=tl;</script></template>'
 (P/f'compositions/{id}.html').write_text(body);scenes.append(dict(id=id,startFrame=start,durationFrames=n));return sub(id,start,n)
# Roster 350frames. Names1.2seconds except six-word hoodie name1.7seconds.
m=sub('opening',0,45);cursor=45
names=[('luca','LUCA DI GRAZIA',36),('free-rider','FREE RIDER',36),('tryhard','TRYHARD',36),('assessie','ASSESSIE WITH HSG HOODIE',51),('trischli','TRISCHLI WARRIOR',36),('teacher','BAD TEACHER',36)]
for id,name,n in names:
 if n==36:m+=video('hero-'+id,cursor,n)
 else:
  # Native render36frames; modest 0.706x isolated hoodie shot, no sound stretched.
  cut('hero-hoodie','master/assets/hero-assessie.mp4',0,1.2,51);m+=video('hero-hoodie',cursor,n)
 m+=text('name-'+id,name,cursor,n,'name',54);cursor+=n
m+=video('roster-payoff',cursor,74)+sub('payoff',cursor,74)
root=scene('roster',0,350,m)
# Battle sections use cut list exactly end-to-end.
def battle(id,start,prefix,labels):
 ss=[x for x in shots if x['id'].startswith(prefix)];m='';t=0
 for x in ss:m+=video(x['id'],t,x['frames']);t+=x['frames']
 for a in labels:m+=text(*a)
 assert t==250,t
 return scene(id,start,250,m)
root+=battle('pve',350,'pve-',[
 ('pve-mode','PvE · SOLO VS BOT',0,60,'title',86),
 ('pve-mode-lock','PvE · SOLO VS BOT',60,190,'badge',34),
 ('pve-bot','BOT · BAD TEACHER',60,190,'right',34),
 ('pve-disclosure','CINEMATIC · CONDENSED TURNS · LIBRARY',0,250,'note',28),
 ('formula-label','FORMULA',60,54,'action',50),
 ('textbook-label','TEXTBOOK vs RED PEN',114,54,'action',50),
 ('victory-label','MASTER YOUR MOVES.',186,55,'action',50)])
root+=battle('pvp',600,'pvp-',[
 ('pvp-mode','PvP · CHALLENGE YOUR FRIENDS',0,60,'title',70),
 ('pvp-mode-lock','PvP · YOU vs YOUR FRIEND',60,190,'badge',34),
 ('pvp-disclosure','CINEMATIC · CONDENSED TURNS · TRISCHLI',0,250,'note',28),
 ('beer-label','THROW A BEER',60,54,'action',50),
 ('decoy-label','PAPER DECOY · DAMAGE REDUCED',114,54,'action',48),
 ('copy-label','COPY / PASTE',168,82,'action',50)])
# Arenas250frames: Mensa115; library45; nightclub45; arena promise45.
m='';t=0
for x in [x for x in shots if x['id'].startswith('arena-')]:m+=video(x['id'],t,x['frames']);t+=x['frames']
assert t==250
m+=text('mensa-label','MENSA B',0,103,'badge',52)+text('library-label','LIBRARY',103,45,'badge',52)+text('trischli-label','TRISCHLI',148,45,'badge',52)
m+=text('arena-cinema','CINEMATIC · CONDENSED TURNS',0,250,'note',28)
m+=text('mensa-moves','GOLDEN CHALK vs HOOD UP',33,70,'action',48)
m+=text('arena-promise-text','3 ARENAS. NO SAFE SEAT.',193,57,'title',78)
root+=scene('arenas',850,250,m)
# Ranked200frames. Re-time approved graphic keyframes piecewise to gain title+payoff holds.
s=(R/'clip5/compositions/ranked-graphics.html').read_text()
# Keep qualifier readable/persistent; native footage begins after full1.5sec reveal.
# Explicit numeric keyframe positions replacement, no global timeline timescale.
repls={".72);":"1.58);",".72);":"1.58);"}
s=s.replace("},.72);","},1.58);").replace("},.8);","},1.6);").replace("},1.94);","},2.92);").replace("},3.3);","},4.6);").replace("},4.3);","},6.2);")
s=s.replace("duration:.85","duration:.65").replace("duration:.6,ease:'power3.inOut'","duration:.4,ease:'power3.inOut'")
# second 'set' format and rank badge timing
s=s.replace("y:120},3.3)","y:120},4.6)")
# Persistent full-mode identity and above-footage graphic stack.
s=s.replace("tl.fromTo('#rank-small',{opacity:0},{opacity:1,duration:.08},1.58);","tl.set('#rank-small',{opacity:1},0);")
s=s.replace("id=\"root\" data-composition-id=\"ranked-graphics\"","id=\"root\" data-composition-id=\"ranked-graphics\"")
(P/'compositions/ranked-graphics.html').write_text(s)
m=sub('ranked-graphics',0,200);t=48
for x in [x for x in shots if x['id'].startswith('rank-')]:m+=video(x['id'],t,x['frames']);t+=x['frames']
# faceoff fills48–90; inserts90–138; emblem restores138(4.6s).
root+=scene('ranked',1100,200,m)
# Finale200frames. Snappy callbacks36frames; native moving lineup29; endcard135.
m='';t=0
for x in [x for x in shots if x['id'].startswith('final-')]:m+=video(x['id'],t,x['frames']);t+=x['frames']
assert t==65
m+=text('final-cinematic','CINEMATIC',0,65,'note',28)+sub('endcard',65,135)
root+=scene('finale',1300,200,m)
# Approved editorial seam graphics; fast150–200ms, never stretch the audio transition.
# Continuous ivory sliver sweeps across both shots around cut; outgoing never disappears into black.
seamMarkup='';seamTweens=''
for k,f in enumerate([350,600,850,1100,1300]):
 cid=f'seam-{k}'
 (P/f'compositions/{cid}.html').write_text(f'<template><style>#root{{position:absolute;inset:0;width:100%;height:100%}}#seam-ink-{k}{{position:absolute;inset:0;background:#f3f1e4;width:1960px}}</style><div id="root" data-composition-id="{cid}" data-width="1920" data-height="1080" data-layout-allow-overflow><div id="seam-ink-{k}" data-layout-allow-occlusion></div></div><script>const tl=gsap.timeline({{paused:true}});tl.fromTo("#seam-ink-{k}",{{x:-1980}},{{x:1980,duration:.2,ease:"none"}},0);window.__timelines["{cid}"]=tl;</script></template>')
 seamMarkup+=sub(cid,f-3,6).replace('data-track-index="1"',f'data-track-index="{20+k}" style="z-index:30"')
root+=seamMarkup
# One uninterrupted original score; six untouched independent VO stems; no old mixed audio.
import wave
voStarts=[9.0,12.2,20.6,28.7,37.2,44.5]
voice=[]
for i,a in enumerate(voStarts,1):
 with wave.open(str(P/'assets'/f'vo-{i}.wav'),'rb')as w:d=w.getnframes()/w.getframerate()
 voice.append(dict(id=i,start=a,duration=d))
 root+=f'<audio id="vo-{i}" data-audio-group="voiceover" src="assets/vo-{i}.wav" data-start="{a}" data-duration="{d}" data-volume="1" data-track-index="11"></audio>'
for id,vol,lane in [('music-carved',.72,10),('action-effects',.6,12),('transition-effects',.6,13)]:root+=f'<audio id="{id}" src="assets/{id}.wav" data-start="0" data-duration="50" data-volume="{vol}" data-track-index="{lane}"></audio>'
html=f'<!doctype html><html lang="en"><head><meta charset="utf-8"><script src="assets/gsap.min.js"></script><style>@font-face{{font-family:Promo;src:url(assets/fonts/DejaVuSansCondensed-Bold.ttf)}}*{{margin:0;padding:0;box-sizing:border-box}}html,body{{width:1920px;height:1080px;overflow:hidden;background:#101c19}}#root{{width:100%;height:100%;position:relative}}.clip{{position:absolute;inset:0}}</style></head><body><div id="root" data-composition-id="master" data-duration="50" data-fps="30" data-width="1920" data-height="1080">{root}</div><script>const tl=gsap.timeline({{paused:true}});{seamTweens}window.__timelines.master=tl;</script></body></html>'
(P/'index.html').write_text(html)
texts.extend([dict(id='opening-copy',text='CLASS IS OVER.',startFrame=0,durationFrames=45,kind='title'),dict(id='payoff-copy',text='6 FIGHTERS. ZERO CHILL.',startFrame=276,durationFrames=74,kind='title'),dict(id='rank-title',text='RANKED',startFrame=1106,durationFrames=42,kind='title'),dict(id='rank-qualifier',text='CONCEPT PREVIEW',startFrame=1100,durationFrames=200,kind='badge'),dict(id='rank-rise',text='WHO WILL RISE?',startFrame=1238,durationFrames=48,kind='title'),dict(id='endcard-url',text='afp.mclement.ch/game',startFrame=1365,durationFrames=135,kind='title')])
manifest=dict(fps=30,frames=1500,duration=50,bpm=144,beats=120,scenes=scenes,texts=texts,voice=voice,sourceRetiming=shots,endcard=dict(startFrame=1365,durationFrames=135))
(P/'timing-manifest.json').write_text(json.dumps(manifest,indent=2))
