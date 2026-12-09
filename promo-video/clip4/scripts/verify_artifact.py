import json,subprocess,hashlib,math,wave
from pathlib import Path
import numpy as np
P=Path(__file__).resolve().parents[1];R=P.parent;ff=str(R/'tools/root/usr/bin/ffmpeg');probe=str(R/'tools/root/usr/bin/ffprobe');F=P/'renders/04_three_arenas-review-draft.mp4'
j=json.loads(subprocess.check_output([probe,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(F)]));v=next(s for s in j['streams']if s['codec_type']=='video');a=next(s for s in j['streams']if s['codec_type']=='audio')
assert (v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',150);assert float(j['format']['duration'])==5;assert a['codec_name']=='aac'
files=sorted((P/'assets/renders').glob('[0-9]*.png'));digests=[hashlib.sha256(p.read_bytes()).hexdigest()for p in files];assert len(files)==69;assert len(set(digests))==69
frames=[0,12,27,45,60,68,69,80,93,105,117,129,137,145,149];sel="select='"+'+'.join('eq(n,%d)'%n for n in frames)+"'"
(P/'evidence/final-frames').mkdir(exist_ok=True)
subprocess.run([ff,'-v','error','-y','-i',str(F),'-vf',sel,'-fps_mode','vfr',str(P/'evidence/final-frames/%02d.png')],check=True)
subprocess.run([ff,'-v','error','-y','-i',str(F),'-vf',sel+',scale=640:360,tile=3x5','-frames:v','1',str(P/'evidence/final-contact-sheet.jpg')],check=True)
raw=subprocess.check_output([ff,'-v','error','-i',str(F),'-vf','scale=320:180','-f','rawvideo','-pix_fmt','rgb24','-']);ims=np.frombuffer(raw,dtype=np.uint8).reshape(150,180,320,3)
stats=[{'frame':n,'time':n/30,'meanRGB':[round(float(x),2)for x in ims[n].mean(axis=(0,1))],'std':round(float(ims[n].std()),2)}for n in frames]
assert all(ims[n].std()>12 for n in [12,27,45,60,69,80,93,105,117,129])
# Encoded moving image evidence (not aesthetic review).
motion=[float(np.abs(ims[n].astype(float)-ims[n-1].astype(float)).mean())for n in range(1,150)]
assert all(sum(motion[lo:hi])>5 for lo,hi in [(18,68),(69,92),(93,116),(118,136)])
last=subprocess.check_output([ff,'-v','error','-i',str(R/'clip3/renders/03_pvp_make_it_personal-review-draft.mp4'),'-vf',"select='eq(n,149)',scale=320:180",'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);prev=np.frombuffer(last,dtype=np.uint8).reshape(180,320,3)
# Same circular graphic position but different actual scene: document seam, don't claim pixel equality.
seam=float(np.abs(prev.astype(float)-ims[0].astype(float)).mean());beam=ims[149,:,158:162].mean();edges=np.concatenate([ims[149,:,:100].ravel(),ims[149,:,220:].ravel()]).mean();assert beam>edges+100,(beam,edges)
audio=np.frombuffer(subprocess.check_output([ff,'-v','error','-i',str(F),'-vn','-f','f32le','-ac','2','-ar','48000','-']),dtype='<f4');peak=float(np.max(np.abs(audio)));assert peak<1
continuity=[]
for line in (P/'evidence/previous-clips-before.sha256').read_text().splitlines():
 h,path=line.split('  ',1);actual=hashlib.sha256((R/path).resolve().read_bytes()).hexdigest();assert h==actual,path;continuity.append({'path':path,'sha256':h,'unchanged':True})
# Full previous project baseline saved by discovery, excluding explicit tracker/current clip4.
baseline=json.loads((P/'evidence/frozen-project-before.json').read_text());changed=[path for path,h in baseline.items() if not (R/path).exists() or hashlib.sha256((R/path).read_bytes()).hexdigest()!=h];assert not changed,changed;(P/'evidence/preservation-final.json').write_text(json.dumps({'ok':True,'filesChecked':len(baseline),'changed':changed},indent=2))
report={'ok':True,'artifact':str(F),'bytes':F.stat().st_size,'sha256':hashlib.sha256(F.read_bytes()).hexdigest(),'dimensions':[1920,1080],'fps':v['r_frame_rate'],'decodedFrames':150,'duration':5,'audioCodec':a['codec_name'],'audioPeakLinear':peak,'audioPeakDbFS':20*math.log10(peak),'clippedSamples':int((np.abs(audio)>=1).sum()),'nativeMensaFrames':69,'uniqueNativeMensaFrames':len(set(digests)),'adoptedAnimatedInserts':'exact approved native Clip2/3 source, new editorial excerpts','seamMeanAbsoluteRGBError':seam,'seamType':'circular center/radius matchcut, not identical scenes','finalBeamCenterMean':float(beam),'finalBeamEdgesMean':float(edges),'frames':stats,'encodedFrameDifferences':motion,'continuity':continuity,'visualInspection':'view_image denied media path; no relocation/browser bypass, numerical/geometry checks only. Parent/user visual review required','audioAudition':'not heard'}
(P/'evidence/artifact-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:report[k]for k in ['ok','artifact','sha256','decodedFrames','duration','audioPeakDbFS','clippedSamples']},indent=2))
