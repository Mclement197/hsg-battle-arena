"""Read-only source scene, exact runtime Library GLB, native rigs + choreographed props."""
import bpy,sys,math,json,time
from pathlib import Path
from mathutils import Vector
P=Path(__file__).resolve().parents[1];ROOT=P.parent
sys.path.insert(0,str(ROOT/'tools/python'))
sc=bpy.data.scenes.new('PROMO / Clip2 Library');bpy.context.window.scene=sc
bpy.ops.import_scene.gltf(filepath=str(ROOT.parent/'game/public/assets/arenas/library.glb'))
# Keep exact arena meshes, do not substitute or remodel shelves.
for o in sc.objects:
 if o.type=='LIGHT':
  o.data.energy*=1.5;o.data.use_shadow=False
fighters=[]
for name,pos,angle in [('Tryhard',(-2.3,-2.5,0),math.pi/2+.315),('Bad Teacher',(2.3,-1,0),-math.pi/2+.315)]:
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
light('PROMO warm key',(-3,-6,6),(0,-1,1),(1,.86,.68),1700,5)
light('PROMO cyan fill',(4,-3,4),(0,-1,1),(.28,.65,1),1000,4)
light('PROMO green rim',(1,3,5),(0,-1,1),(.35,1,.66),2100,4)
camdata=bpy.data.cameras.new('PROMO camera');cam=bpy.data.objects.new('PROMO camera',camdata);sc.collection.objects.link(cam);sc.camera=cam;camdata.lens=27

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
sigma=empty('PROMO Formula / existing sigma projectile')
line('sigma',[(.3,0,.3),(-.3,0,.3),(.02,0,0),(-.3,0,-.3),(.3,0,-.3)],green,.045,sigma)
pen=empty('PROMO Red Pen / correction stroke');line('red correction',[(-.35,0,.3),(0,0,0),(.3,0,-.28)],red,.045,pen)
book=empty('PROMO Textbook / local defense');cube('book cover',(.18,.75,.96),(0,0,0),cover,book);cube('book pages',(.19,.66,.83),(.01,0,0),paper,book)
# Native source held book and pen remain, additional readable move props mirror runtime recipe.
page=empty('PROMO loose page');cube('loose page',(.8,.018,1.05),(0,0,0),paper,page)
for k in range(4):cube('page ink',(.56,.022,.013),(0,-.013,.28-k*.12),cover,page)

def pose(f,clip,q):
 a=f['actions'][clip];f['rig'].animation_data.action=a
 # all native actions share starting frame1; scene frame selects fractional action time
 return float(a.frame_range[0])+max(0,min(q,1))*float(a.frame_range[1]-a.frame_range[0])
def update_pose(f,clip,q):
 frame=pose(f,clip,q)
 # Evaluate each rig at independent local action time via a private copied action slot + NLA strip time.
 # Native actions have frame ranges24/36/48; map keys into master frame clock once below.
 return frame
# Retiming source actions through NLA animated strip_time keeps independent defend/attack/hit clocks.
for f in fighters:
 rig=f['rig'];rig.animation_data.action=None
 for tr in list(rig.animation_data.nla_tracks):rig.animation_data.nla_tracks.remove(tr)
 f['strips']={}
 for name,a in f['actions'].items():
  tr=rig.animation_data.nla_tracks.new();tr.name='PROMO '+name;st=tr.strips.new(name,1,a);st.use_animated_time=True;st.frame_end=151;st.blend_type='REPLACE';f['strips'][name]=(tr,st)
def act(f,name,q):
 for n,(tr,st) in f['strips'].items():tr.mute=n!=name
 st=f['strips'][name][1];a=f['actions'][name];st.strip_time=float(a.frame_range[0])+max(0,min(q,1))*float(a.frame_range[1]-a.frame_range[0])
def show(ob,yes):
 ob.hide_render=not yes
 for c in ob.children_recursive:c.hide_render=not yes

def sample(i):
 t=i/30;A,B=fighters
 A['root'].location=A['home'];B['root'].location=B['home']
 act(A,'idle',(t*.6)%1);act(B,'idle',(t*.6+.15)%1)
 for o in [sigma,pen,book,page]:show(o,False)
 if t<.7:
  q=t/.7;loc=Vector((-.8+q*.8,-9+q*2,3.0-q*.2));target=Vector((0,-1.6,1.25))
 elif t<2:
  q=(t-.7)/1.3;act(A,'attack',min(q*1.6,1));act(B,'hit',max(0,(q-.68)/.32))
  loc=Vector((-.4+q*.8,-7.1+q*.4,2.55));target=Vector((-.40,-1.65,1.25))
  if .22<q<.83:
   show(sigma,True);p=(q-.22)/.61;sigma.location=Vector((-1.8,-2.3,1.65)).lerp(Vector((2.15,-1.05,1.6)),p);sigma.rotation_euler=(0,0,p*math.pi*2)
 elif t<3.2:
  q=(t-2)/1.2
  # Brief slow approach on the exact same contact path, no freeze-frame slideshow.
  if q<.50:u=q*1.35
  elif q<.78:u=.675+(q-.50)*.22
  else:u=.7366+(q-.78)*1.1973
  act(A,'defend',min(.46+q*.3,.9));act(B,'attack',u)
  B['root'].location=B['home']+Vector((-1.75*math.sin(min(u,1)*math.pi/2),-.5*math.sin(min(u,1)*math.pi/2),0))
  show(book,True);book.location=(-1.72,-2.1,1.45+q*.12);book.rotation_euler=(0,.12+q*.08,-.22)
  if q>.22:
   show(pen,True);p=min((u-.25)/.65,1);p=max(p,0);pen.location=Vector((1.4,-1.3,1.8)).lerp(Vector((-1.58,-2.1,1.6)),p);pen.rotation_euler=(0,.15,p*.5)
  loc=Vector((.5,-6.9+q*.4,1.85));target=Vector((-.15,-1.75,1.25))
 else:
  q=min((t-3.2)/1.1,1);act(A,'attack',min(q*2,1));act(B,'defeat',max(0,(q-.27)/.73))
  loc=Vector((.2,-7.7+(t-3.2)*.25,2.9));target=Vector((0,-1.6,1.15))
  if q<.46:
   show(sigma,True);p=min(q/.42,1);sigma.location=Vector((-1.8,-2.3,1.65)).lerp(Vector((2.1,-1.05,1.55)),p);sigma.rotation_euler=(0,0,p*math.pi*2)
  if q>.5:
   # Native scholarly raised arm, not an advertised extra move.
   act(A,'special',.43+q*.12)
  if t>=4.3:
   z=(t-4.3)/.7;show(page,True);page.location=Vector((.6,-1.9,1.4)).lerp(loc+Vector((.1,.5,0)),z);page.rotation_euler=(z*2,-.3+z*.9,z*2.5);page.scale=(1+z*3,)*3
 cam.location=loc;cam.rotation_euler=(target-loc).to_track_quat('-Z','Y').to_euler()
 sc.frame_set(i+1);bpy.context.view_layer.update()
 return {'frame':i,'time':t,'camera':list(loc),'A':list(A['root'].location),'B':list(B['root'].location),'actions':[next(n for n,(tr,st) in f['strips'].items() if not tr.mute) for f in fighters]}
args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
frames=[10,42,82,113] if '--test' in args else range(150)
out=P/'assets/renders';out.mkdir(parents=True,exist_ok=True);report=[]
for i in frames:
 info=sample(i);sc.render.filepath=str(out/('%04d.png'%i));start=time.time();bpy.ops.render.render(write_still=True);info['renderSeconds']=round(time.time()-start,3);report.append(info)
(P/'evidence'/('blender-test.json' if '--test' in args else 'blender-render.json')).write_text(json.dumps(report,indent=2))
