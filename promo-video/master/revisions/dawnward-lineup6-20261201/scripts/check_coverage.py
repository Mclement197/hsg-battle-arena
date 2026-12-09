from pathlib import Path
from html.parser import HTMLParser
import json,re
P=Path(__file__).resolve().parents[1]
class Parser(HTMLParser):
 def __init__(self):super().__init__();self.tags=[]
 def handle_starttag(self,t,attrs):self.tags.append((t,dict(attrs)))
def tags(p):
 a=Parser();a.feed(p.read_text());return a.tags
media=[];text=[];ids=[]
def visit(p,offset=0,limit=1606):
 for tag,a in tags(p):
  if 'id'in a and a['id']!='root':ids.append(a['id'])
  start=offset+round(float(a.get('data-start',0))*30)
  duration=round(float(a.get('data-duration',0))*30);end=start+duration
  if 'data-composition-src'in a:visit(P/a['data-composition-src'],start,min(end,limit))
  elif tag=='video':
   media.append(dict(id=a['id'],start=start,end=min(end,limit),src=a['src']))
  elif a.get('id')in ['opening-copy','brand','modes','ranked','cta','url']:pass
visit(P/'index.html')
assert len(ids)==len(set(ids)),[x for x in set(ids)if ids.count(x)>1]
coverage=[[]for _ in range(1606)]
for m in media:
 for i in range(max(0,m['start']),min(1606,m['end'])):coverage[i].append(m['id'])
# Authored intentional graphic-only windows: opening, Ranked title/payoff, finalcard.
graphic=[(0,45),(1206,1254),(1344,1406),(1471,1606)]
gaps=[i for i in range(1606)if not coverage[i]and not any(a<=i<b for a,b in graphic)]
assert not gaps,gaps
assert all(m['end']<=1606 for m in media)
r=dict(ok=True,frames=1606,mediaWindows=media,uncoveredFrames=gaps,allIdsUnique=True,intentionalGraphicOnly=graphic)
(P/'evidence/frame-coverage.json').write_text(json.dumps(r,indent=2));print(json.dumps(r,indent=2))
