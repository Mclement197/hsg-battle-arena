import bpy,json,sys
sys.path.insert(0,'/home/mathis/hsg-battle-arena/promo-video/tools/python')
from mathutils import Vector
from pathlib import Path
P=Path(__file__).resolve().parents[2]
sc=bpy.data.scenes.new('CLIP3 INSPECT');bpy.context.window.scene=sc
bpy.ops.import_scene.gltf(filepath=str(P.parent/'game/public/assets/arenas/trischli.glb'))
for o in sc.objects:
 if o.type=='MESH':
  pts=[o.matrix_world@Vector(v) for v in o.bound_box]
  print('ARENA',o.name,[(round(min(p[i] for p in pts),2),round(max(p[i] for p in pts),2)) for i in range(3)])
for name in ['Trischli Warrior','Free-rider']:
 s=bpy.data.scenes[name]
 for o in s.objects:
  if o.type=='ARMATURE':print('RIG',name,o.name,[(t.name,[(st.action.name,list(st.action.frame_range)) for st in t.strips])for t in o.animation_data.nla_tracks])
  if o.type=='EMPTY': print('ROOT',name,o.name,list(o.location))
