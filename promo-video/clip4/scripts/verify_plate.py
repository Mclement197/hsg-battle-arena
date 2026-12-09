import sys,json
from pathlib import Path
P=Path(__file__).resolve().parents[1];s=(P/'scripts/render_clip4.py').read_text().split('args=sys.argv[')[0];ns={'__file__':str(P/'scripts/render_clip4.py')};exec(compile(s,'render_clip4.py','exec'),ns)
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector
rows=[]
for i in [0,6,12,17,18]:
 ns['sample'](i);sc=ns['sc'];c=world_to_camera_view(sc,sc.camera,Vector((0,-2,.82)));l=world_to_camera_view(sc,sc.camera,Vector((-.39,-2,.82)));r=world_to_camera_view(sc,sc.camera,Vector((.39,-2,.82)))
 rows.append({'frame':i,'plateCenter':[c.x,c.y],'plateDiameterPixels':(r.x-l.x)*1920})
(P/'evidence/plate-geometry.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows,indent=2))
