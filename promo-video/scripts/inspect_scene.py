import bpy,json
from mathutils import Vector
for sc in bpy.data.scenes:
 print('SCENE',sc.name,'CAM',sc.camera.name if sc.camera else None)
 print('COLS',[(c.name,len(c.objects)) for c in sc.collection.children])
 if sc.name in ['Luca Di Grazia','Assessment','LINEUP / Refined articulated cast']:
  for o in sc.objects:
   if o.type in ['ARMATURE','CAMERA','LIGHT'] or o.type=='EMPTY': print(o.name,o.type,list(o.location),list(o.rotation_euler))
  if sc.camera: print('LENS',sc.camera.data.type,sc.camera.data.lens,sc.camera.data.ortho_scale)
  for c in sc.collection.children:
   if not c.name.startswith('Studio'):
    coords=[o.matrix_world@Vector(v) for o in c.all_objects if o.type=='MESH' for v in o.bound_box]
    if coords: print('BOUNDS',c.name,[(min(v[i] for v in coords),max(v[i] for v in coords)) for i in range(3)])
print('FONTS',[(f.name,f.filepath) for f in bpy.data.fonts])
