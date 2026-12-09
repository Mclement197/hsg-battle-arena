"""Extend approved original score on global 48k sample clock, emit ONLY seconds10–15."""
import numpy as np,wave,json,hashlib
from pathlib import Path
P=Path(__file__).resolve().parents[1];sr=48000;N=sr*15;rng=np.random.default_rng(144);music=np.zeros((N,2))
def add(arr,sig,start,gain=1,pan=0):
 i=round(start*sr);n=min(len(sig),len(arr)-i)
 if n>0:arr[i:i+n,0]+=sig[:n]*gain*(1-pan*.35);arr[i:i+n,1]+=sig[:n]*gain*(1+pan*.35)
def time(d):return np.arange(round(d*sr))/sr
beat=60/144
# First12 beats exactly reproduce Clip1 generator and RNG sequence. Next12 are continuation, not restart.
for k in range(36):
 s=k*beat;t=time(.34);add(music,np.sin(2*np.pi*(46*t+7*(1-np.exp(-t*35))))*np.exp(-t*17),s,.34)
 freq=[73.416,73.416,65.406,87.307][(k//3)%4];t=time(.30);bass=(np.sin(2*np.pi*freq*t)+.24*np.sin(2*np.pi*freq*2*t))*np.minimum(t/.008,1)*np.exp(-t*10);add(music,bass,s,.19)
 if k%2==1:
  t=time(.18);noise=rng.normal(0,1,len(t));add(music,(noise-np.roll(noise,1))*np.exp(-t*29),s,.10)
 for off in [0,.5]:
  t=time(.052);n=rng.normal(0,1,len(t));add(music,(n-np.roll(n,1))*np.exp(-t*90),s+off*beat,.028,(-1 if k%2 else 1)*.6)
for j,f in enumerate([146.832,174.614,220.]):
 t=time(15);env=np.minimum(t/.25,1)*(.45+.55*np.minimum(t,5)/5)
 add(music,(np.sin(2*np.pi*f*t)+.13*np.sin(2*np.pi*f*2*t))*env,0,.025,[-.8,0,.8][j])
# Only current authorized excerpt emitted. No Clip3/master artifacts.
music=music[sr*10:].copy();fx=np.zeros_like(music);trans=np.zeros_like(music);rng=np.random.default_rng(145)
for s,d,g in [(.12,.15,.12),(.22,.15,.12),(1.22,.26,.075),(2.30,.20,.12),(2.52,.16,.10),(3.54,.12,.065),(3.73,.12,.065),(4.15,.20,.20)]:
 t=time(d);n=rng.normal(0,1,len(t));add(fx,(n-np.roll(n,1))*np.exp(-t*22),s,g)
 if s in [.12,.22,4.15]:add(fx,np.sin(2*np.pi*48*t)*np.exp(-t*18),s,.22)
t=time(.36);add(fx,np.sin(2*np.pi*(450*t+900*t*t))*np.sin(np.pi*t/.36)*np.exp(-t*5),1.22,.10)
for s,f in [(3.54,659.25),(3.73,880.)]:
 t=time(.23);add(fx,np.sin(2*np.pi*f*t)*np.exp(-t*17),s,.065)
for s in [4.4,4.5,4.62,4.73]:
 t=time(.20);n=rng.normal(0,1,len(t));add(trans,(n-np.roll(n,1))*np.sin(np.pi*t/.20)*np.exp(-t*12),s,.045)
def save(name,a):
 with wave.open(str(P/'assets'/name),'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(sr);w.writeframes((np.clip(a,-1,1)*32767).astype('<i2').tobytes())
save('music-144bpm-global10-15.wav',music);save('action-effects.wav',fx);save('transition-effects.wav',trans)
# Voice-aware spectral carve rendered as separate music stem, preserving raw phase-locked score.
# Carve follows actual voice RMS. Original master remains separate, no game audio touched.
import soundfile as sf
from subprocess import run
voice,vsr=sf.read(str(P/'assets/announcer.wav'));vd=len(voice)/vsr
# Explicit dynamic volume + spectrum carve in offline ffmpeg sidechain below; retain raw stem above.
FF=P.parent/'tools/root/usr/bin/ffmpeg'
cmd=[str(FF),'-hide_banner','-loglevel','error','-y','-i',str(P/'assets/music-144bpm-global10-15.wav'),'-i',str(P/'assets/announcer.wav'),'-filter_complex','[1:a]adelay=700|700,apad,atrim=duration=5[v];[0:a]equalizer=f=1000:t=q:w=1:g=-3,equalizer=f=2500:t=q:w=1:g=-4[m];[m][v]sidechaincompress=threshold=0.018:ratio=4:attack=25:release=220:makeup=1:mix=1[out]','-map','[out]','-t','5','-c:a','pcm_s16le',str(P/'assets/music-carved.wav')]
run(cmd,check=True)
(P/'evidence/audio-continuity.json').write_text(json.dumps({'bpm':144,'sampleRate':sr,'globalStartSample':480000,'globalEndSample':720000,'beats':[24,36],'musicClock':'Global oscillator phase t; percussion k24–35; original seed144 advanced through first24beats. Original Dminor sequence and envelope extended, no new bed or restart.','originalGenerator':str(P.parent/'scripts/compose_audio.py'),'originalGeneratorSha256':hashlib.sha256((P.parent/'scripts/compose_audio.py').read_bytes()).hexdigest(),'clip1Frozen':True,'clip1KnownLimitation':'Approved Clip1 combined stem has35ms edge fade and voice duck to4.9s; cannot remove without changing approved artifact. Clip2 begins on next downbeat, no fade-in.','voiceStart':.7,'voiceDuration':vd,'carve':'Offline3dB1kHz/4dB2.5kHz carve plus voice-RMS sidechain compression; separate raw and carved stems','stems':['music-144bpm-global10-15.wav','music-carved.wav','announcer.wav','action-effects.wav','transition-effects.wav']},indent=2))
