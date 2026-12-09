from pathlib import Path
import subprocess,json
import numpy as np
P=Path(__file__).resolve().parents[1];FF=P.parent/'tools/root/usr/bin/ffmpeg';f=P/'renders/hsg_battle_arena_promo_master.mp4'
b=subprocess.check_output([str(FF),'-v','error','-i',str(f),'-vf','scale=160:90','-an','-f','rawvideo','-pix_fmt','rgb24','-']);a=np.frombuffer(b,np.uint8).reshape(-1,90,160,3).astype(float);shots=json.loads((P/'evidence/shot-frame-ranges.json').read_text());rows=[]
for s in shots:
 lo=s['startFrame'];hi=s['endFrame'];seq=a[lo:hi];d=np.abs(np.diff(seq,axis=0)).mean(axis=(1,2,3));unique=len(set(x.astype(np.uint8).tobytes()for x in seq));rows.append(dict(**s,uniqueDownscaledFrames=unique,maxConsecutiveMeanRGB=float(d.max()),meanConsecutiveRGB=float(d.mean()),moving=unique>1))
assert all(x['moving']for x in rows)
(P/'evidence/encoded-motion.json').write_text(json.dumps(dict(ok=True,shots=rows),indent=2));print('all',len(rows),'native shot windows have moving encoded frames')
