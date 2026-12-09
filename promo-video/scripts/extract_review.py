import subprocess,json
from pathlib import Path
P=Path(__file__).resolve().parent.parent
ff=str(P/'tools/root/usr/bin/ffmpeg');src=str(P/'renders/clip1-review-draft.mp4')
frames=[0,22,37,52,67,82,97,117,149]
sel="select='"+'+'.join('eq(n,%d)'%n for n in frames)+"'"
subprocess.run([ff,'-hide_banner','-loglevel','error','-y','-i',src,'-vf',sel,'-fps_mode','vfr',str(P/'evidence/final-frames/%02d.png')],check=True)
subprocess.run([ff,'-hide_banner','-loglevel','error','-y','-i',src,'-vf',sel+',scale=640:360,tile=3x3','-frames:v','1',str(P/'evidence/final-contact-sheet.jpg')],check=True)
# Decode the selected deliverable frames to RGB for objective image inspection.
raw=subprocess.check_output([ff,'-hide_banner','-loglevel','error','-i',src,'-vf',sel+',scale=320:180','-fps_mode','vfr','-f','rawvideo','-pix_fmt','rgb24','-'])
import numpy as np
ims=np.frombuffer(raw,dtype=np.uint8).reshape(-1,180,320,3)
report=[]
for n,im in zip(frames,ims):
 report.append({'frame':n,'time':round(n/30,4),'meanRGB':[round(float(x),2) for x in im.mean(axis=(0,1))],'std':round(float(im.std()),2),'blackPixelFraction':round(float((im.max(axis=2)<10).mean()),4),'whitePixelFraction':round(float((im.min(axis=2)>225).mean()),4)})
assert len(ims)==9
assert all(x['std']>12 for x in report[1:8]),'blank/flat hero frame'
assert report[-1]['whitePixelFraction']>.95,'chalk wipe did not cover final frame'
(P/'evidence/frame-inspection.json').write_text(json.dumps({'type':'objective pixel inspection; not a visual aesthetic review','frames':report},indent=2));print(json.dumps(report,indent=2))
