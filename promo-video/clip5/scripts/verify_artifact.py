import json,subprocess,hashlib,math
from pathlib import Path
import numpy as np
P=Path(__file__).resolve().parents[1];R=P.parent;ff=str(R/'tools/root/usr/bin/ffmpeg');probe=str(R/'tools/root/usr/bin/ffprobe');F=P/'renders/05_ranked_concept_preview-review-draft.mp4'
j=json.loads(subprocess.check_output([probe,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(F)]));v=next(s for s in j['streams']if s['codec_type']=='video');a=next(s for s in j['streams']if s['codec_type']=='audio')
assert(v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',150);assert float(j['format']['duration'])==5;assert a['codec_name']=='aac'
files=sorted((P/'assets/renders').glob('[0-9]*.png'));digests=[hashlib.sha256(p.read_bytes()).hexdigest()for p in files];assert len(files)==75 and len(set(digests))==75
frames=[0,6,15,24,36,48,59,60,66,73,79,86,92,99,111,128,135,144,149];sel="select='"+'+'.join('eq(n,%d)'%n for n in frames)+"'"
(P/'evidence/final-frames').mkdir(exist_ok=True)
subprocess.run([ff,'-v','error','-y','-i',str(F),'-vf',sel,'-fps_mode','vfr',str(P/'evidence/final-frames/%02d.png')],check=True)
subprocess.run([ff,'-v','error','-y','-i',str(F),'-vf',sel+',scale=640:360,tile=4x5','-frames:v','1',str(P/'evidence/final-contact-sheet.jpg')],check=True)
raw=subprocess.check_output([ff,'-v','error','-i',str(F),'-vf','scale=320:180','-f','rawvideo','-pix_fmt','rgb24','-']);ims=np.frombuffer(raw,dtype=np.uint8).reshape(150,180,320,3)
motion=[float(np.abs(ims[n].astype(float)-ims[n-1].astype(float)).mean())for n in range(1,150)]
assert all(sum(motion[lo:hi])>1 for lo,hi in [(0,23),(24,58),(60,71),(73,84),(86,97),(99,127),(129,148)])
last=subprocess.check_output([ff,'-v','error','-i',str(R/'clip4/renders/04_three_arenas-review-draft.mp4'),'-vf',"select='eq(n,149)',scale=320:180",'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);prev=np.frombuffer(last,dtype=np.uint8).reshape(180,320,3)
seam=float(np.abs(prev.astype(float)-ims[0].astype(float)).mean())
# Core qualifier lettering crop excludes changing footage outside its opaque plate. All150frames, codec tolerance1RGB.
qual=ims[:,22:30,212:280,:].astype(float);qdiff=[float(np.abs(q-qual[0]).mean())for q in qual];assert max(qdiff)<1,max(qdiff)
audio=np.frombuffer(subprocess.check_output([ff,'-v','error','-i',str(F),'-vn','-f','f32le','-ac','2','-ar','48000','-']),dtype='<f4');peak=float(np.max(np.abs(audio)));assert peak<1
baseline=json.loads((P/'evidence/frozen-before.json').read_text());changed=[path for path,h in baseline.items()if not(R/path).exists()or hashlib.sha256((R/path).read_bytes()).hexdigest()!=h];assert not changed,changed
(P/'evidence/preservation-final.json').write_text(json.dumps({'ok':True,'filesChecked':len(baseline),'changed':changed},indent=2))
bones=[json.loads(l)['bones']for l in (P/'evidence/native-frames.jsonl').read_text().splitlines()];assert all(len({tuple(row[n])for row in bones})>20 for n in bones[0])
report={'ok':True,'artifact':str(F),'bytes':F.stat().st_size,'sha256':hashlib.sha256(F.read_bytes()).hexdigest(),'dimensions':[1920,1080],'fps':v['r_frame_rate'],'decodedFrames':150,'duration':5,'audioCodec':a['codec_name'],'audioPeakDbFS':20*math.log10(peak),'clippedSamples':int((np.abs(audio)>=1).sum()),'nativeFrames':75,'uniqueNativeFrames':75,'nativeBoneMotion':True,'seamMeanAbsoluteRGBError':seam,'seamType':'Exact prior encoded frame as incoming backing; persistent concept/cinematic qualifier introduced immediately, not identical entire frame','qualifierCropMaximumMeanDifference':max(qdiff),'encodedFrameDifferences':motion,'visualInspection':'Denied by view_image media path policy. No workaround. Human review required.','audioAudition':'Measured, not heard'}
(P/'evidence/artifact-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:report[k]for k in ['ok','artifact','sha256','decodedFrames','duration','audioPeakDbFS','clippedSamples']},indent=2))
