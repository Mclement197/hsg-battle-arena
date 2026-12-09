#!/usr/bin/env python3
"""Exact approved Throw a Beer glass synthesis; OpenClaw game-sound-designer, 2026-12-01.
Python stdlib only. No external recordings. Default emits ONE WAV to stdout;
--output PATH writes only that path. See audio-sources/throw-a-beer/provenance.json.
"""
import math, random, pathlib, wave, struct, io, sys, argparse, hashlib
R=24000; N=17280; MARK=4080; SEED=2026120117; TAU=2*math.pi
def smooth(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
def db(x):return 20*math.log10(max(x,1e-12))
def synth():
 a=[0.0]*N; rng=random.Random(SEED)
 def layer(start,length,amp,fn,attack=.0006,release=.012):
  for i in range(max(0,round(start*R)), min(N,round((start+length)*R))):
   t=i/R-start
   a[i]+=amp*fn(t)*smooth(t/attack)*smooth((length-t)/release)
 # Quiet unpitched motion: no rising synth note and no early contact transient.
 lp=0.;bp=0.
 for i in range(MARK):
  t=i/R;x=rng.uniform(-1,1);lp+=.45*(x-lp);bp+=.085*(lp-bp)
  a[i]=.017*(lp-bp)*smooth(t/.020)*smooth((.170-t)/.018)*(.65+.35*math.sin(math.pi*t/.170))
 # ONE ten-ms fracture envelope: dense aperiodic splinter noise, not a gunshot/sub hit.
 lp1=[0.];lp2=[0.]
 def crack(t):
  x=rng.uniform(-1,1);lp1[0]+=.83*(x-lp1[0]);lp2[0]+=.15*(x-lp2[0])
  return (lp1[0]-lp2[0])*math.exp(-t*205)
 layer(.170,.012,1.15,crack,.00035,.003)
 # Short hollow vessel body. Inharmonic, strongly damped, no musical note sequence.
 for f,g,d in [(683,.19,55),(1169,.17,48),(1789,.22,32),(2671,.20,36),(4213,.13,44),(5531,.09,50),(7279,.055,62)]:
  layer(.170,.185,g,lambda t,f=f,d=d:math.sin(TAU*f*t)*math.exp(-t*d),.0007,.026)
 # Fracture texture continues as one decaying cloud, not another large impact.
 lo=[0.]
 def cloud(t):
  x=rng.uniform(-1,1);lo[0]+=.22*(x-lo[0]);return (x-lo[0])*math.exp(-t*32)
 layer(.174,.160,.16,cloud,.001,.032)
 # Irregular fine shards: dense early, sparse late. Fixed-seed frequencies/positions;
 # no repeated full-strength tick, evenly-spaced beat or descending bubble tones.
 grains=[]
 for j in range(55):
  u=rng.random();dt=.008+.392*(u**1.95)
  start=.170+dt;length=rng.uniform(.012,.052)
  f=rng.uniform(2050,6900);phase=rng.uniform(0,TAU)
  amp=.10*math.exp(-dt*6.5)*rng.uniform(.45,1.0)
  decay=rng.uniform(50,110)
  layer(start,length,amp,lambda t,f=f,phase=phase,decay=decay:(math.sin(TAU*f*t+phase)+.23*math.sin(TAU*f*1.467*t))*math.exp(-t*decay),.0007,.008)
  grains.append({'start_ms':round(start*1000,3),'duration_ms':round(length*1000,3),'hz':round(f,3),'amplitude':amp})
 # DC block, then final smooth boundary/tail fades. No clipping/saturation of glass detail.
 out=[];px=py=0.;alpha=math.exp(-TAU*35/R)
 for i,x in enumerate(a):
  y=x-px+alpha*py;px=x;py=y
  out.append(y*smooth(i/(.003*R))*smooth((.660-i/R)/.035))
 peak=max(abs(x) for x in out);energy=0.;maxe=0.;window=1200
 for i,x in enumerate(out):
  energy+=x*x
  if i>=window:energy-=out[i-window]**2
  if i>=window-1:maxe=max(maxe,energy/window)
 gain=min(.63/peak,.25/math.sqrt(maxe))
 pcm=[round(x*gain*32767) for x in out]
 assert len(pcm)==N and pcm[0]==pcm[-1]==0 and max(abs(x) for x in pcm)<32767
 return pcm,grains,gain

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--output',type=pathlib.Path);args=parser.parse_args()
 pcm,_,_=synth();stream=io.BytesIO()
 with wave.open(stream,'wb') as w:
  w.setparams((1,2,R,0,'NONE','not compressed'));w.writeframes(struct.pack('<%dh'%N,*pcm))
 data=stream.getvalue()
 assert hashlib.sha256(data).hexdigest()=='66377fa7e5eefc987dfbadc5a016c146eadba3afe5b30ada8bb121e410729420','Approved PCM identity drift'
 if args.output is None:sys.stdout.buffer.write(data)
 else:args.output.write_bytes(data)
