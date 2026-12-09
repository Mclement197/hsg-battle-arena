from pathlib import Path
import subprocess,hashlib,json
P=Path(__file__).resolve().parents[1];FF=P.parent/'tools/root/usr/bin/ffmpeg';f=P/'renders/hsg_battle_arena_promo_master.mp4'
q=subprocess.Popen([str(FF),'-v','error','-i',str(f),'-vf','select=gte(n\,1365)','-vsync','0','-f','rawvideo','-pix_fmt','rgb24','-'],stdout=subprocess.PIPE)
size=1920*1080*3;hashes=[]
while True:
 b=q.stdout.read(size)
 if not b:break
 assert len(b)==size;hashes.append(hashlib.sha256(b).hexdigest())
assert q.wait()==0;assert len(hashes)==135;assert len(set(hashes))==1
j=dict(ok=True,fullResolution=True,frames=135,seconds=4.5,uniquePixelHashes=len(set(hashes)),frameSHA256=hashes[0]);(P/'evidence/endcard-full-resolution.json').write_text(json.dumps(j,indent=2));print(j)
