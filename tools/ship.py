"""Run with blender -b --factory-startup -t 4 -P tools/ship.py. Units in metres."""
import bpy as b, bmesh, math, os, random
from math import sin, cos, pi
from mathutils import Vector, noise
from pathlib import Path
dest=Path(__file__).resolve().parents[1]/'site'/'assets'
b.ops.wm.read_factory_settings(use_empty=True)
random.seed(123)
mats={}
def mat(n,c,m=.5,r=.33,emit=0):
 a=b.data.materials.new(n)
 c=tuple((x/255)**2.2 for x in bytes.fromhex(c))+(1.,)
 a.diffuse_color=c
 a.use_nodes=True
 shader=a.node_tree.nodes.get('Principled BSDF')
 for prop,v in [('Base Color',c),('Roughness',r),('Metallic',m),('Emission Color',c),('Emission Strength',emit)]:
  shader.inputs[prop].default_value=v
 mats[n]=a
for n,c in [('porcelain','dce3e7'),('ash','8693a1'),('midnight','293343'),('carbon','121924'),('alloy','606d78'),('brass','ba7941'),('ochre','ff9619'),('navy','354458')]:mat(n,c,.36 if n in ('porcelain','ochre') else .64)
mat('canopy','16445b',.64,.11)
for n,c in [('plasma','42caff'),('core','c1faff'),('signal','ff5f12'),('port','ff2020'),('screen','3298bb')]:mat(n,c,0,.4,3 if n!='screen' else 1)
def mesh(verts,faces,m,bevel=0,name='armor'):
 me=b.data.meshes.new(name)
 me.from_pydata(verts,[],faces)
 bm=bmesh.new()
 bm.from_mesh(me)
 bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
 if bevel:
  bmesh.ops.bevel(bm,geom=list(bm.edges),offset=bevel,segments=2,affect='EDGES',clamp_overlap=True)
 bm.to_mesh(me)
 bm.free()
 obj=b.data.objects.new(name,me)
 b.context.collection.objects.link(obj)
 me.materials.append(mats[m])
 return obj
def loft(sections,m,bv=0,name='panel'):
 N=len(sections[0])
 v=sum(sections,[])
 f=[tuple(range(N)),tuple(range(len(v)-N,len(v)))]
 for j in range(len(sections)-1):
  for i in range(N):
   a=j*N+i; d=j*N+(i+1)%N
   f.append((a,d,d+N,a+N))
 return mesh(v,f,m,bv,name)
def panel(poly,z,h,m,bv=.02,shift=(0,0)):
 return loft([[(x+i*shift[0],y+i*shift[1],z+i*h) for x,y in poly] for i in (0,1)],m,bv)
def box(x,y,z,w,d,h,m,bv=.014):
 return panel([(x+u*w/2,y+v*d/2) for u,v in [(-1,-1),(-1,1),(1,1),(1,-1)]],z-h/2,h,m,bv)
def rod(a,d,r,m,n=10,r2=None):
 t=(Vector(d)-Vector(a)).normalized()
 u=t.orthogonal().normalized()
 v=t.cross(u)
 return loft([[tuple(Vector(o)+(u*cos(i*pi*2/n)+v*sin(i*pi*2/n))*s) for i in range(n)] for o,s in [(a,r),(d,r2 or r)]],m)
def body(x,rows,m,bv=.04):
 return loft([[(x+u*w,y,z+v*h) for u,v in [(-.64,1),(.64,1),(1,.36),(1,-.46),(.65,-1),(-.65,-1),(-1,-.46),(-1,.36)]] for y,z,w,h in rows],m,bv)
def export(n,join=True):
 b.ops.object.select_all(action='SELECT')
 if join:
  b.context.view_layer.objects.active=b.context.selected_objects[0]
  b.ops.object.join()
  b.context.object.name=n
 b.ops.export_scene.gltf(filepath=str(dest/(n+'.glb')),export_format='GLB',export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
 b.ops.object.delete(use_global=False)
# OR-02: pressure vessel, dorsal fairing, optical canopy and layered thermal tiles
body(0,[(-4.1,.04,1.75,.64),(-2,.1,2.14,1),(2,.14,1.48,.83),(6.4,0,.87,.54),(9.8,0,.32,.2)],'midnight')
body(0,[(-3.78,.36,1.67,.68),(-1,.66,1.5,.7),(1,.57,1.36,.67),(5,.31,.93,.55),(9.77,.07,.32,.21)],'porcelain')
body(0,[(-1.35,1.04,.86,.33),(.86,1.2,1,.67),(2.3,1.12,.83,.59),(5.64,.68,.49,.17)],'canopy')
body(0,[(-3.94,.76,.95,.38),(-1.1,1.1,.97,.49),(.33,1.34,.89,.55),(.75,1.48,.83,.43)],'ash')
body(0,[(-3.6,1.15,.61,.1),(-1.1,1.56,.52,.12),(.08,1.82,.46,.11)],'porcelain')
box(0,-4.07,.1,2.22,.16,.85,'alloy',.05)
for j in range(11):
 box((j-5)*.19,-4.17,.1,.12,.07,.68,'carbon')
 if j%3:box((j-5)*.19,-4.21,.3,.07,.02,.055,'signal',0)
for s in [-1,1]:
 def wing(p,z,h,m,b=.02,shift=(0,0)):
  return panel([(s*x,y) for x,y in p],z,h,m,b,(s*shift[0],shift[1]))
 def line(x,y,z,w,d,h,m,b=.014):box(s*x,y,z,w,d,h,m,b)
 wing([(1,5.6),(2,4.5),(10.45,-3.7),(10.28,-5.03),(7.6,-4.32),(4,-3.6),(1,-2)],-.27,.54,'midnight',.08)
 wing([(1.22,5.1),(3.45,2.75),(3.38,-3.26),(1.51,-2.51)],.22,.29,'ash')
 wing([(1.22,5.3),(2.25,4.14),(2.17,-1.26),(1.62,-2.92)],.41,.21,'porcelain')
 wing([(3.6,2.6),(9.95,-3.46),(9.9,-4.47),(5.8,-3.74),(4,-2.8)],.23,.095,'porcelain')
 wing([(4.63,.82),(8.31,-2.72),(7.53,-2.34),(4.54,.37)],.33,.03,'midnight',.006)
 wing([(7,-.65),(7.43,-1.04),(7.4,-4.13),(6.96,-4.04)],.335,.04,'ochre')
 wing([(7.6,-1.21),(7.78,-1.4),(7.76,-4.19),(7.59,-4.15)],.335,.04,'midnight')
 wing([(5,-2.14),(6.71,-2.67),(6.7,-3.73),(5,-3.3)],.33,.06,'alloy')
 for j in range(8):line(5.22+j*.18,-2.73-.05*j,.405,.095,.91,.042,'carbon')
 for x in [8.32,8.77,9.22,9.67]:
  line(x,-4.15-(x-8.3)*.18,.27,.41,.67,.11,'alloy')
 line(9.99,-4.12,.18,.25,2.05,.48,'carbon')
 rod((9.99*s,-5.21,.16),(9.99*s,-2.14,.16),.16,'ash',8,.045)
 line(10,-5.28,.2,.17,.15,.13,'port' if s<0 else 'plasma')
 # double nacelles and vectored exhaust
 for X,Y,S in [(3.36,-5.21,1),(5.76,-4.83,.49)]:
  x=s*X
  body(x,[(Y+.44*S,.15,1.07*S,.93*S),(Y+2*S,.19,1.21*S,1.09*S),(Y+6.2*S,.1,1.01*S,.85*S),(Y+9.7*S,0,.57*S,.49*S)],'carbon')
  body(x,[(Y+1.26*S,.33,1.09*S,.91*S),(Y+3.84*S,.23,1.2*S,1.24*S),(Y+6.41*S,.23,1.04*S,.91*S),(Y+9.71*S,0,.55*S,.61*S)],'porcelain')
  for i in range(5):
   line(X,Y+(2+i*.27)*S,.33+(.92+.033*(i+2))*S,1.16*S,.17*S,.075*S,'midnight')
  for d,l,r,t,m in [(1.5,.91,1.13,1.04,'alloy'),(.98,.47,1.12,1.13,'carbon'),(.87,.13,1.15,1.15,'brass'),(.72,.6,1.1,.98,'midnight'),(.22,.21,.93,.91,'ash'),(.025,.12,.86,.86,'carbon'),(-.1,.04,.72,.72,'plasma'),(-.14,.02,.53,.53,'core')]:
   rod((x,Y+d*S,.15),(x,Y+(d-l)*S,.15),r*S,m,32,t*S)
  for i in range(18):
   a=i*pi/9
   rod((x+S*cos(a)*1.12,Y+.66*S,.15+S*sin(a)*1.12),(x+S*cos(a),Y+.055*S,.15+S*sin(a)),.087*S,'alloy',6)
 wing([(3.95,-3.61),(4.32,-3.57),(4.26,1.2),(3.98,1.46)],.87,2.28,'midnight',.036,(1.21,-2.93))
 wing([(5.15,-6.53),(5.53,-6.51),(5.48,-1.73),(5.18,-1.52)],3.11,.16,'ochre',.02,(.08,-.22))
 line(5.35,-6.71,3.21,.2,.16,.09,'signal')
 line(2,-2,.69,.24,4,.16,'ochre')
 for j in range(9):
  line(1.48,-3.94+.25*j,.75,.47,.14,.18,'carbon')
  line(.87,-3.48+.19*j,1.08+.046*j,.14,.1,.09,'navy')
 for j in range(3):
  rod((s*(1.61+j*.25),-4.39,.11),(s*(1.61+j*.25),1,.11),.125,'brass' if j==1 else 'alloy')
 for y in (1.6,2.82,4.01):
  rod((s*.92,y,.92),(s*.39,y,2.08-y*.228),.048,'carbon')
 rod((s*.32,6.6,.72),(s*.21,9.31,.31),.064,'ochre')
 line(2.12,-4,.64,.09,.48,.065,'core')
 rod((s*.16,8.8,0),(s*.16,10.98,0),.044,'alloy',8,.017)
export('Odyssey')
# immersive canopy, instrument binnacles and shielded cabling
for s in [-1,1]:
 rail=[(s*1.25,1.06,-.8),(s*1.07,1.34,-.35),(s*.84,1.36,.41),(s*.52,1.17,.64),(s*.35,.42,.8)]
 for a,d in zip(rail,rail[1:]):
  rod(a,d,.066,'midnight',8)
  for delta,m,w in [(.064,'alloy',.021),(-.051,'ash',.012),(.035,'screen',.007)]:
   rod((a[0]+delta*s,a[1]-.042,a[2]),(d[0]+delta*s,d[1]-.042,d[2]),w,m)
  rod(a,Vector(a).lerp(Vector(d),.17),.077,'carbon',8)
 box(s*.94,1.17,-.49,.85,.35,.31,'carbon',.06)
 box(s*.84,1.08,-.386,.54,.21,.053,'alloy')
 for j in range(7):
  box(s*(.626+j*.068),.98,-.353,.05,.084,.045,'ochre' if j==1 else 'navy',.005)
  box(s*(.626+j*.068),.943,-.345,.03,.008,.006,'signal' if j%4==0 else 'core',.001)
 for i in range(3):
  rod((s*(.97+.044*i),.71,-.45),(s*(1.11+.044*i),1.48,-.16),.023,'brass' if i==1 else 'alloy')
 rod((s*.84,1.36,.41),(s*.45,1.41,.7),.031,'carbon')
box(0,1.33,-.77,2.65,.7,.57,'midnight',.074)
box(0,1.29,-.47,1.52,.4,.16,'carbon',.036)
box(0,1.055,-.443,1.08,.064,.205,'alloy',.021)
box(0,1.023,-.442,1.054,.022,.183,'carbon',.009)
box(0,1.25,.665,1.26,.38,.2,'carbon',.037)
for s in [-1,1]:
 rod((s*.04,1.18,.56),(s*.48,1.18,.56),.006,'screen')
 for j in range(4):
  x=s*(.565+j*.063)
  rod((x,1.08,-.445),(x,1.01,-.445),.026,'ash',12)
  rod((x,1.012,-.445),(x,1.003,-.445),.016,'signal' if j==0 else 'carbon',12)
export('Cockpit')
b.ops.mesh.primitive_uv_sphere_add(segments=192,ring_count=96,radius=1)
a=b.context.object
a.name='Globe'
b.ops.object.shade_smooth()
b.ops.object.select_all(action='DESELECT')
for j in range(6):
 b.ops.mesh.primitive_ico_sphere_add(subdivisions=5,radius=1)
 a=b.context.object
 a.name='Rock'+str(j)
 for v in a.data.vertices:
  p=v.co.copy()
  n=sum(noise.noise_vector(p*k+Vector((j,0,2)))[1]*w for k,w in [(2,.21),(6,.067),(17,.022),(45,.012)])
  if j==5:n+=abs(p.x)*.27-.26*math.exp(-p.x*p.x*12)
  v.co=Vector((p.x*(1.15+j*.025),p.y,p.z*(.86-j*.041)))*(1+n)
 b.ops.object.shade_smooth()
 b.ops.object.select_all(action='DESELECT')
# four-sided ring cross-section, independent inclined orbital particle swarms rendered at run time
loft([[(r*cos(i*pi/256),r*sin(i*pi/256),z) for r,z in [(1,-1),(2,-1),(2,1),(1,1)]] for i in range(513)],'ash',0,'Annulus')
export('Celestial',False)
