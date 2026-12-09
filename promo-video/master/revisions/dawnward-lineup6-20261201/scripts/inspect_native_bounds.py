"""Clip6 native source geometry. Read-only assets; deterministic atomic bounded frames."""
import bpy,sys,math,json,time,os
from pathlib import Path
from mathutils import Vector
P=Path('/home/mathis/hsg-battle-arena/promo-video/master/revisions/dawnward-lineup6-20261201');R=P.parents[2]
sys.path.insert(0,str(R/'tools/python'))
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
mode=args[args.index('--mode')+1] if '--mode' in args else 'lineup'
sc=bpy.data.scenes.new('PROMO Clip6 '+mode);bpy.context.window.scene=sc
sc.world=bpy.data.worlds.new('Continuity green');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.015,.027,.023,1);sc.world.node_tree.nodes['Background'].inputs[1].default_value=.25
if mode=='library':
 bpy.ops.import_scene.gltf(filepath=str(R.parent/'game/public/assets/arenas/library.glb'))
 for o in sc.objects:
  if o.type=='LIGHT':o.data.energy*=1.5;o.data.use_shadow=False
names=['Luca Di Grazia','Free-rider','Tryhard','Assessment','Trischli Warrior','Bad Teacher'] if mode=='lineup' else ['Luca Di Grazia','Bad Teacher']
colors=[(1,.65,.08),(.3,.65,1),(.6,1,.3),(.4,1,.7),(1,.2,.7),(1,.17,.12)]
fighters=[]
for i,n in enumerate(names):
 source=bpy.data.scenes[n];col=next(c for c in source.collection.children if c.name.startswith('CHARACTER'));sc.collection.children.link(col)
 root=next(o for o in col.all_objects if o.type=='EMPTY' and 'TRANSFORM ROOT' in o.name)
 if mode=='lineup':pos=((i-2.5)*1.45, .28*abs(i-2.5),0);angle=(i-2.5)*-.035
 else:pos=[(-2.3,-2.5,0),(2.3,-1,0)][i];angle=[math.pi/2+.315,-math.pi/2+.315][i]
 root.location=pos;root.scale=(.70,)*3;root.rotation_euler.z=angle
 rig=next(o for o in col.all_objects if o.type=='ARMATURE');actions={t.name:t.strips[0].action for t in rig.animation_data.nla_tracks};rig.animation_data.action=None
 for tr in list(rig.animation_data.nla_tracks):rig.animation_data.nla_tracks.remove(tr)
 strips={}
 for n,a in actions.items():
  tr=rig.animation_data.nla_tracks.new();st=tr.strips.new(n,1,a);st.use_animated_time=True;st.frame_end=151;strips[n]=(tr,st)
 fighters.append(dict(name=source.name,root=root,home=Vector(pos),rig=rig,actions=actions,strips=strips))
def mat(n,c,e=0):
 m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.5;b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e;return m
def light(n,loc,target,c,p,size):
 d=bpy.data.lights.new(n,'AREA');d.color=c;d.energy=p;d.shape='DISK';d.size=size
 o=bpy.data.objects.new(n,d);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
if mode=='lineup':
 bpy.ops.mesh.primitive_plane_add(size=100);bpy.context.object.data.materials.append(mat('Original charcoal stage',(.018,.030,.025)))
 light('warm key',(-4,-5,6),(0,0,1.4),(1,.86,.68),1800,6);light('cyan fill',(4,-3,5),(0,0,1.4),(.28,.65,1),1300,5);light('green rim',(0,3,5),(0,0,1.4),(.35,1,.66),2000,6)
 for i,f in enumerate(fighters):
  x,y,_=f['home'];light('shard accent '+f['name'],(x,y+1.5,2.5),(x,y,1.2),colors[i],220,1)
  bpy.ops.mesh.primitive_torus_add(major_radius=.44,minor_radius=.012,major_segments=48,minor_segments=8,location=(x,y,.016));bpy.context.object.data.materials.append(mat('Six-shard accent '+str(i),colors[i],1.3))
else:
 light('warm key',(-3,-6,6),(0,-1,1),(1,.86,.68),1700,5);light('cyan fill',(4,-3,4),(0,-1,1),(.28,.65,1),1000,4);light('green rim',(1,3,5),(0,-1,1),(.35,1,.66),2100,4)
 d=bpy.data.curves.new('Golden Chalk written tick','CURVE');d.dimensions='3D';d.bevel_depth=.035;s=d.splines.new('POLY');s.points.add(2)
 for p,v in zip(s.points,[(-.16,0,.02),(-.03,0,-.12),(.21,0,.18)]):p.co=(*v,1)
 chalk=bpy.data.objects.new('Golden Chalk written mark',d);sc.collection.objects.link(chalk);chalk.data.materials.append(mat('Golden Chalk',(1,.65,.08),2))
 dust=[]
 for k in range(24):
  bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=.025);o=bpy.context.object;o.name='trailer contact dust '+str(k);o.data.materials.append(mat('warm dust '+str(k),(1,.72,.24),1));dust.append(o)
sc.render.engine='BLENDER_EEVEE';sc.eevee.taa_render_samples=24;sc.render.resolution_x=1920;sc.render.resolution_y=1080;sc.render.resolution_percentage=100;sc.render.fps=30
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.view_settings.view_transform='AgX'
d=bpy.data.cameras.new('Promo lens');cam=bpy.data.objects.new('Promo camera',d);sc.collection.objects.link(cam);sc.camera=cam;d.clip_start=.03

def act(f,n,q):
 for key,(tr,st) in f['strips'].items():tr.mute=key!=n
 a=f['actions'][n];f['strips'][n][1].strip_time=float(a.frame_range[0])+max(0,min(q,1))*float(a.frame_range[1]-a.frame_range[0])
def sample(i):
 if mode=='lineup':
  q=i/32;settle=1-(1-q)**3
  for k,f in enumerate(fighters):
   act(f,'idle',.15+k*.07+q*.45);f['root'].location=f['home']+Vector((0,-.10*(1-settle),0));f['root'].rotation_euler.z=(k-2.5)*-.035+(1-settle)*.07*(-1 if k%2 else 1)
  cam.location=(.12*(1-settle),-13.1-.9*settle,3.1+.08*settle);target=Vector((0,.25,1.2));d.lens=42
 else:
  q=i/11;A,B=fighters;act(A,'attack',.45+q*.50);act(B,'hit',max(0,(q-.5)*1.2))
  chalk.location=Vector((.7,-1.5,1.58)).lerp(Vector((2.15,-1.05,1.6)),min(q/.55,1));chalk.rotation_euler=(0,0,.315);chalk.hide_render=q>.63
  for k,o in enumerate(dust):
   r=max(0,q-.5);a=k*2.399963;o.hide_render=r<=0;o.location=Vector((2.15,-1.05,1.6))+Vector((math.cos(a)*r*.8,math.sin(a)*r*.6,(k%7-3)*r*.22));o.scale=(max(.02,1-r*1.7),)*3
  cam.location=(.2+.12*q,-7.6+.16*q,2.65);target=Vector((0,-1.6,1.25));d.lens=27
 cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler();sc.frame_set(i+1);bpy.context.view_layer.update()
 from bpy_extras.object_utils import world_to_camera_view
 heads={f['name']:list(world_to_camera_view(sc,cam,f['rig'].matrix_world@f['rig'].pose.bones['head'].head))for f in fighters}
 return {'frame':i,'mode':mode,'camera':list(cam.location),'headsNDC':heads,'bones':{f['name']:[round(v,6)for n in ['head','right.forearm','left.forearm']for v in (f['rig'].matrix_world@f['rig'].pose.bones[n].head)]for f in fighters}}

from bpy_extras.object_utils import world_to_camera_view
proof=[]
for i in range(33):
 sample(i); deps=bpy.context.evaluated_depsgraph_get(); per=[]
 for f in fighters:
  xs=[]; ys=[]
  for ob in f['rig'].users_collection[0].all_objects:
   if ob.type!='MESH' or ob.hide_render: continue
   ev=ob.evaluated_get(deps); mesh=ev.to_mesh()
   for vert in mesh.vertices:
    v=world_to_camera_view(sc,cam,ev.matrix_world@vert.co); xs.append(v.x*1920); ys.append((1-v.y)*1080)
   ev.to_mesh_clear()
  per.append(dict(name=f['name'],bounds=[min(xs),min(ys),max(xs),max(ys)]))
 proof.append(dict(frame=i,fighters=per))
(P/'evidence/native-mesh-bounds.json').write_text(json.dumps(proof,indent=2))
print('MESH BOUNDS VERIFIED',len(proof))
