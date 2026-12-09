import sys,json
from pathlib import Path
P=Path(__file__).resolve().parents[1];ns={'__file__':str(P/'scripts/render_native.py')};exec(compile((P/'scripts/render_native.py').read_text().split('args=sys.argv[')[0],'native','exec'),ns)
from bpy_extras.object_utils import world_to_camera_view
rows=[]
for i in [0,12,35,42,55,62,74]:
 info=ns['sample'](i);info['heads']=[]
 for f in ns['fighters']:
  p=world_to_camera_view(ns['sc'],ns['cam'],ns['bone'](f,'head'));info['heads'].append({'fighter':f['name'],'x':p.x,'y':p.y,'inFrame':0<p.x<1 and 0<p.y<1})
 rows.append(info)
for f in ns['fighters']:print('SOURCE_OBJECTS',f['name'],[o.name for o in f['rig'].users_collection[0].all_objects])
print('HEADS',[(r['frame'],r['heads'])for r in rows]);assert all(x['inFrame']for r in rows if r['frame']in [0,12,35,62,74]for x in r['heads']);assert rows[3]['heads'][0]['inFrame'] and rows[4]['heads'][1]['inFrame']
(P/'evidence/native-geometry.json').write_text(json.dumps(rows,indent=2));print('GEOMETRY PASS')
