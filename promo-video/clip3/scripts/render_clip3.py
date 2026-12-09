"""Read-only source scene, exact runtime Trischli GLB, native rigs + choreographed props."""
import bpy,sys,math,json,time
from pathlib import Path
from mathutils import Vector
P=Path(__file__).resolve().parents[1];ROOT=P.parent
sys.path.insert(0,str(ROOT/'tools/python'))
sc=bpy.data.scenes.new('PROMO / Clip3 Trischli');bpy.context.window.scene=sc
bpy.ops.import_scene.gltf(filepath=str(ROOT.parent/'game/public/assets/arenas/trischli.glb'))
# Keep exact arena meshes, do not substitute or remodel arena.
for o in sc.objects:
 if o.type=='LIGHT':
  o.data.energy*=1.5;o.data.use_shadow=False
fighters=[]
for name,pos,angle in [('Trischli Warrior',(-1.5,5.4,.02),math.pi/2),('Free-rider',(1.5,6.1,.02),-math.pi/2)]:
 source=bpy.data.scenes[name];col=next(c for c in source.collection.children if c.name.startswith('CHARACTER'))
 sc.collection.children.link(col)
 root=next(o for o in col.all_objects if o.type=='EMPTY' and 'TRANSFORM ROOT' in o.name)
 root.location=pos;root.scale=(.70,)*3;root.rotation_euler.z=angle
 rig=next(o for o in col.all_objects if o.type=='ARMATURE')
 actions={t.name:t.strips[0].action for t in rig.animation_data.nla_tracks}
 for t in rig.animation_data.nla_tracks:t.mute=True
 fighters.append({'root':root,'rig':rig,'actions':actions,'home':Vector(pos)})
sc.world=bpy.data.worlds.new('PROMO / continuity green');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.021,.036,.03,1);sc.world.node_tree.nodes['Background'].inputs[1].default_value=.25
sc.render.engine='BLENDER_EEVEE';sc.render.resolution_x=1920;sc.render.resolution_y=1080;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.fps=30;sc.view_settings.view_transform='AgX'
sc.render.film_transparent=False
# Same source continuity palette as approved Clip1.
def light(name,loc,target,color,power,size):
 d=bpy.data.lights.new(name,'AREA');d.color=color;d.energy=power;d.shape='DISK';d.size=size;d.use_shadow=(name=='PROMO warm key')
 o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('PROMO warm key',(-3,1,6),(0,6,1),(1,.86,.68),1700,5)
light('PROMO cyan fill',(4,3,4),(0,6,1),(.28,.65,1),1000,4)
light('PROMO green rim',(1,9,5),(0,6,1),(.35,1,.66),2100,4)
camdata=bpy.data.cameras.new('PROMO camera');cam=bpy.data.objects.new('PROMO camera',camdata);sc.collection.objects.link(cam);sc.camera=cam;camdata.lens=31

def mat(name,c,emission=0):
 m=bpy.data.materials.new(name);m.diffuse_color=(*c,1);m.use_nodes=True;n=m.node_tree.nodes.get('Principled BSDF');n.inputs['Base Color'].default_value=(*c,1);n.inputs['Roughness'].default_value=.6
 if emission:n.inputs['Emission Color'].default_value=(*c,1);n.inputs['Emission Strength'].default_value=emission
 return m
green=mat('PROMO formula chalk',(.45,1,.66),2);red=mat('PROMO red pen',(.9,.07,.045),1.4);paper=mat('PROMO page',(.9,.86,.69));cover=mat('PROMO textbook cover',(.035,.29,.18))
def empty(name):
 o=bpy.data.objects.new(name,None);sc.collection.objects.link(o);return o
def cube(name,size,loc,m,parent=None):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(m)
 if parent:o.parent=parent
 return o
def line(name,pts,m,r=.035,parent=None):
 d=bpy.data.curves.new(name,'CURVE');d.dimensions='3D';d.bevel_depth=r;d.bevel_resolution=2;s=d.splines.new('POLY');s.points.add(len(pts)-1)
 for p,v in zip(s.points,pts):p.co=(*v,1)
 o=bpy.data.objects.new(name,d);sc.collection.objects.link(o);o.data.materials.append(m)
 if parent:o.parent=parent
 return o

# Cinematic props mirror current MOVE_CHOREOGRAPHY. No broken glass.
amber=mat('PROMO amber drink',(.95,.43,.075),1.3)
cyan=mat('PROMO copied note ink',(.18,.72,.84),.3)
beer=empty('PROMO Throw a Beer / intact stylized cup')
bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.14,depth=.31)
o=bpy.context.object;o.name='PROMO intact amber cup';o.data.materials.append(amber);o.parent=beer
line('PROMO cup handle',[(.13,0,.10),(.25,0,.10),(.25,0,-.10),(.13,0,-.10)],paper,.025,beer)
decoy=empty('PROMO Paper Decoy / folded paper stand-in')
cube('PROMO decoy torso',(.60,.022,.76),(0,0,1.05),paper,decoy)
cube('PROMO decoy head',(.32,.025,.32),(0,0,1.61),paper,decoy)
for x in [-.20,.20]:cube('PROMO decoy legs',(.16,.024,.50),(x,0,.42),paper,decoy)
for x in [-.46,.46]:cube('PROMO decoy arm',(.31,.022,.16),(x,0,1.23),paper,decoy)
for z in [.9,1.05,1.2]:cube('PROMO paper creases',(.48,.024,.014),(0,-.02,z),cyan,decoy)
notes=[]
for k in range(2):
 note=empty('PROMO '+('COPY source' if k==0 else 'PASTE projectile'))
 cube('PROMO actual vocabulary note',(.34,.018,.46),(0,0,0),paper,note)
 for z in [-.10,0,.10]:cube('PROMO copy lines',(.23,.021,.014),(0,-.015,z),cyan,note)
 notes.append(note)
for f in fighters:
 rig=f['rig'];rig.animation_data.action=None
 for tr in list(rig.animation_data.nla_tracks):rig.animation_data.nla_tracks.remove(tr)
 f['strips']={}
 for name,a in f['actions'].items():
  tr=rig.animation_data.nla_tracks.new();tr.name='PROMO '+name;st=tr.strips.new(name,1,a);st.use_animated_time=True;st.frame_end=151;st.blend_type='REPLACE';f['strips'][name]=(tr,st)
def act(f,name,q):
 for n,(tr,st) in f['strips'].items():tr.mute=n!=name
 st=f['strips'][name][1];a=f['actions'][name];st.strip_time=float(a.frame_range[0])+max(0,min(q,1))*float(a.frame_range[1]-a.frame_range[0])
def show(o,yes):
 o.hide_render=not yes
 for c in o.children_recursive:c.hide_render=not yes
def sample(i):
 t=i/30;A,B=fighters
 for f in fighters:f['root'].location=f['home']
 act(A,'idle',(t*.6)%1);act(B,'idle',(t*.6+.2)%1)
 for o in [beer,decoy,*notes]:show(o,False)
 target=Vector((0,5.75,1.15))
 if t<.8:
  q=t/.8;loc=Vector((0,1.4+q*.2,2.05));act(A,'idle',q*.5);act(B,'defend',q*.65)
 elif t<2.1:
  q=(t-.8)/1.3;act(A,'special',q);act(B,'defend',.65+q*.1)
  # Camera slight orbit maintains left/right trajectory. End-of-shot projectile is still incoming.
  loc=Vector((-.35+q*.65,1.4,2.05+q*.15))
  if q>.24:
   p=(q-.24)/.76;show(beer,True);beer.location=Vector((-1.12,5.4,1.55)).lerp(Vector((.95,6.1,1.4)),p);beer.location.z+=.65*math.sin(p*math.pi);beer.rotation_euler=(p*2,.2,p*2)
 elif t<3.3:
  q=(t-2.1)/1.2;loc=Vector((.4,1.7+q*.15,1.95));act(A,'idle',q);act(B,'defend',.2+q*.65)
  show(decoy,True);decoy.location=(1.25,5.79,.02);decoy.rotation_euler.z=-.24;decoy.scale=(.7+.3*min(q*4,1),1,1)
  if q<.35:
   p=q/.35;show(beer,True);beer.location=Vector((.95,6.1,1.4)).lerp(Vector((1.23,5.85,1.15)),p);beer.rotation_euler=(2+p,.2,2+p)
  if q>.3:act(B,'hit',min((q-.3)*.55,.38))
  # Hit reaction remains: Paper Decoy mitigates damage, never a perfect dodge.
 else:
  q=min((t-3.3)/1.1,1);act(B,'attack',min(q*1.3,1));act(A,'hit',max(0,(q-.62)/.38))
  if q<.34:loc=Vector((1.9,2.7,2.2));target=Vector((-.1,5.7,1.25))
  elif q<.65:loc=Vector((-.6,1.65,1.9))
  else:loc=Vector((0,1.1+(t-4)*.2,2.2))
  if .14<q<.87:
   p=min((q-.14)/.65,1);show(notes[0],True);show(notes[1],True)
   notes[0].location=(1.15,5.85,1.4);notes[0].rotation_euler=(.1,0,-.2)
   notes[1].location=Vector((1.1,5.9,1.45)).lerp(Vector((-1.32,5.4,1.3)),p);notes[1].rotation_euler=(.15,p*2,0)
 cam.location=loc;cam.rotation_euler=(target-loc).to_track_quat('-Z','Y').to_euler()
 sc.frame_set(i+1);bpy.context.view_layer.update()
 return {'frame':i,'time':t,'camera':list(loc),'actions':[next(n for n,(tr,st) in f['strips'].items() if not tr.mute) for f in fighters]}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
frames=[12,42,75,111,137] if '--test' in args else [i for i in range(150) if not (P/'assets/renders'/('%04d.png'%i)).exists()]
out=P/'assets/renders';out.mkdir(parents=True,exist_ok=True);report=[]
for i in frames:
 info=sample(i);sc.render.filepath=str(out/('%04d.png'%i));start=time.time();bpy.ops.render.render(write_still=True);info['renderSeconds']=round(time.time()-start,3);report.append(info)
(P/'evidence'/('blender-test.json' if '--test' in args else 'blender-render.json')).write_text(json.dumps(report,indent=2))
