"""Rebuild edge-on sculptures for the existing near-overhead map. Blender 5, no add-ons."""
import bpy, math
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete(use_global=False)
materials={}
def material(name,color):
 m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
 p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Metallic'].default_value=.12;p.inputs['Roughness'].default_value=.6
 materials[name]=m
for n,c in [('shell',(.48,.68,.72)),('ink',(.025,.13,.18)),('mint',(.24,.85,.62)),('gold',(.85,.55,.29)),('paper',(.86,.84,.69))]:material(n,c)
def cube(name,loc,size,mat):
 bpy.ops.mesh.primitive_cube_add(size=1,location=loc);o=bpy.context.object;o.name=name;o.dimensions=size;bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(materials[mat]);return o
def rod(name,a,b,r,mat):
 a,b=Vector(a),Vector(b);d=b-a
 bpy.ops.mesh.primitive_cylinder_add(vertices=10,radius=r,depth=d.length,location=(a+b)/2);o=bpy.context.object;o.name=name;o.rotation_euler=d.to_track_quat('Z','Y').to_euler();o.data.materials.append(materials[mat]);return o
def sphere(name,loc,r,mat):
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1,radius=r,location=loc);o=bpy.context.object;o.name=name;o.data.materials.append(materials[mat]);return o
# Author icons in Blender XY with shallow Z relief; glTF converts Z-up to Y-up.
for ident in ['browser','connector','hub','usage','graphs','verify']:
 start=set(bpy.data.objects)
 if ident=='browser':
  cube('browser-frame',(0,0,.24),(1.55,1.12,.18),'shell');cube('display',(0,-.08,.35),(1.33,.73,.06),'ink');cube('address',(0,.38,.35),(1.32,.11,.06),'mint')
  for x,w in [(-.36,.37),(.22,.49)]:cube('page-content',(x,-.06,.4),(w,.39,.04),'paper')
 elif ident=='connector':
  # Open tunnel arch lies in the readable XY plane, with depth and two feet.
  pts=[(.59*math.cos(i*math.pi/16),.59*math.sin(i*math.pi/16),.28) for i in range(17)]
  for a,b in zip(pts,pts[1:]):rod('arch',a,b,.12,'mint')
  for x in [-.59,.59]:cube('foot',(x,-.18,.24),(.24,.42,.28),'shell')
  rod('request',(-.45,-.22,.47),(.49,-.22,.47),.065,'gold')
  bpy.ops.mesh.primitive_cone_add(vertices=5,radius1=.18,depth=.33,location=(.67,-.22,.47));o=bpy.context.object;o.rotation_euler[1]=math.pi/2;o.data.materials.append(materials['gold'])
 elif ident=='hub':
  cube('signpost',(0,0,.21),(.18,1.5,.2),'shell')
  for y,x,w in [(.43,.12,1.35),(0,-.14,1.12),(-.43,.1,1.04)]:
   cube('direction',(x,y,.37),(w,.25,.2),'mint');cube('sign-mark',(x-.12,y,.49),(.48,.055,.03),'ink')
 elif ident=='usage':
  cube('dashboard',(0,0,.19),(1.55,1.15,.18),'shell');cube('chart',(0,0,.3),(1.38,.98,.05),'ink')
  for x,h in [(-.48,.28),(-.16,.46),(.16,.74),(.48,.59)]:cube('usage-bar',(x,-.35+h/2,.39),(.18,h,.12),'mint')
 elif ident=='graphs':
  pts=[(-.56,-.28,.3),(0,.57,.35),(.56,-.02,.3),(.25,-.57,.3)]
  for a,b in [(0,1),(1,2),(1,3),(2,3)]:rod('graph-edge',pts[a],pts[b],.055,'mint')
  for p in pts:sphere('graph-node',p,.21,'gold')
 elif ident=='verify':
  bpy.ops.mesh.primitive_torus_add(major_segments=24,minor_segments=8,location=(-.18,.17,.3),major_radius=.41,minor_radius=.09);bpy.context.object.data.materials.append(materials['gold'])
  rod('handle',(.13,-.16,.3),(.65,-.67,.3),.095,'gold')
  rod('check',(-.43,.16,.36),(-.25,-.04,.36),.05,'mint');rod('check',(-.25,-.04,.36),(.1,.35,.36),.05,'mint')
 pieces=list(set(bpy.data.objects)-start)
 parent=bpy.data.objects.new(ident,None);bpy.context.collection.objects.link(parent)
 for o in pieces:o.parent=parent
 # Tilt the face slightly toward the default camera, while keeping broad top silhouettes.
 parent.rotation_euler[0]=math.radians(10)
# Save editable source; export only geometry/materials, no cameras or external resources.
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'art/infrastructure.blend'))
bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/assets/infrastructure.glb'),export_format='GLB',export_animations=False,export_cameras=False,export_lights=False)
