import json,subprocess,hashlib
from pathlib import Path
P=Path(__file__).resolve().parent.parent
F=P/'renders/clip1-review-draft.mp4'
probe=json.loads(subprocess.check_output([str(P/'tools/root/usr/bin/ffprobe'),'-v','error','-count_frames','-show_streams','-show_format','-of','json',str(F)]))
v=next(s for s in probe['streams'] if s['codec_type']=='video');a=next(s for s in probe['streams'] if s['codec_type']=='audio')
assert (v['width'],v['height'])==(1920,1080)
assert v['r_frame_rate']=='30/1';assert int(v['nb_read_frames'])==150
assert abs(float(probe['format']['duration'])-5)<.001
assert a['codec_name']=='aac';assert v['codec_name']=='h264'
shots={}
for name,n in [('luca',15),('free-rider',15),('tryhard',15),('assessie',15),('trischli',15),('teacher',15),('lineup',33)]:
 files=sorted((P/'assets/renders'/name).glob('*.png'))
 assert len(files)==n,(name,len(files));digests=[hashlib.sha256(p.read_bytes()).hexdigest() for p in files]
 assert len(set(digests))==n,(name,'duplicate image frame')
 shots[name]={'sourceFrames':n,'uniqueImageHashes':len(set(digests))}
report={'artifact':str(F),'bytes':F.stat().st_size,'sha256':hashlib.sha256(F.read_bytes()).hexdigest(),'width':v['width'],'height':v['height'],'fps':v['r_frame_rate'],'frames':int(v['nb_read_frames']),'duration':float(probe['format']['duration']),'videoCodec':v['codec_name'],'audioCodec':a['codec_name'],'shots':shots,'visualReview':'pending; tool path policy denied image inspection','audioReview':'signal measured; not auditioned'}
(P/'evidence/artifact-verification.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
