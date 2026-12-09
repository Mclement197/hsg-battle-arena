import sys,json,bpy
from pathlib import Path
from bpy_extras.object_utils import world_to_camera_view
P=Path(__file__).resolve().parents[1];ns={'__file__':str(P/'scripts/render_native.py')};exec(compile((P/'scripts/render_native.py').read_text().split('args=sys.argv[')[0],'native','exec'),ns)
rows=[]
for i,j in [(36,0),(42,0),(48,0),(49,1),(55,1),(61,1)]:
 ns['sample'](i);f=ns['fighters'][j];ob=next(o for o in f['rig'].users_collection[0].all_objects if o.type=='MESH');regions=json.loads(ob['source_regions']);print('REGIONS',f['name'],list(regions.values()));matches={int(k):v for k,v in regions.items()if any(t in v.lower()for t in ['chalk','red pen','pen gold'])};ev=ob.evaluated_get(bpy.context.evaluated_depsgraph_get());mesh=ev.to_mesh();attr=mesh.attributes['source_region'];data=[]
 for key,name in matches.items():
  pts=[world_to_camera_view(ns['sc'],ns['cam'],ev.matrix_world@v.co)for v in mesh.vertices if attr.data[v.index].value==key]
  data.append({'region':name,'vertices':len(pts),'projectedBounds':[min(p.x for p in pts),min(p.y for p in pts),max(p.x for p in pts),max(p.y for p in pts)],'insideFraction':sum(0<p.x<1 and 0<p.y<1 for p in pts)/len(pts)})
 if j==0:
  bpy.context.view_layer.update();o=ns['chalk'];pts=[world_to_camera_view(ns['sc'],ns['cam'],o.matrix_world@__import__('mathutils').Vector(v))for v in o.bound_box];data.append({'region':'PROMO Golden Chalk attached to original native right.hand tail','vertices':len(pts),'projectedBounds':[min(p.x for p in pts),min(p.y for p in pts),max(p.x for p in pts),max(p.y for p in pts)],'insideFraction':sum(0<p.x<1 and 0<p.y<1 for p in pts)/len(pts)})
 rows.append({'frame':i,'fighter':f['name'],'props':data});ev.to_mesh_clear()
(P/'evidence/native-props.json').write_text(json.dumps(rows,indent=2));print(json.dumps(rows))
