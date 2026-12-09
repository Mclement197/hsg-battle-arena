from pathlib import Path
import subprocess,json,hashlib,sys
import numpy as np
from PIL import Image,ImageDraw
P=Path(__file__).resolve().parents[1];R=P.parent;FF=str(R/'tools/root/usr/bin/ffmpeg');FP=str(R/'tools/root/usr/bin/ffprobe');f=P/'renders/hsg_battle_arena_promo_master.mp4'
j=json.loads(subprocess.check_output([FP,'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(f)]));v=next(s for s in j['streams']if s['codec_type']=='video');a=next(s for s in j['streams']if s['codec_type']=='audio')
assert(v['width'],v['height'],v['r_frame_rate'],int(v['nb_read_frames']))==(1920,1080,'30/1',1500)
assert abs(float(j['format']['duration'])-50)<.002
raw=subprocess.check_output([FF,'-v','error','-i',str(f),'-an','-vf','scale=320:180','-f','rawvideo','-pix_fmt','rgb24','-']);frames=np.frombuffer(raw,np.uint8).reshape(-1,180,320,3)
assert len(frames)==1500
# Ending must be135fully identical encoded frames (allow codec quantization<1RGB).
last=frames[1365:];delta=np.abs(last.astype(float)-last[0]).mean(axis=(1,2,3));assert delta.max()<1
black=[int(i)for i,x in enumerate(frames)if x.max()<8];assert not black
frozen=json.loads((P/'evidence/frozen-before.json').read_text());changed=[s for s,h in frozen.items()if not(R/s).exists()or hashlib.sha256((R/s).read_bytes()).hexdigest()!=h];assert not changed,changed[:10]
snd=subprocess.check_output([FF,'-v','error','-i',str(f),'-vn','-f','f32le','-ac','2','-ar','48000','-']);snd=np.frombuffer(snd,'<f4');peak=float(np.max(np.abs(snd)));clipped=int((np.abs(snd)>=1).sum());assert clipped==0
endpeak=float(np.max(np.abs(snd[-4800:])))
# Every section seam actual before/after/crossing frames, plus midpoint and keynames.
sel=[0,30,62,98,134,177,221,257,310,349,350,351,410,475,550,599,600,601,660,725,800,849,850,851,900,975,1030,1099,1100,1101,1145,1195,1260,1299,1300,1301,1336,1364,1365,1430,1499]
out=P/'evidence/final-frames';out.mkdir(exist_ok=True);sheet=Image.new('RGB',(1280,((len(sel)+3)//4)*210),'#101c19');draw=ImageDraw.Draw(sheet)
for k,i in enumerate(sel):
 im=Image.fromarray(frames[i]);im.save(out/f'{i:04}.png');x=(k%4)*320;y=(k//4)*210;sheet.paste(im,(x,y));draw.text((x+8,y+182),f'frame {i} / {i/30:.3f}s',fill='white')
sheet.save(P/'evidence/final-contact-sheet.jpg',quality=92)
seams=[]
for i in [350,600,850,1100,1300,1365]:seams.append(dict(frame=i,beforeAfterMeanRGB=float(np.abs(frames[i].astype(float)-frames[i-1]).mean()),beforeMean=float(frames[i-1].mean()),afterMean=float(frames[i].mean())))
unique={}
for d in (P/'assets/renders').iterdir():
 if d.is_dir():
  hs=[hashlib.sha256(q.read_bytes()).hexdigest()for q in d.glob('*.png')];unique[d.name]=dict(frames=len(hs),unique=len(set(hs)))
report=dict(ok=True,path=str(f),bytes=f.stat().st_size,sha256=hashlib.sha256(f.read_bytes()).hexdigest(),duration=float(j['format']['duration']),width=v['width'],height=v['height'],fps=v['r_frame_rate'],frames=1500,audioCodec=a['codec_name'],audioSamplePeakDB=20*np.log10(peak),clippedSamples=clipped,last50msPeakDB=20*np.log10(max(endpeak,1e-12)),endcardFrames=135,endcardMaxMeanRGBDelta=float(delta.max()),blackFrames=black,preservedFiles=len(frozen),changedFrozenFiles=changed,nativeHeroFrames=unique,seams=seams)
(P/'evidence/artifact-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
