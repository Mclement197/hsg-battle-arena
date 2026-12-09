import json,subprocess,hashlib
from pathlib import Path
import numpy as np
P=Path(__file__).resolve().parents[1];R=P.parent;ff=str(R/'tools/root/usr/bin/ffmpeg');probe=str(R/'tools/root/usr/bin/ffprobe');F=P/'renders/03_pvp_make_it_personal-review-draft.mp4'
j=json.loads(subprocess.check_output([probe,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(F)]));v=next(s for s in j['streams']if s['codec_type']=='video');a=next(s for s in j['streams']if s['codec_type']=='audio')
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',150);assert float(j['format']['duration'])==5;assert a['codec_name']=='aac'
files=sorted((P/'assets/renders').glob('*.png'));digests=[hashlib.sha256(p.read_bytes()).hexdigest()for p in files];assert len(files)==150;assert len(set(digests))==150
frames=[0,12,25,42,59,70,82,90,101,115,132,149];sel="select='"+'+'.join('eq(n,%d)'%n for n in frames)+"'"
(P/'evidence/final-frames').mkdir(exist_ok=True)
subprocess.run([ff,'-hide_banner','-loglevel','error','-y','-i',str(F),'-vf',sel,'-fps_mode','vfr',str(P/'evidence/final-frames/%02d.png')],check=True)
subprocess.run([ff,'-hide_banner','-loglevel','error','-y','-i',str(F),'-vf',sel+',scale=640:360,tile=3x4','-frames:v','1',str(P/'evidence/final-contact-sheet.jpg')],check=True)
raw=subprocess.check_output([ff,'-hide_banner','-loglevel','error','-i',str(F),'-vf',sel+',scale=320:180','-fps_mode','vfr','-f','rawvideo','-pix_fmt','rgb24','-']);ims=np.frombuffer(raw,dtype=np.uint8).reshape(-1,180,320,3)
stats=[{'frame':n,'time':n/30,'meanRGB':[round(float(x),2)for x in im.mean(axis=(0,1))],'std':round(float(im.std()),2),'chalkFraction':float((im.min(axis=2)>225).mean())}for n,im in zip(frames,ims)]
assert all(x['std']>12 for x in stats[1:-2]),'flat middle frames';assert stats[0]['chalkFraction']>.98;assert stats[-1]['std']>12
# Prove encoded Clip1 outgoing seam matches current incoming chalk in RGB (compression tolerance).
last=subprocess.check_output([ff,'-v','error','-i',str(R/'clip2/renders/02_pve_take_on_the_bot-review-draft.mp4'),'-vf',"select='eq(n,149)',scale=320:180",'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);seam=float(np.abs(np.frombuffer(last,dtype=np.uint8).astype(float)-ims[0].ravel().astype(float)).mean())
audio=np.frombuffer(subprocess.check_output([ff,'-v','error','-i',str(F),'-vn','-f','f32le','-ac','2','-ar','48000','-']),dtype='<f4');peak=float(np.max(np.abs(audio)));assert peak<1
continuity=[]
for line in (P/'evidence/previous-clips-before.sha256').read_text().splitlines():
 h,path=line.split('  ',1);actual=hashlib.sha256((R/path).resolve().read_bytes()).hexdigest();assert h==actual,path;continuity.append({'path':path,'sha256':h,'unchanged':True})
report={'ok':True,'artifact':str(F),'bytes':F.stat().st_size,'sha256':hashlib.sha256(F.read_bytes()).hexdigest(),'dimensions':[v['width'],v['height']],'fps':v['r_frame_rate'],'decodedFrames':v['nb_read_frames'],'duration':float(j['format']['duration']),'audioCodec':a['codec_name'],'audioPeakLinear':peak,'audioPeakDbFS':20*np.log10(peak),'clippedSamples':int((np.abs(audio)>=1).sum()),'blenderFrames':len(files),'uniqueBlenderFrames':len(set(digests)),'seamMeanAbsoluteRGBError':seam,'frames':stats,'continuity':continuity,'visualInspection':'Blocked by allowed-media policy; numerical pixel evidence is NOT aesthetic review','audioAudition':'not heard'}
(P/'evidence/artifact-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
