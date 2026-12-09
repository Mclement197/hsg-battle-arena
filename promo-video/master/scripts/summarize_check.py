from pathlib import Path
import json,sys
s=Path(sys.argv[1]).read_text();d=json.JSONDecoder();j=None
for i,c in enumerate(s):
 if c=='{':
  try:
   o,end=d.raw_decode(s[i:])
   if isinstance(o,dict)and 'ok'in o:j=o;break
  except:pass
if j is None:print(s[-1000:]);sys.exit(1)
print('ok',j.get('ok'))
for k,v in j.items():
 if isinstance(v,dict):
  print(k,{a:b for a,b in v.items()if a in ['errorCount','warningCount','infoCount','enabled','samples','checked','passed','total']})
  for f in v.get('findings',[]):
   if f.get('severity')!='info':print(k,f.get('severity'),f.get('code'),f.get('message'))
