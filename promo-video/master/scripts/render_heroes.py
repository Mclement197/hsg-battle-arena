"""Original-source geometry, native actions, moving cinematic camera. No source saves."""
import bpy,math,json,sys,time
from pathlib import Path
from mathutils import Vector
BASE=Path(__file__).resolve().parent.parent
NAMES=['Luca Di Grazia','Free-rider','Tryhard','Assessment','Trischli Warrior','Bad Teacher']
IDS=['luca','free-rider','tryhard','assessie','trischli','teacher']
TEST='--test' in sys.argv
report=[]
# Isolate character geometry from original catalogue plinths / labels.
for sc in bpy.data.scenes:
 for c in sc.collection.children:
  if c.name.startswith('Studio'):
   for o in c.objects:
    if o.type in ['MESH','FONT','CURVE']: o.hide_render=True
for sc in bpy.data.scenes:
 for o in sc.objects:
  if o.type=='ARMATURE':
   for tr in o.animation_data.nla_tracks: tr.mute=True
   tr=next(t for t in o.animation_data.nla_tracks if t.name=='special')
   o.animation_data.action=tr.strips[0].action

def mat(name,color,rough=.6):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough
 return m
floor=mat('PROMO / charcoal stage',(.018,.027,.024),.5)
def stage(sc):
 bpy.context.window.scene=sc
 bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,0))
 ob=bpy.context.object;ob.name='PROMO / contact floor';ob.data.materials.append(floor)
 sc.world=bpy.data.worlds.new('PROMO / dark green world');sc.world.use_nodes=True
 sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.021,.036,.03,1)
 sc.world.node_tree.nodes['Background'].inputs[1].default_value=.25
 sc.render.engine='BLENDER_EEVEE' if '--eevee' in sys.argv else 'CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=True
 sc.eevee.taa_render_samples=16
 sc.render.resolution_x=1920;sc.render.resolution_y=1080;sc.render.resolution_percentage=100
 sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.fps=30
 sc.view_settings.view_transform='AgX'
 sc.render.film_transparent=False
 for o in sc.objects:
  if o.type=='LIGHT':
   if o.name.startswith('key'):o.data.color=(1,.86,.68);o.data.energy=1300
   elif o.name.startswith('fill'):o.data.color=(.28,.65,1);o.data.energy=800
   else:o.data.color=(.35,1,.66);o.data.energy=1800

def camera(sc,loc,target):
 sc.camera.data.type='PERSP';sc.camera.data.lens=48
 sc.camera.location=loc;sc.camera.rotation_euler=(Vector(target)-sc.camera.location).to_track_quat('-Z','Y').to_euler()

def shot(i):
 sc=bpy.data.scenes[NAMES[i]];stage(sc)
 col=next(c for c in sc.collection.children if c.name.startswith('CHARACTER'))
 pts=[o.matrix_world@Vector(v) for o in col.all_objects if o.type=='MESH' for v in o.bound_box]
 height=max(p.z for p in pts);frames=[8] if TEST else range(1,37)
 out=BASE/'assets/renders'/IDS[i];out.mkdir(parents=True,exist_ok=True)
 for f in frames:
  q=(f-1)/35
  # Native special-action progression rather than image-plane motion.
  sc.frame_set(int(3+q*29),subframe=(3+q*29)%1)
  angle=math.radians(-14+q*11);dist=7.3-q*.55
  camera(sc,(math.sin(angle)*dist,-math.cos(angle)*dist,height*.60),(0,0,height*.53))
  sc.render.filepath=str(out/('%04d.png'%f));
  if Path(sc.render.filepath).exists():continue
  t=time.time();bpy.ops.render.render(write_still=True)
  report.append({'shot':IDS[i],'frame':f,'seconds':round(time.time()-t,2)})

def lineup():
 sc=bpy.data.scenes['LINEUP / Refined articulated cast'];stage(sc)
 # Existing six source collections, same rigs, no face/wardrobe replacements.
 for o in sc.objects:
  if o.type=='LIGHT':o.data.energy*=5;o.data.size*=2
 frames=[17] if TEST else range(1,34)
 out=BASE/'assets/renders/lineup';out.mkdir(parents=True,exist_ok=True)
 for f in frames:
  q=(f-1)/32;sc.frame_set(3+round(q*19))
  camera(sc,(.5-q,-27+q*1.2,5.5),(0,0,1.85));sc.camera.data.lens=40
  sc.render.filepath=str(out/('%04d.png'%f));
  if Path(sc.render.filepath).exists():continue
  t=time.time();bpy.ops.render.render(write_still=True)
  report.append({'shot':'lineup','frame':f,'seconds':round(time.time()-t,2)})
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if '--only' in args:
 target=args[args.index('--only')+1]
 if target=='lineup':lineup()
 else:shot(IDS.index(target))
else:
 for i in range(6):shot(i)
 lineup()
(BASE/'evidence'/('blender-test.json' if TEST else 'blender-render.json')).write_text(json.dumps(report,indent=2))
