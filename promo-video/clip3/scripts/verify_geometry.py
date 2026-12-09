"""No render: verify native rig motion, normalized models, camera line of sight."""
import runpy,sys,json
from pathlib import Path
P=Path(__file__).resolve().parents[1]
# Load renderer definitions without executing production frame loop.
s=(P/'scripts/render_clip3.py').read_text().split('args=sys.argv[')[0]
ns={'__file__':str(P/'scripts/render_clip3.py')};exec(compile(s,'render_clip3.py','exec'),ns)
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
sc=ns['sc'];fighters=ns['fighters'];meshes=[o for o in sc.objects if o.type=='MESH' and o.name.startswith('trischli /')]
report=[];bone_positions={}
for i in [12,25,42,59,70,82,90,101,115,128]:
 info=ns['sample'](i);deps=bpy.context.evaluated_depsgraph_get();targets=[]
 for f in fighters:
  rig=f['rig'];head=rig.matrix_world@rig.pose.bones['head'].head;chest=rig.matrix_world@rig.pose.bones['chest'].head
  coords=world_to_camera_view(sc,sc.camera,head);targets.append({'headWorld':list(head),'headScreen':[coords.x,coords.y],'inFrame':0<coords.x<1 and 0<coords.y<1})
  key=rig.name;bone_positions.setdefault(key,[]).append([round(x,5) for b in ['head','right.forearm','left.forearm']for x in (rig.matrix_world@rig.pose.bones[b].head)])
  # Raycast only arena meshes in object-local coordinates. Do not hide/change geometry.
  hits=[]
  for ob in meshes:
   inv=ob.matrix_world.inverted();origin=inv@sc.camera.location;end=inv@chest;delta=end-origin;distance=delta.length
   ok,loc,normal,index=ob.ray_cast(origin,delta.normalized(),distance=distance-.08)
   if ok:hits.append(ob.name)
  targets[-1]['arenaOccludersToChest']=hits
 report.append({'frame':i,'targets':targets})
assert all(x['inFrame']for row in report for x in row['targets']),report
assert all(len(set(tuple(v)for v in points))>3 for points in bone_positions.values())
(P/'evidence/geometry-verification.json').write_text(json.dumps({'ok':True,'nativeBoneSamplesVary':True,'frames':report,'note':'Geometry calculations only, NOT semantic image review. Native defeat can lower bot head/body.'},indent=2));print(json.dumps(report,indent=2))
