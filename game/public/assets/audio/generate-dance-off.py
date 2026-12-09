#!/usr/bin/env python3
"""Dance Off: Close Room. Original offline synthesis, OpenClaw game-sound-designer, 2026-12-01.
Exact approved preview 1577248105081081907. Python stdlib; fixed seed. Puck source is read-only and hash-pinned. No network.
"""
import math, pathlib, wave, struct, hashlib, json, random, argparse, io, sys
P=pathlib.Path(__file__).resolve().parents[3]
R=24000; N=52800; MARK=1.276; MN=round(MARK*R); AL=7680; BPM=146; Q=60/BPM; DROP=MARK-Q
TAU=2*math.pi
DEFAULT_VOICE=P/'audio-sources/dance-off/puck-approved.wav'
VOICE_SHA='3fe1c9b530c4da9738e03effc466745841579f1f8c550312fe0a499265f33013'
def smooth(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
def hz(m):return 440*2**((m-69)/12)
def add(dst,start,dur,amp,fn,atk=.0015,rel=.025):
 for i in range(max(0,round(start*R)),min(N,round((start+dur)*R))):
  t=i/R-start
  dst[i]+=amp*fn(t)*smooth(t/atk)*smooth((dur-t)/rel)
def hp(x,cut=27):
 a=math.exp(-TAU*cut/R);px=py=0;out=[]
 for v in x:
  y=v-px+a*py;out.append(y);px=v;py=y
 return out
def encode_wav(a):
 assert all(isinstance(x,int) and -32768<=x<=32767 for x in a)
 out=io.BytesIO()
 with wave.open(out,'wb') as w:
  w.setparams((1,2,R,0,'NONE','not compressed'));w.writeframes(struct.pack('<%dh'%len(a),*a))
 return out.getvalue()
def build(stem='bed',voicepath=DEFAULT_VOICE):
 assert hashlib.sha256(voicepath.read_bytes()).hexdigest()==VOICE_SHA,'Exact original Puck source required'
 with wave.open(str(voicepath)) as w:
  assert (w.getnchannels(),w.getsampwidth(),w.getframerate(),w.getnframes())==(1,2,R,15797)
  v=[x/32768 for x in struct.unpack('<15797h',w.readframes(15797))]
 music=[0.0]*N;marker=[0.0]*N;events=[]
 def kick(dst,start,amp=1):
  # Tight D kick with phone-readable harmonics, not a long sub rumble.
  def sig(t):
   p=TAU*(73.416*t+118*.012*(1-math.exp(-t/.012)))
   core=math.sin(p)+.21*math.sin(2*p)*math.exp(-t*7)+.085*math.sin(3*p)*math.exp(-t*20)
   return math.tanh(1.22*core)/1.15*math.exp(-t*10.6)+.115*math.sin(TAU*1730*t)*math.exp(-t*280)
  add(dst,start,.235,.78*amp,sig,.0006,.033);events.append(['kick',start,.235])
 def hat(start,j,opened=False,amp=1):
  rng=random.Random(20261201+j);low=[0.0]
  def sig(t):
   x=rng.uniform(-1,1);low[0]+=.57*(x-low[0]);metal=sum(math.sin(TAU*f*t) for f in [3179,4871,6133])*.065
   return (x-low[0]+metal)*math.exp(-t*(38 if opened else 130))
  add(music,start,.083 if opened else .032,(.052 if opened else .041)*amp,sig,.0008,.012)
 def clap(dst,start,j,amp=1):
  rng=random.Random(107+j);low=[0.0];low2=[0.0]
  def sig(t):
   x=rng.uniform(-1,1);low[0]+=.42*(x-low[0]);low2[0]+=.085*(x-low2[0])
   e=sum(math.exp(-130*(t-d)) for d in [0,.009,.018] if t>=d)
   return (low[0]-low2[0])*e+.10*math.sin(TAU*183*t)*math.exp(-t*55)
  add(dst,start,.105,.20*amp,sig,.001,.027)
 # A tiny pre-speech floor tick. Speech itself has no competing instrument.
 add(music,.018,.064,.019,lambda t: math.sin(TAU*146.832*t)*math.exp(-t*45),.007,.026)
 kicks=[DROP,MARK,MARK+Q,MARK+2*Q]
 for j,t in enumerate(kicks):kick(marker if j==1 else music,t,1.04 if j==1 else (.9 if j==3 else 1))
 clap(marker,MARK,1,.85);clap(music,MARK+2*Q,3,.6)
 for j in range(12):
  t=DROP+j*Q/4+(0.007 if j%2 else 0)
  if t>=2.13 or j%4==0:continue
  hat(t,j,opened=(j%4==2),amp=.9 if j%2 else 1)
 # Syncopated D2 bass with second/third harmonics and kick ducking.
 bassnotes=[(.48,38,.13),(.95,38,.078),(1.47,38,.13),(1.98,41,.087),(2.48,38,.13),(2.97,36,.071)]
 for j,(beat,note,dur) in enumerate(bassnotes):
  start=DROP+beat*Q
  if start>2.13:continue
  f=hz(note)
  def bass(t,f=f,start=start):
   p=TAU*(f*t+.07*(1-math.exp(-t*45)))
   x=math.sin(p)+.48*math.sin(2*p)+.21*math.sin(3*p)+.09*math.sin(4*p)
   age=min((start+t-k for k in kicks if k<=start+t),default=1)
   return math.tanh(x*1.15)/1.35*math.exp(-t*5)*(.25+.75*smooth(age/.085))
  add(music,start,dur,.33,bass,.004,.023);events.append(['bass',start,note,dur])
 # Narrow monophonic acid/pluck signature D4-D5-C5-D4; no supersaw triads.
 hook=[(MARK,62,.145,1.0),(MARK+Q*.5,74,.086,.68),(MARK+Q,72,.135,.78),(MARK+Q*1.5,62,.11,.75)]
 for j,(start,note,dur,amp) in enumerate(hook):
  f=hz(note)
  def pluck(t,f=f):
   p=TAU*(f*t+.065*(1-math.exp(-t*65)));cutoff=650+2400*math.exp(-t*31);total=0.0
   for h in range(1,17):
    fh=h*f
    if fh>8500:break
    weight=math.exp(-(fh/cutoff)**2)*(1+1.25*math.exp(-((fh-cutoff)/330)**2))/h
    total+=math.sin(h*p)*weight
   return total*.76*math.exp(-t*15)
  dst=marker if j==0 else music
  add(dst,start,dur,.39*amp,pluck,.0018,.026);events.append(['acid_pluck',start,note,dur])
  add(dst,start+.051,dur*.78,.041*amp,pluck,.003,.025)
 rng=random.Random(917);lo=[0.0]
 def inhale(t):
  x=rng.uniform(-1,1);lo[0]+=.12*(x-lo[0]);return lo[0]*(t/.065)**1.5
 add(music,DROP-.074,.067,.042,inhale,.012,.009)
 music=hp(music);marker=hp(marker)
 # Clear only the negligible HP tick tail before speech: no voice processing.
 for i in range(round(.095*R),round(.76*R)):music[i]=0.0
 for i in range(N):
  music[i]*=smooth(i/(R*.003))*smooth((N-1-i)/(R*.065))
  marker[i]*=smooth((MN+AL-1-i)/(R*.025)) if MN<=i<MN+AL else 0
 vg=.76;on=2400;voice=[0.0]*N
 for j,x in enumerate(v):voice[on+j]=x*vg
 bed=[a+b for a,b in zip(music,voice)];comb=[a+b for a,b in zip(bed,marker)]
 pk=lambda a:max(abs(x) for x in a)
 gain=min(.78/pk(comb),1.17/(pk(bed)+pk(marker)),1.0)
 bp=[round(x*gain*32767) for x in bed];ap=[round(x*gain*32767) for x in marker[MN:MN+AL]]
 full=bp.copy()
 for j,x in enumerate(ap):full[MN+j]+=x
 err=max(abs((bed[on+j]-music[on+j])/vg-v[j]) for j in range(len(v)))
 assert err<1e-14 and all(x==0 for x in music[on:on+len(v)])
 assert full[:MN]==bp[:MN] and full[MN+AL:]==bp[MN+AL:]
 assert all(full[MN+j]-bp[MN+j]==x for j,x in enumerate(ap))
 return encode_wav({'bed':bp,'accent':ap,'combined':full}[stem])

if __name__=='__main__':
 p=argparse.ArgumentParser(description=__doc__);p.add_argument('--stem',choices=['bed','accent','combined'],default='bed');p.add_argument('--output',type=pathlib.Path);args=p.parse_args();data=build(args.stem)
 if args.output:args.output.write_bytes(data)
 else:sys.stdout.buffer.write(data)
