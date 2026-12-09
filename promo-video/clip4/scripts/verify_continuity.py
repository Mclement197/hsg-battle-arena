import json,hashlib,wave
from pathlib import Path
import numpy as np
P=Path(__file__).resolve().parents[1]
# Independently rerun the established score code on a longer clock without writing other clips.
s=(P/'scripts/compose_audio.py').read_text().split('# Only current authorized excerpt emitted.')[0]
ns={'__file__':str(P/'scripts/compose_audio.py')};exec(compile(s,'score','exec'),ns)
x=ns['music'];sr=48000
with wave.open(str(P.parent/'clip3/assets/music-144bpm-global10-15.wav'))as w:previous=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,2)
with wave.open(str(P/'assets/music-144bpm-global15-20.wav'))as w:current=np.frombuffer(w.readframes(w.getnframes()),dtype='<i2').reshape(-1,2)
assert np.array_equal((np.clip(x[10*sr:15*sr],-1,1)*32767).astype('<i2'),previous)
assert np.array_equal((np.clip(x[15*sr:20*sr],-1,1)*32767).astype('<i2'),current)
# Guard is active before launch at1.008s and contact1.892s; attack50 mitigated by56%=22.
report={'ok':True,'previousRawScoreByteExact':True,'currentRawScoreByteExact':True,'globalSampleRange':[720000,960000],'boundaryDeltaPCM':(current[0].astype(int)-previous[-1].astype(int)).tolist(),'guardEstablishedAtSeconds':.6,'projectileLaunchAtSeconds':1.008,'contactAtSeconds':1.892,'damage':{'raw':50,'blockedFraction':.56,'actual':22},'nativeHitReaction':True,'source':'battle-contract/fighter-data/engine verified in prior clip4 discovery','presentation':'Cinematic, condensed turns; no immunity/dodge claim'}
(P/'evidence/continuity-mechanics.json').write_text(json.dumps(report,indent=2));print(json.dumps(report,indent=2))
