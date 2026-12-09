"""Extend approved original score on global 48k sample clock, emit ONLY authorized seconds25–30 with final resolve."""
import numpy as np,wave,json,hashlib
from pathlib import Path
P=Path(__file__).resolve().parents[1];sr=48000;N=sr*30;rng=np.random.default_rng(144);music=np.zeros((N,2))
def add(arr,sig,start,gain=1,pan=0):
 i=round(start*sr);n=min(len(sig),len(arr)-i)
 if n>0:arr[i:i+n,0]+=sig[:n]*gain*(1-pan*.35);arr[i:i+n,1]+=sig[:n]*gain*(1+pan*.35)
def time(d):return np.arange(round(d*sr))/sr
beat=60/144
# First12 beats exactly reproduce Clip1 generator and RNG sequence. Next12 are continuation, not restart.
for k in range(72):
 s=k*beat;t=time(.34);add(music,np.sin(2*np.pi*(46*t+7*(1-np.exp(-t*35))))*np.exp(-t*17),s,.34)
 freq=[73.416,73.416,65.406,87.307][(k//3)%4];t=time(.30);bass=(np.sin(2*np.pi*freq*t)+.24*np.sin(2*np.pi*freq*2*t))*np.minimum(t/.008,1)*np.exp(-t*10);add(music,bass,s,.19)
 if k%2==1:
  t=time(.18);noise=rng.normal(0,1,len(t));add(music,(noise-np.roll(noise,1))*np.exp(-t*29),s,.10)
 for off in [0,.5]:
  t=time(.052);n=rng.normal(0,1,len(t));add(music,(n-np.roll(n,1))*np.exp(-t*90),s+off*beat,.028,(-1 if k%2 else 1)*.6)
for j,f in enumerate([146.832,174.614,220.]):
 t=time(30);env=np.minimum(t/.25,1)*(.45+.55*np.minimum(t,5)/5)
 add(music,(np.sin(2*np.pi*f*t)+.13*np.sin(2*np.pi*f*2*t))*env,0,.025,[-.8,0,.8][j])
previous=music[sr*20:sr*25].copy()
with wave.open(str(P.parent/'clip5/assets/music-144bpm-global20-25.wav'),'rb')as w:old=w.readframes(w.getnframes())
assert (np.clip(previous,-1,1)*32767).astype('<i2').tobytes()==old
music=music[sr*25:].copy();fx=np.zeros_like(music);trans=np.zeros_like(music)
t=time(5);fade=np.where(t<2.3,1,np.maximum(0,1-(t-2.3)/.16));music*=fade[:,None]
resolve=np.zeros_like(music)
for j,f in enumerate([73.416,146.832,174.614,220.,293.664]):
 tt=time(2.7);env=np.minimum(tt/.012,1)*np.exp(-tt*2.1)
 add(resolve,(np.sin(2*np.pi*f*tt)+.11*np.sin(2*np.pi*f*2*tt))*env,2.3,.085,[-.5,.5,-.7,.7,0][j])
for delay,gain in [(.071,.17),(.113,.13),(.179,.10),(.263,.07),(.397,.05)]:
 shift=round(delay*sr);resolve[shift:]+=resolve[:-shift].copy()*gain
music+=resolve;music*=np.minimum(1,np.maximum(0,(5-t)/.18))[:,None]
rng=np.random.default_rng(146)
for onset in [.05,.4,.8,1.2,2.3]:
 tt=time(.28);add(fx,np.sin(2*np.pi*(48*tt+4*(1-np.exp(-tt*24))))*np.exp(-tt*17),onset,.22)
 tt=time(.10);noise=rng.normal(0,1,len(tt));add(fx,(noise-np.roll(noise,1))*np.exp(-tt*40),onset,.055)
for onset,f in [(2.3,880),(2.38,1100),(2.46,1320)]:
 tt=time(.4);add(trans,np.sin(2*np.pi*f*tt)*np.exp(-tt*14),onset,.035)
def save(name,a):
 with wave.open(str(P/'assets'/name),'wb')as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.clip(a,-1,1)*32767).astype('<i2').tobytes())
save('music-144bpm-global25-30.wav',music);save('action-effects.wav',fx);save('transition-effects.wav',trans)
from subprocess import run
FF=P.parent/'tools/root/usr/bin/ffmpeg'
run([str(FF),'-v','error','-y','-i',str(P/'assets/music-144bpm-global25-30.wav'),'-i',str(P/'assets/announcer.wav'),'-filter_complex','[1:a]adelay=1250|1250,apad,atrim=duration=5[v];[0:a]equalizer=f=1000:t=q:w=1:g=-3,equalizer=f=2500:t=q:w=1:g=-4[m];[m][v]sidechaincompress=threshold=0.018:ratio=4:attack=25:release=220:makeup=1:mix=1[out]','-map','[out]','-t','5','-c:a','pcm_s16le',str(P/'assets/music-carved.wav')],check=True)
(P/'evidence/audio-continuity.json').write_text(json.dumps({'bpm':144,'sampleRate':sr,'globalStartSample':1200000,'globalEndSample':1440000,'beats':[60,72],'previousClip5RawReproducedExactly':True,'globalPhase':True,'resolveLocal':2.3,'reverbTailFadeEnds':5,'voiceStart':1.25,'carve':'Established offline3dB1kHz/4dB2.5kHz spectrum carve plus voice-driven compression; raw stem separate'},indent=2))
