import sys,json
from pathlib import Path
P=Path(__file__).resolve().parents[1]
s=(P/'scripts/render_clip4.py').read_text().split('args=sys.argv[')[0];ns={'__file__':str(P/'scripts/render_clip4.py')};exec(compile(s,'render_clip4.py','exec'),ns)
import bpy
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
sc=ns['sc'];fighters=ns['fighters'];chars=set(o for f in fighters for o in f['root'].children_recursive)
meshes=[o for o in sc.objects if o.type=='MESH' and o not in chars and not o.name.startswith('PROMO')]
report=[];bones={}
for i in [18,27,39,45,54,60,68]:
 info=ns['sample'](i);targets=[]
 for f in fighters:
  rig=f['rig'];head=rig.matrix_world@rig.pose.bones['head'].head;chest=rig.matrix_world@rig.pose.bones['chest'].head;p=world_to_camera_view(sc,sc.camera,head)
  bones.setdefault(f['name'],[]).append([round(x,5)for b in ['head','right.forearm','left.forearm']for x in (rig.matrix_world@rig.pose.bones[b].head)])
  hits=[]
  for ob in meshes:
   inv=ob.matrix_world.inverted();origin=inv@sc.camera.location;end=inv@chest;delta=end-origin
   ok,loc,n,index=ob.ray_cast(origin,delta.normalized(),distance=delta.length-.08)
   if ok:hits.append(ob.name)
  targets.append({'fighter':f['name'],'headScreen':[p.x,p.y],'inFrame':0<p.x<1 and 0<p.y<1,'occluders':hits})
 report.append({'frame':i,'targets':targets,'actions':info['actions']})
assert all(x['inFrame']for row in report for x in row['targets']),report
assert all(not x['occluders']for row in report for x in row['targets']),report
assert all(len(set(tuple(v)for v in a))>3 for a in bones.values()),bones
(P/'evidence/geometry-verification.json').write_text(json.dumps({'ok':True,'nativeBoneMotion':True,'frames':report,'note':'Numerical geometry evidence only, not aesthetic inspection'},indent=2));print('GEOMETRY PASS')
