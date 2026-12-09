"""Original 144 BPM trailer excerpt. Pure synthesis, no samples or imitated recordings."""
import numpy as np, wave, json
from pathlib import Path
P=Path(__file__).resolve().parent.parent;sr=48000;N=sr*5
mix=np.zeros((N,2));rng=np.random.default_rng(144)
def add(sig,start,gain=1,pan=0):
 i=round(start*sr);n=min(len(sig),N-i)
 if n>0:mix[i:i+n,0]+=sig[:n]*gain*(1-pan*.35);mix[i:i+n,1]+=sig[:n]*gain*(1+pan*.35)
def time(d):return np.arange(round(d*sr))/sr
beat=60/144
for k in range(12):
 s=k*beat;t=time(.34)
 kick=np.sin(2*np.pi*(46*t+7*(1-np.exp(-t*35))))*np.exp(-t*17)
 add(kick,s,.34)
 # D-minor rhythmic bass, deliberately original sequence
 freq=[73.416,73.416,65.406,87.307][(k//3)%4];t=time(.30)
 bass=(np.sin(2*np.pi*freq*t)+.24*np.sin(2*np.pi*freq*2*t))*np.minimum(t/.008,1)*np.exp(-t*10)
 add(bass,s,.19)
 if k%2==1:
  t=time(.18);noise=rng.normal(0,1,len(t));hp=noise-np.roll(noise,1)
  add(hp*np.exp(-t*29),s,.10)
 for off in [0,.5]:
  t=time(.052);n=rng.normal(0,1,len(t));add((n-np.roll(n,1))*np.exp(-t*90),s+off*beat,.028,(-1 if k%2 else 1)*.6)
# sustained original harmonic tension, swell with a broad stereo bed
for j,f in enumerate([146.832,174.614,220.0]):
 t=time(5);env=np.minimum(t/.25,1)*(.45+.55*t/5)
 add((np.sin(2*np.pi*f*t)+.13*np.sin(2*np.pi*f*2*t))*env,0,.025,[-.8,0,.8][j])
# chalk contact, six original swishes and lineup impact
for s in [0,.5,1,1.5,2,2.5,3,3.5,4.6]:
 d=.09 if s==0 else .22;t=time(d);n=rng.normal(0,1,len(t));hp=n-np.roll(n,1)
 env=np.exp(-t*(70 if s==0 else 22));add(hp*env,s,.10 if s==0 else .045)
 if s==3.5:add(np.sin(2*np.pi*38*t)*np.exp(-t*14),s,.25)
# Voice window ducking; final tiny edge fade only, original musical phase kept.
t=np.arange(N)/sr;duck=np.where((t>=3.0)&(t<4.9),.47,1)
mix*=duck[:,None];mix*=np.minimum((5-t)/.035,1)[:,None]
peak=float(np.max(np.abs(mix)));mix*=.78/max(peak,.78)
with wave.open(str(P/'assets/bed-sfx-144bpm.wav'),'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.clip(mix,-1,1)*32767).astype('<i2').tobytes())
(P/'evidence/audio-synthesis.json').write_text(json.dumps({'sr':sr,'samples':N,'duration':5,'bpm':144,'beatZeroSample':0,'seed':144,'provenance':'Original additive/subtractive synthesis, no external samples; no game SFX used','peakBeforeScaling':peak},indent=2))
