"""Read-only approved native Mensa scene and original character rigs. Resumable atomic frames."""
import bpy,sys,math,json,time,os
from pathlib import Path
from mathutils import Vector
P=Path(__file__).resolve().parents[1];ROOT=P.parent
sys.path.insert(0,str(ROOT/'tools/python'))
# Load approved native arena without running its generator or touching its file.
with bpy.data.libraries.load(str(ROOT.parent/'game/art/mensa-b/mensa-b.blend'),link=False) as (src,dst):dst.scenes=[src.scenes[0]]
sc=dst.scenes[0];sc.name='PROMO Clip4 / approved Mensa B';bpy.context.window.scene=sc
fighters=[]
for name,pos,angle in [('Luca',(-1.6,0,.02),math.pi/2),('Assessment HSG',(1.6,.4,.02),-math.pi/2)]:
 # Resolve exact native scene names; evidence lists candidates if the name changes.
 names=[s.name for s in bpy.data.scenes]
 aliases={'Luca':['Luca Di Grazia','Luca di Grazia','Luca'],'Assessment HSG':['Assessment HSG','Assessment','Assessie','Assessie HSG','Assessment Hoodie']}
 source=next((bpy.data.scenes[n] for n in aliases[name] if n in names),None)
 if source is None:
  source=next((s for s in bpy.data.scenes if ('luca' if name=='Luca' else 'assess') in s.name.lower()),None)
 assert source is not None,names
 col=next(c for c in source.collection.children if c.name.startswith('CHARACTER'));sc.collection.children.link(col)
 root=next(o for o in col.all_objects if o.type=='EMPTY' and 'TRANSFORM ROOT' in o.name)
 root.location=pos;root.scale=(.70,)*3;root.rotation_euler.z=angle
 rig=next(o for o in col.all_objects if o.type=='ARMATURE');actions={t.name:t.strips[0].action for t in rig.animation_data.nla_tracks}
 rig.animation_data.action=None
 for tr in list(rig.animation_data.nla_tracks):rig.animation_data.nla_tracks.remove(tr)
 f={'name':source.name,'root':root,'rig':rig,'actions':actions,'home':Vector(pos),'strips':{}}
 for n,a in actions.items():
  tr=rig.animation_data.nla_tracks.new();st=tr.strips.new(n,1,a);st.use_animated_time=True;st.frame_end=151;st.blend_type='REPLACE';f['strips'][n]=(tr,st)
 fighters.append(f)
sc.render.engine='BLENDER_EEVEE';sc.eevee.taa_render_samples=32
sc.render.resolution_x=1920;sc.render.resolution_y=1080;sc.render.resolution_percentage=100
sc.render.image_settings.file_format='PNG';sc.render.image_settings.color_mode='RGB';sc.render.fps=30;sc.view_settings.view_transform='AgX'
sc.render.film_transparent=False
for o in sc.objects:
 if o.type=='LIGHT':o.data.use_shadow=False
# Same warm/cyan/green lighting language as approved preceding clips.
def light(n,loc,target,c,p,size):
 d=bpy.data.lights.new(n,'AREA');d.color=c;d.energy=p;d.shape='DISK';d.size=size;d.use_shadow=True
 o=bpy.data.objects.new(n,d);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
light('PROMO warm key',(-3,-4,3.1),(0,0,1),(1,.86,.68),600,4)
light('PROMO cyan fill',(3,-2,2.8),(0,0,1),(.28,.65,1),250,3)
light('PROMO green rim',(0,3,3.1),(0,0,1),(.35,1,.66),450,3)
camdata=bpy.data.cameras.new('PROMO lens');cam=bpy.data.objects.new('PROMO camera',camdata);sc.collection.objects.link(cam);sc.camera=cam;camdata.lens=28;camdata.clip_start=.035

def mat(n,c,e=0):
 m=bpy.data.materials.new(n);m.diffuse_color=(*c,1);m.use_nodes=True;b=m.node_tree.nodes.get('Principled BSDF');b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=.35
 if e:b.inputs['Emission Color'].default_value=(*c,1);b.inputs['Emission Strength'].default_value=e
 return m
gold=mat('PROMO golden chalk',(1,.65,.08),2);ceramic=mat('PROMO ivory plate',(.88,.87,.76));pink=mat('PROMO matchcut pink',(1,.21,.67),2);green=mat('PROMO matchcut lime',(.53,1,.25),1.5)
bpy.ops.mesh.primitive_cylinder_add(vertices=96,radius=.43,depth=.026,location=(0,-2,.80));plate=bpy.context.object;plate.name='PROMO cafeteria plate';plate.data.materials.append(ceramic)
for rad,m in [(.39,pink),(.30,green)]:
 bpy.ops.mesh.primitive_torus_add(major_radius=rad,minor_radius=.014,major_segments=80,minor_segments=8,location=(0,-2,.82));bpy.context.object.data.materials.append(m)
bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.048,depth=.36);chalk=bpy.context.object;chalk.name='PROMO Golden Chalk projectile';chalk.data.materials.append(gold)
# Actor-local guard accent, no bubble/invulnerability or teleport. Hood remains original model.
d=bpy.data.curves.new('PROMO Hood Up cloth sweep','CURVE');d.dimensions='3D';d.bevel_depth=.025;s=d.splines.new('POLY');s.points.add(23)
for k,p in enumerate(s.points):
 a=math.pi*.15+k/23*math.pi*.70;p.co=(1.48,.38+.21*math.cos(a),1.6+.30*math.sin(a),1)
guard=bpy.data.objects.new('PROMO Hood Up actor-local accent',d);sc.collection.objects.link(guard);guard.data.materials.append(green)
def act(f,n,q):
 for key,(tr,st) in f['strips'].items():tr.mute=key!=n
 a=f['actions'][n];f['strips'][n][1].strip_time=float(a.frame_range[0])+max(0,min(q,1))*float(a.frame_range[1]-a.frame_range[0])
def sample(i):
 t=i/30;A,B=fighters
 for f in fighters:f['root'].location=f['home'];act(f,'idle',t*.20)
 chalk.hide_render=True;guard.hide_render=True;target=Vector((0,.2,1.25));camdata.lens=28
 if t<.6:
  q=t/.6;u=1-(1-q)**2
  loc=Vector((0,-2-.04*(1-u)-4.9*u,2.02+.36*u));target=Vector((0,-2+.22*u,.81+.45*u))
  # Initial top-down circular plate centered; actual camera pulls back to the room.
  if q>.65:target=Vector((0,-1.86+(q-.65)/.35*2.06,1.10+(q-.65)/.35*.15))
 elif t<2.3:
  q=(t-.6)/1.7
  # Defense starts before launch/contact: turns condensed, damage remains visible.
  act(A,'attack',min(q*1.35,1));act(B,'defend',min(.20+q*.9,.80));guard.hide_render=not(.10<q<.78)
  loc=Vector((-.25+.5*q,-6.4+.35*q,2.35-.28*q))
  if .24<=q<=.76:
   p=(q-.24)/.52
   # Retimed approach slows before contact; no disconnected projectile cut.
   u=p if p<.67 else .67+(p-.67)*.55
   if p>.9:u=.7965+(p-.9)*2.035
   chalk.hide_render=False;chalk.location=Vector((-1.28,.03,1.48)).lerp(Vector((1.40,.36,1.51)),min(u,1));chalk.rotation_euler=(0,math.pi/2,q*3)
  if q>.76:
   act(B,'hit',min((q-.76)/.24*.60,.60));B['root'].location=B['home']+Vector((.12*math.sin((q-.76)/.24*math.pi),0,0))
   if q<.88:loc.x+=.035*math.sin((q-.76)*100)
 else:loc=Vector((0,-6.6,2.3))
 cam.location=loc;cam.rotation_euler=(target-loc).to_track_quat('-Z','Y').to_euler();sc.frame_set(i+1);bpy.context.view_layer.update()
 return {'frame':i,'time':t,'camera':list(loc),'fighterScenes':[f['name'] for f in fighters],'actions':[next(n for n,(tr,st) in f['strips'].items() if not tr.mute)for f in fighters]}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
if '--inspect' in args:
 print('NATIVE_SCENES',[(s.name,len(s.objects))for s in bpy.data.scenes]);print('FIGHTERS',[(f['name'],list(f['actions']))for f in fighters])
else:
 frames=[0,12,27,45,60,68] if '--test' in args else range(69)
 if '--batch' in args:
  b=int(args[args.index('--batch')+1]);frames=range(b,min(b+12,69))
 out=P/'assets/renders';out.mkdir(parents=True,exist_ok=True)
 for i in frames:
  dest=out/('%04d.png'%i)
  if dest.exists():continue
  info=sample(i);sc.render.filepath=str(out/('pending-%04d.png'%i));start=time.time();bpy.ops.render.render(write_still=True);os.replace(sc.render.filepath,dest);info['renderSeconds']=round(time.time()-start,3)
  with (P/'evidence/blender-frames.jsonl').open('a') as f:f.write(json.dumps(info)+'\n')
