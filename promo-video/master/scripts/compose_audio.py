"""Extend original seed144 score to120beats; native VO unchanged, original SFX aligned to new edits."""
import numpy as np,wave,json,subprocess
from pathlib import Path
P=Path(__file__).resolve().parents[1];R=P.parent;sr=48000;N=50*sr
rng=np.random.default_rng(144);music=np.zeros((N,2));fx=np.zeros_like(music);trans=np.zeros_like(music);voice=np.zeros_like(music)
def time(d):return np.arange(round(d*sr))/sr
def add(arr,sig,start,gain=1,pan=0):
 i=round(start*sr);n=min(len(sig),len(arr)-i)
 if n>0:arr[i:i+n,0]+=sig[:n]*gain*(1-pan*.35);arr[i:i+n,1]+=sig[:n]*gain*(1+pan*.35)
beat=60/144
for k in range(120):
 s=k*beat;t=time(.34);add(music,np.sin(2*np.pi*(46*t+7*(1-np.exp(-t*35))))*np.exp(-t*17),s,.34)
 freq=[73.416,73.416,65.406,87.307][(k//3)%4];t=time(.30);bass=(np.sin(2*np.pi*freq*t)+.24*np.sin(2*np.pi*freq*2*t))*np.minimum(t/.008,1)*np.exp(-t*10);add(music,bass,s,.19)
 if k%2==1:
  t=time(.18);noise=rng.normal(0,1,len(t));add(music,(noise-np.roll(noise,1))*np.exp(-t*29),s,.10)
 for off in [0,.5]:
  t=time(.052);noise=rng.normal(0,1,len(t));add(music,(noise-np.roll(noise,1))*np.exp(-t*90),s+off*beat,.028,(-1 if k%2 else 1)*.6)
for j,f in enumerate([146.832,174.614,220.]):
 t=time(50);env=np.minimum(t/.25,1)*(.45+.55*np.minimum(t,5)/5)
 add(music,(np.sin(2*np.pi*f*t)+.13*np.sin(2*np.pi*f*2*t))*env,0,.025,[-.8,0,.8][j])
# Arrange dynamics by story, not a looped five-second mix. Breath at Ranked, resolve under stable CTA.
t=time(50);arrange=np.interp(t,[0,9,11.66,20,28.33,36.66,38,43.33,45.5,45.8,50],[.90,1,1,1.06,1.10,.76,.86,1.10,1,.0,.0]);music*=arrange[:,None]
resolve=np.zeros_like(music)
for j,f in enumerate([73.416,146.832,174.614,220.,293.664]):
 tt=time(4.5);env=np.minimum(tt/.012,1)*np.exp(-tt*1.65);add(resolve,(np.sin(2*np.pi*f*tt)+.11*np.sin(2*np.pi*f*2*tt))*env,45.5,.085,[-.5,.5,-.7,.7,0][j])
for delay,g in [(.071,.17),(.113,.13),(.179,.10),(.263,.07),(.397,.05)]:
 shift=round(delay*sr);resolve[shift:]+=resolve[:-shift].copy()*g
music+=resolve;music*=np.minimum(1,np.maximum(0,(50-t)/.18))[:,None]
# Original six voice files exactly once, no speech retiming.
starts=[9,12.2,20.6,28.7,37.2,44.5]
for i,s in enumerate(starts,1):
 with wave.open(str(P/f'assets/vo-{i}.wav'),'rb')as w:
  a=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,w.getnchannels()).astype(float)/32768;rate=w.getframerate()
 if rate!=sr:
  old=np.arange(len(a))/rate;new=np.arange(round(len(a)*sr/rate))/sr;a=np.stack([np.interp(new,old,a[:,c])for c in range(a.shape[1])],1)
 if a.shape[1]==1:a=np.repeat(a,2,axis=1)
 q=round(s*sr);voice[q:q+len(a)]+=a
rng=np.random.default_rng(146)
# One event per shot/contact, rather than layering all six transition stems.
events=[0,1.5,2.7,3.9,5.1,6.8,8,9.2,11.6667,13.6667,14.6667,16.6667,17.8667,20,22,23,25,26.6,28.3333,29.4333,30.4333,31.7667,33.2667,34.7667,36.6667,38.2667,39.6667,40.2,40.7333,43.3333,43.7333,44.1333,44.5333,45.5]
for n,onset in enumerate(events):
 tt=time(.24);add(fx,np.sin(2*np.pi*(48*tt+4*(1-np.exp(-tt*24))))*np.exp(-tt*17),onset,.17 if n%3 else .22)
 tt=time(.10);noise=rng.normal(0,1,len(tt));add(fx,(noise-np.roll(noise,1))*np.exp(-tt*40),onset,.045)
for onset in [11.5,19.85,28.18,36.5,43.18]:
 tt=time(.22);noise=rng.normal(0,1,len(tt));add(trans,noise*np.sin(np.pi*tt/.22)**2,onset,.035)
for onset,f in [(45.5,880),(45.58,1100),(45.66,1320)]:
 tt=time(.4);add(trans,np.sin(2*np.pi*f*tt)*np.exp(-tt*14),onset,.035)
def save(name,a):
 with wave.open(str(P/'assets'/name),'wb')as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.clip(a,-1,1)*32767).astype('<i2').tobytes())
save('music-raw-144bpm.wav',music);save('action-effects.wav',fx);save('transition-effects.wav',trans);save('voice-guide.wav',voice)
# Established offline frequency carve plus actual full narration envelope (helper unavailable previously).
subprocess.run([str(R/'tools/root/usr/bin/ffmpeg'),'-v','error','-y','-i',str(P/'assets/music-raw-144bpm.wav'),'-i',str(P/'assets/voice-guide.wav'),'-filter_complex','[0:a]equalizer=f=1000:t=q:w=1:g=-3,equalizer=f=2500:t=q:w=1:g=-4[m];[m][1:a]sidechaincompress=threshold=0.018:ratio=4:attack=25:release=220:makeup=1:mix=1,apad=whole_dur=50,atrim=duration=50[out]','-map','[out]','-t','50','-c:a','pcm_s16le',str(P/'assets/music-carved.wav')],check=True)
(P/'evidence/audio-authoring.json').write_text(json.dumps(dict(bpm=144,samples=N,beats=120,bars=30,originalSeed=144,voiceStarts=starts,voiceSpeed=1,events=events,resolve=45.5,reverbFadeEnd=50,carve='offline spectral EQ plus all-six-voice-driven sidechain; raw stem retained'),indent=2))
