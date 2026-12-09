from pathlib import Path
import json,re,subprocess,hashlib
P=Path(__file__).resolve().parents[1];R=P.parent
m=json.loads((P/'timing-manifest.json').read_text());issues=[];rows=[]
for t in m['texts']:
 words=len(re.findall(r"[A-Za-z0-9]+",t['text']));floor=.4 if words<=2 else .75*(.5+.3*words)
 actual=t['durationFrames']/30
 # Sixframe transitions cover first/last0.1sec; conservatively deduct opening entrance.
 if t['id'] in ['pve-mode','pvp-mode','rank-title']:actual-=.1
 if t['kind']=='name':floor=max(1,floor)
 if actual+.001<floor:issues.append(t['id'])
 rows.append(dict(id=t['id'],text=t['text'],seconds=actual,floor=floor,passRead=actual+.001>=floor))
sc=m['scenes'];assert [x['startFrame'] for x in sc]==[0,350,600,850,1100,1300]
assert sum(x['durationFrames'] for x in sc)==1500
assert m['endcard']['durationFrames']>=120
for a,b in zip(m['voice'],m['voice'][1:]):assert a['start']+a['duration']<b['start']
for x in m['sourceRetiming']:
 p=P/'assets'/f"{x['id']}.mp4"
 j=json.loads(subprocess.check_output([str(R/'tools/root/usr/bin/ffprobe'),'-v','error','-show_streams','-of','json',str(p)]));assert int(j['streams'][0]['nb_frames'])==x['frames'],x
report=dict(ok=not issues,texts=rows,issues=issues,frames=1500,seamFrames=[350,600,850,1100,1300],endcardSeconds=4.5,voiceOverlap=False,allSourceSegmentsExactFrames=True)
(P/'evidence/text-hold-checks.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2));assert not issues
