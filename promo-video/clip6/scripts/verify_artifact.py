import json,subprocess,hashlib,math
from pathlib import Path
import numpy as np
P=Path(__file__).resolve().parents[1];R=P.parent;ff=str(R/'tools/root/usr/bin/ffmpeg');probe=str(R/'tools/root/usr/bin/ffprobe');F=P/'renders/06_your_campus_your_battle-review-draft.mp4'
j=json.loads(subprocess.check_output([probe,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(F)]));v=next(s for s in j['streams']if s['codec_type']=='video');a=next(s for s in j['streams']if s['codec_type']=='audio')
assert(v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',150);assert float(j['format']['duration'])==5;assert a['codec_name']=='aac'
frames=[0,5,11,12,18,23,24,30,35,36,45,54,68,69,81,99,120,135,149];sel="select='"+'+'.join('eq(n,%d)'%n for n in frames)+"'"
(P/'evidence/final-frames').mkdir(exist_ok=True)
subprocess.run([ff,'-v','error','-y','-i',str(F),'-vf',sel,'-fps_mode','vfr',str(P/'evidence/final-frames/%02d.png')],check=True)
subprocess.run([ff,'-v','error','-y','-i',str(F),'-vf',sel+',scale=640:360,tile=4x5','-frames:v','1',str(P/'evidence/final-contact-sheet.jpg')],check=True)
raw=subprocess.check_output([ff,'-v','error','-i',str(F),'-vf','scale=320:180','-f','rawvideo','-pix_fmt','rgb24','-']);ims=np.frombuffer(raw,dtype=np.uint8).reshape(150,180,320,3)
motion=[float(np.abs(ims[n].astype(float)-ims[n-1].astype(float)).mean())for n in range(1,150)]
assert all(sum(motion[lo:hi])>1 for lo,hi in [(0,10),(12,22),(24,34),(36,67)])
cardDiff=[float(np.abs(x.astype(float)-ims[69].astype(float)).mean())for x in ims[69:]];assert max(cardDiff)<1,max(cardDiff)
last=subprocess.check_output([ff,'-v','error','-i',str(R/'clip5/renders/05_ranked_concept_preview-review-draft.mp4'),'-vf',"select='eq(n,149)',scale=320:180",'-frames:v','1','-f','rawvideo','-pix_fmt','rgb24','-']);prev=np.frombuffer(last,dtype=np.uint8).reshape(180,320,3);seam=float(np.abs(prev.astype(float)-ims[0].astype(float)).mean())
audio=np.frombuffer(subprocess.check_output([ff,'-v','error','-i',str(F),'-vn','-f','f32le','-ac','2','-ar','48000','-']),dtype='<f4').reshape(-1,2);peak=float(np.max(np.abs(audio)));assert peak<1
ending=audio[round(4.95*48000):round(5*48000)];endPeak=float(np.max(np.abs(ending)));assert endPeak<.003
baseline=json.loads((P/'evidence/frozen-before.json').read_text());changed=[path for path,h in baseline.items()if not(R/path).exists()or hashlib.sha256((R/path).read_bytes()).hexdigest()!=h];assert not changed,changed
rows=[json.loads(l)for l in (P/'evidence/native-frames.jsonl').read_text().splitlines()];geometry={}
for mode,total in [('library',12),('lineup',33)]:
 r=[x for x in rows if x['mode']==mode];files=sorted((P/'assets/renders'/mode).glob('[0-9]*.png'));assert len(files)==total;assert len({hashlib.sha256(x.read_bytes()).hexdigest()for x in files})==total
 assert all(0<h[0]<1 and 0<h[1]<1 and h[2]>0 for x in r for h in x['headsNDC'].values())
 variations={n:len({tuple(x['bones'][n])for x in r})for n in r[0]['bones']};assert all(v>5 for v in variations.values());geometry[mode]={'nativeFrames':total,'uniqueFrames':total,'boneVariations':variations,'allHeadsInFrame':True}
(P/'evidence/preservation-final.json').write_text(json.dumps({'ok':True,'filesChecked':len(baseline),'changed':changed},indent=2))
# Source reused without substitution; original paths preserved.
assert hashlib.sha256((P/'assets/trischli-source.mp4').read_bytes()).digest()==hashlib.sha256((R/'clip3/assets/trischli-battle.mp4').read_bytes()).digest()
assert hashlib.sha256((P/'assets/mensa-source.mp4').read_bytes()).digest()==hashlib.sha256((R/'clip4/assets/mensa-battle.mp4').read_bytes()).digest()
report={'ok':True,'artifact':str(F),'bytes':F.stat().st_size,'sha256':hashlib.sha256(F.read_bytes()).hexdigest(),'dimensions':[1920,1080],'fps':v['r_frame_rate'],'decodedFrames':150,'duration':5,'audioCodec':a['codec_name'],'audioPeakDbFS':20*math.log10(peak),'clippedSamples':int((np.abs(audio)>=1).sum()),'last50msPeakDbFS':20*math.log10(max(endPeak,1e-10)),'nativeGeometry':geometry,'endCardStartFrame':69,'endCardFrames':81,'endCardHoldSeconds':2.7,'endCardMaximumMeanRGBDifference':max(cardDiff),'seamMeanAbsoluteRGBError':seam,'seamType':'Intentional hard callback cut, same six-shard geometry/color/transform as prior final. Not identical entire image.','encodedFrameDifferences':motion,'visualInspection':'Denied by view_image media path policy. No workaround. Human review required.','audioAudition':'Measured, not heard'}
(P/'evidence/artifact-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps({k:report[k]for k in ['ok','artifact','sha256','decodedFrames','duration','audioPeakDbFS','clippedSamples','last50msPeakDbFS','endCardHoldSeconds']},indent=2))
