"""Original native rigs; isolated trailer stage, deterministic resumable frames."""
import bpy,sys,math,json,time,os
from pathlib import Path
from mathutils import Vector
P=Path(__file__).resolve().parents[1]
sc=bpy.data.scenes.new('PROMO Clip5 concept stage');bpy.context.window.scene=sc
sc.world=bpy.data.worlds.new('Concept world');sc.world.use_nodes=True
sc.world.node_tree.nodes['Background'].inputs[0].default_value=(.015,.027,.023,1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value=.22
fighters=[]
for term,x,angle in [('luca',-1.5,.55),('bad teacher',1.5,-.55)]:
 source=next(s for s in bpy.data.scenes if term in s.name.lower())
 col=next(c for c in source.collection.children if c.name.startswith('CHARACTER'));sc.collection.children.link(col)
 root=next(o for o in col.all_objects if o.type=='EMPTY' and 'TRANSFORM ROOT' in o.name)
 root.location=(x,0,0);root.scale=(.70,)*3;root.rotation_euler.z=angle
 rig=next(o for o in col.all_objects if o.type=='ARMATURE');actions={t.name:t.strips[0].action for t in rig.animation_data.nla_tracks}
 rig.animation_data.action=None
 for tr in list(rig.animation_data.nla_tracks):rig.animation_data.nla_tracks.remove(tr)
 strips={}
 for n,a in actions.items():
  tr=rig.animation_data.nla_tracks.new();st=tr.strips.new(n,1,a);st.use_animated_time=True;st.frame_end=151;strips[n]=(tr,st)
 fighters.append(dict(name=source.name,root=root,rig=rig,actions=actions,strips=strips))
sc.render.engine='BLENDER_EEVEE';sc.eevee.taa_render_samples=24
sc.render.resolution_x=1920;sc.render.resolution_y=1080;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.fps=30;sc.view_settings.view_transform='AgX'
def mat(n,c,e=0):
 m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.52
 b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e
 return m
floor=mat('Promo dark stage',(.018,.030,.025));rim=mat('Promo green strip',(.35,.7,.3),1.4)
bpy.ops.mesh.primitive_plane_add(size=100);bpy.context.object.data.materials.append(floor)
# Abstract arena silhouette: not advertised as a fourth location.
for x in [-5,-3,3,5]:
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,4,1.7));o=bpy.context.object;o.scale=(.12,.12,1.7);o.data.materials.append(floor)
bpy.ops.mesh.primitive_cube_add(size=1,location=(0,4,3.4));bpy.context.object.scale=(5.1,.12,.12);bpy.context.object.data.materials.append(rim)
def light(n,loc,c,p,size):
 d=bpy.data.lights.new(n,'AREA');d.color=c;d.energy=p;d.shape='DISK';d.size=size;d.use_shadow=True
 o=bpy.data.objects.new(n,d);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector((0,0,1.4))-o.location).to_track_quat('-Z','Y').to_euler()
light('warm key',(-4,-4,5),(1,.86,.68),1000,4)
light('cyan fill',(4,-2,4),(.28,.65,1),800,3)
light('green rim',(0,3,4),(.35,1,.66),1400,3)
d=bpy.data.cameras.new('Promo lens');cam=bpy.data.objects.new('Promo camera',d);sc.collection.objects.link(cam);sc.camera=cam;d.lens=48;d.clip_start=.02

def act(f,n,q):
 for key,(tr,st) in f['strips'].items():tr.mute=key!=n
 a=f['actions'][n];f['strips'][n][1].strip_time=float(a.frame_range[0])+max(0,min(q,1))*float(a.frame_range[1]-a.frame_range[0])
def bone(f,n):return f['rig'].matrix_world@f['rig'].pose.bones[n].head

gold=mat('PROMO Golden Chalk trailer prop',(1,.65,.08),.35)
bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.035,depth=.27);chalk=bpy.context.object;chalk.name='PROMO Golden Chalk hand prop';chalk.data.materials.append(gold)
def sample(i):
 t=i/30;A,B=fighters
 for f in fighters:act(f,'idle',.16+t*.18)
 sc.frame_set(i+1);bpy.context.view_layer.update()
 heads=[bone(f,'head') for f in fighters];z=sum(p.z for p in heads)/2
 if i<36:
  q=i/35;act(A,'special',.05+q*.22);act(B,'attack',.04+q*.20)
  target=Vector((0,0,z-.32));loc=Vector((.12-q*.24,-7+q*.65,z+.22));d.lens=48
 elif i<49:
  q=(i-36)/12;act(A,'special',.12+q*.23);target=heads[0]+Vector((.12,-.04,-.30));loc=target+Vector((.65,-2.9,.12));d.lens=50
 elif i<62:
  q=(i-49)/12;act(B,'attack',.10+q*.25);target=heads[1]+Vector((-.1,-.04,-.30));loc=target+Vector((-.65,-2.9,.12));d.lens=50
 else:
  q=(i-62)/12;act(A,'attack',.02+q*.25);act(B,'defend',.05+q*.25);target=Vector((0,0,z-.65));loc=Vector((.15-q*.3,-8.8+q*.6,z-.03));d.lens=44
 sc.frame_set(i+1);bpy.context.view_layer.update();cam.location=loc;cam.rotation_euler=(target-loc).to_track_quat('-Z','Y').to_euler();bpy.context.view_layer.update()
 chalk.hide_render=not(36<=i<49);rig=A['rig'];hand=rig.pose.bones['right.hand'];chalk.location=rig.matrix_world@hand.tail;chalk.rotation_euler=(rig.matrix_world.to_quaternion()@hand.matrix.to_quaternion()).to_euler();chalk.rotation_euler.rotate_axis('Y',math.pi/2)
 return {'frame':i,'camera':list(loc),'target':list(target),'bones':{f['name']:[round(v,6) for n in ['head','right.forearm','left.forearm'] for v in bone(f,n)]for f in fighters},'actions':[next(k for k,(tr,st) in f['strips'].items() if not tr.mute)for f in fighters]}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if '--inspect' in args:
 print('FIGHTERS',[(f['name'],list(f['actions']),[(o.name,o.type)for o in f['root'].children_recursive if 'pen' in o.name.lower() or 'chalk' in o.name.lower()])for f in fighters]);print('SAMPLE',sample(0))
else:
 b=int(args[args.index('--batch')+1]) if '--batch' in args else 0;frames=range(b,min(b+10,75))
 if '--test' in args:frames=[0,42,55,70]
 for i in frames:
  dest=P/'assets/renders'/('%04d.png'%i)
  if dest.exists():continue
  info=sample(i);sc.render.filepath=str(dest.with_name('pending-'+dest.name));start=time.time();bpy.ops.render.render(write_still=True);os.replace(sc.render.filepath,dest);info['seconds']=round(time.time()-start,3)
  with (P/'evidence/native-frames.jsonl').open('a')as f:f.write(json.dumps(info)+chr(10))
