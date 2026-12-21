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
# ODYSSEY II / survey cruiser. Blender X starboard, Y bow, Z zenith.
# Length 300 m. Flight origin at the centre of the spine.
mat('ceramic','eef1ed',.28,.31)
mat('copper','bb6b34',.72,.28)
mat('teal','135c76',.47,.28)
mat('lamp','ffe2b0',.05,.32,2)
mat('pad','182229',.02,.74)
mat('green','56ffc6',.01,.24,2)
def tube(x,y,z,r,length,m,n=24,r2=None):
 return rod((x,y,z),(x,y+length,z),r,m,n,r2)
def stripe(x,y,z,w,l,h,m):
 box(x,y,z,w,l,h,m,0)
def segment(x,y,z,w,h,length,m):
 body(x,[(y,z,w*.94,h*.92),(y+length*.12,z,w,h),(y+length*.88,z,w,h),(y+length,z,w*.94,h*.92)],m,.34)
# Lathe a closed annular cross section (distance along hull, radius).
# The bore stays open so the bell and magnetic collars have real depth.
def collar(x,profile,material,segments=48):
 verts=[]
 faces=[]
 for i in range(segments):
  a=2*pi*i/segments
  for y,r in profile:verts.append((x+r*cos(a),y,r*sin(a)))
 count=len(profile)
 for i in range(segments):
  for k in range(count):
   j=(i+1)%segments
   l=(k+1)%count
   faces.append((i*count+k,i*count+l,j*count+l,j*count+k))
 mesh(verts,faces,material,name='nozzle')
# Pressure hull, equipment keel and bow shield
body(0,[(-136,0,15,11),(-107,-1,27,21),(-51,-1,32,23),(34,0,31,23),(96,0,24,19),(138,1,13,12),(149,2,7,6)],'midnight',.8)
body(0,[(-94,-16,12,7),(-46,-20,17,9),(-11,-23,13,12),(29,-22,13,9),(125,-5,7,5)],'alloy',.6)
for j,(y,w,h,l) in enumerate([(-108,28,22,20),(-86,31,25,21),(-63,32,25,19),(-42,32,24,16),(-24,33,24,21),(0,32,25,24),(27,31,24,22),(51,29,23,20),(73,28,22,21),(96,24,19,22)]):
 segment(0,y,0,w,h,l,'porcelain' if j not in [1,4,7] else 'ash')
 stripe(0,y+l*.5,h+.02,w*.91,l*.62,.6,'midnight')
 for k in range(6):
  stripe(0,y+l*(.25+.1*k),h+.5,w*.81,.6,.55,'alloy')
 for s in (-1,1):
  stripe(s*w*.55,y+l*.5,h+.22,w*.12,l*.72,.45,'ochre' if j in (2,7) else 'ceramic')
  stripe(s*w,y+l*.5,1,.63,l*.83,9,'midnight')
  for deck in (-1,1):
   for k in range(5):
    stripe(s*(w+.38),y+l*(.19+.15*k),deck*1.94,.24,l*.084,1.1,'lamp' if random.random()<.31 else 'screen')
body(0,[(112,0,24,19),(126,0,21,16),(142,1,14,12),(150,1,8,8)],'ceramic',.45)
body(0,[(88,16,12,4),(100,18,14,5),(135,13,7,3),(147,10,5,2)],'teal',.2)
# Bridge shell, armoured window eyebrow and aft comms
body(0,[(24,21,14,5),(46,24,18,8),(69,24,17,8),(79,22,14,5)],'midnight',.6)
body(0,[(42,29,15,3),(48,30,16,4),(70,30,14,4)],'canopy',.2)
body(0,[(39,33,16,1),(53,34,17,2),(71,34,14,1)],'ceramic',.26)
for i in range(-3,4):
 stripe(i*3.88,70.2,30,3.2,.4,3,'screen')
for y in [29,-55]:
 rod((0,y,21),(0,y,39),2,'carbon',12,.82)
 for h in [30,34,37]:
  rod((-6,y,h),(6,y,h),.33,'ash')
 stripe(0,y,39,1.5,1.5,1.6,'port')
# Shuttle bay with docking lights and approach markings
segment(0,-135,0,18,14,31,'ash')
stripe(0,-135.5,0,27,1,18,'carbon')
for i in range(10):stripe(0,-136.1,-7+i*1.55,24,.2,1.2,'navy')
stripe(0,-136.5,9,24,.7,.6,'lamp')
for s in [-1,1]:
 def plate(points,z,h,m,bv=.2,shift=(0,0)):
  panel([(s*x,y) for x,y in points],z,h,m,bv,(s*shift[0],shift[1]))
 def block(x,y,z,w,d,h,m,bv=.14):
  box(s*x,y,z,w,d,h,m,bv)
 for j in range(5):
  block(13.3,-136.4,-7+j*3.5,.7,.3,1.8,'signal',0)
 # Braced outriggers, heat exchangers, exposed supply lines
 plate([(15,66),(33,50),(61,-4),(61,-104),(42,-129),(14,-112)],-7,15,'midnight',1)
 plate([(20,54),(38,34),(63,-13),(58,-94),(19,-100)],6,3,'ash')
 plate([(27,41),(35,32),(58,-7),(54,-18),(30,8)],9,1.1,'ochre')
 for y in [-109,-85,-60,-28,-5,14]:
  rod((s*24,y,12),(s*48,y-14,8),2.9,'alloy',8)
  rod((s*25,y+4,12),(s*48,y-10,8),.94,'copper',8)
 for i in range(4):
  x=25+i*1.45
  tube(s*x,-119,13-(i*.65),.63,126,'brass' if i%2 else 'carbon',8)
 for i in range(3):
  y=-79+i*28
  block(62,y,-1,15,25,3,'alloy')
  for k in range(9):
   block(64,y-10+k*2.5,1,10,1.8,.7,'teal',0)
  block(69,y,1,.72,23,1,'brass',0)
 # Two-deck outboard habitation module and rescue capsules
 for j in range(5):
  y=12+17*j
  x=34-j*1.8
  tube(s*x,y,1,5.6,14,'ash',12,5.2)
  tube(s*x,y+.6,1,5.75,2,'ochre',12)
  block(x,y+7,6.44,3,7,.55,'navy')
  for k in range(3):block(x,y+4+k*2.8,6.79,1.8,1,.22,'core',0)
 # Reactor cowling, segmented magnetic nozzles, luminous cooling channels
 x=s*47
 body(x,[(-130,0,18,16),(-99,0,22,21),(-58,0,21,20),(-14,1,18,17),(13,1,14,12),(32,0,8,6)],'carbon',.8)
 for j,(y,w,h,l) in enumerate([(-125,21,21,24),(-98,22,22,25),(-70,22,21,23),(-41,21,20,26),(-11,18,18,19)]):
  segment(x,y,0,w,h,l,'ceramic' if j!=2 else 'teal')
  block(47,y+l*.5,h+.2,15,l*.66,.8,'navy')
  for k in range(5):
   block(47,y+l*(.27+k*.11),h+.68,13,1,.31,'alloy' if k else 'plasma',0)
  block(56.6,y+l*.5,h+.4,2.4,l*.64,.72,'ochre')
 # Recessed plasma chamber, inner heat shield and segmented ceramic lip
 tube(x,-142,0,10,2,'core',48)
 collar(x,[(-149.8,13.4),(-149.8,14.5),(-146,17),(-144,17),(-144,13)],'carbon')
 collar(x,[(-149.74,12.3),(-149.74,13.35),(-144,13.35),(-144,11.1)],'plasma')
 collar(x,[(-149.88,11.42),(-149.88,12.38),(-144,11.3),(-141,9.6),(-141,8.8)],'midnight')
 for y in (-148.6,-146.4,-144.2):
  r=11.25-(y+149)*.31
  collar(x,[(y,r),(y,r+.64),(y+.7,r+.42),(y+.7,r-.22)],'plasma')
 tube(x,-145,0,6.4,4,'plasma',40,7.7)
 tube(x,-145.25,0,5.45,.4,'core',40)
 for i in range(24):
  a=2*pi*i/24
  def leaf(y,r,half):
   return [(x+radius*cos(a+angle),y,radius*sin(a+angle))
           for radius,angle in [(r,-half),(r+.6,-half),(r+.6,half),(r,half)]]
  loft([leaf(-150,14.44,.113),leaf(-147,16.62,.105),leaf(-144.7,16.87,.09)],
       'ash' if i%3 else 'ceramic',name='iris')
 for y,r,d,r2,m in [(-144,17,6,19,'midnight'),(-138,19,2,19,'brass'),(-136,19,6,18,'alloy'),(-130,18,5,20,'carbon')]:
  tube(x,y,0,r,d,m,40,r2)
 for i in range(28):
  a=i*pi/14
  rod((x+15.1*cos(a),-148,15.1*sin(a)),(x+19*cos(a),-131,19*sin(a)),.85,'alloy',6)
  if not i%2:rod((x+17*cos(a),-143,17*sin(a)),(x+19.4*cos(a),-133,19.4*sin(a)),.56,'plasma',6)
 # Streamlined fairings over the segmented spine of each engine pod.
 # Low guide lights follow the fairing seam.
 for k in (-1,1):
  def rail_section(y,width,h):
   return [(x+k*u*width,y,z*h) for u,z in
           [(.36,.92),(.65,.83),(.84,.55),(.80,.77),(.63,1.03),(.42,1.055)]]
  for j,(a,b0,w,h) in enumerate([(-127,-102,21,21),(-101,-72,22,22),(-71,-43,22,21),(-42,-13,21,20)]):
   loft([rail_section(a,w*.94,h*.95),rail_section(a+4,w,h),
         rail_section(b0-3,w,h),rail_section(b0,w*.97,h*.97)],'porcelain',.19)
   rod((x+k*.64*w,a+4,h*1.025),(x+k*.64*w,b0-3,h*1.025),.19,'screen' if j!=2 else 'lamp',6)
 # Dorsal guidance fins, navigation beacons and RCS quads
 plate([(52,-113),(56,-114),(56,-61),(52,-59)],16,18,'midnight',.28,(7,-18))
 plate([(59,-131),(63,-132),(63,-79),(59,-77)],34,1.5,'ochre')
 block(61,-131,35.4,3,3,1,'port' if s<0 else 'green')
 for y in (-112,-36):
  for k in range(3):
   rod((s*66,y+k*3,0),(s*70,y+k*3,0),1.2,'carbon',12,1.6)
   rod((s*70,y+k*3,0),(s*70.2,y+k*3,0),.95,'screen',12)
 for y in (-81,-53,-27,-1):
  tube(s*18,y,21,3.2,18,'alloy',12)
  tube(s*18,y+2,21,3.5,3,'brass',12)
# Propellant feed collars and forward/lateral attitude-control packs
for s in (-1,1):
 for y in (106,124):
  x=(22 if y==106 else 19)*s
  for z in (-2.6,2.6):
   rod((x,y,z),(x+5*s,y,z),1.9,'alloy',16,2.3)
   rod((x+5*s,y,z),(x+5.18*s,y,z),1.51,'carbon',16)
   rod((x+5.18*s,y,z),(x+5.21*s,y,z),.78,'screen',16)
 for x in [s*8.7,s*14.1]:
  tube(x,123,-4,3.35,14,'midnight',20,2.7)
  tube(x,137,-4,2.75,.38,'alloy',20)
  tube(x,137.38,-4,2.2,.12,'carbon',20)
 for y in (-121,-63,-7):
  for z in (-1,1):
   for dx in (-2.3,2.3):
    x=s*(47+dx)
    rod((x,y,z*17),(x,y,z*23),2.2,'midnight',16,1.62)
    rod((x,y,z*23),(x,y,z*23.2),1.3,'brass',16)
    rod((x,y,z*23.2),(x,y,z*23.32),1.1,'carbon',16)
 for x in (9,14):
  for k in range(3):
   tube(s*x,-137.2,-7+k*7,1.32,1.3,'carbon',12)
   tube(s*x,-137.4,-7+k*7,.63,.3,'screen',12)
 for i in range(16):
  t=2*pi*i/16
  tube(s*47+13.76*cos(t),-149.94,13.76*sin(t),.76,1.16,'alloy',8)
  tube(s*47+13.76*cos(t),-150,13.76*sin(t),.31,.13,'lamp',8)
export('Odyssey')
# Command deck. Eye point at (0,0,0), 24 m wide, 19 m deep with an 8 m clear height.
box(0,-.5,-2.88,24,19,.4,'carbon')
box(0,-.5,5.36,24,19,.36,'midnight')
box(0,-9.92,1.1,24,.32,8,'navy')
box(0,8.84,-2.37,24,.4,.83,'navy')
box(0,8.87,4.93,24,.42,.8,'midnight')
for i in range(-5,6):
 for j in range(8):
  stripe(i*2,-8.5+j*2.27,-2.65,1.96,2.22,.13,'alloy' if abs(i)>3 else 'navy')
 box(i*2,-.5,5.04,1.93,18.75,.27,'carbon')
 for j in range(5):
  stripe(i*2,-8+j*3.7,4.87,1.12,3.54,.14,'navy')
  if abs(i)%2:stripe(i*2,-8+j*3.7,4.76,.09,2.9,.06,'lamp')
for s in (-1,1):
 # Front and side window spars, pressure seals, secondary lighting
 for x,lean in [(5.8,-1.35),(10.9,-1.4)]:
  for shift,r,m,y in [(0,.29,'midnight',8.44),(.28,.13,'alloy',8.49),(-.26,.056,'ash',8.39),(.18,.032,'screen',8.13)]:
   rod((s*(x+shift),y,-2.3),(s*(x+lean+shift),y,4.6),r,m,8)
 for z in [-1.95,4.52]:
  box(s*5.9,8.42,z,11.85,.55,.4,'carbon')
  stripe(s*5.9,8.11,z,11.85,.08,.08,'alloy')
  stripe(s*5.9,8.03,z+.1,11.65,.04,.034,'screen')
 box(s*11.86,-.5,-1.93,.26,19,1.76,'midnight')
 box(s*11.86,-5,1,.26,10,8,'navy')
 for y in [-9,-5,-1,3.5,8]:
  box(s*11.52,y,1.1,.6,.54,8,'alloy')
  rod((s*11.2,y,3.1),(s*9.5,y,4.9),.33,'carbon',8)
  stripe(s*11.17,y,1.28,.08,.14,5.6,'lamp')
  for i in range(3):
   rod((s*(10.3+i*.28),y,4.3),(s*(10.3+i*.28),y+4,4.3),.086,'copper' if i==0 else 'carbon',8)
 # Divided operations bays
 for x,y in [(3.5,4.1),(8,2.5),(8,-3.2),(4.3,-6.5)]:
  x*=s
  box(x,y,-1.74,3.14,1.27,1.58,'midnight',.11)
  box(x,y,-.91,3.32,1.46,.26,'alloy',.07)
  box(x,y+.27,-.55,2.97,.25,.86,'carbon',.055)
  for i in (-1,0,1):
   stripe(x+i*.94,y+.125,-.56,.87,.026,.65,'canopy')
   for side in (-1,1):
    stripe(x+i*.94+side*.449,y+.079,-.56,.012,.034,.695,'alloy')
   stripe(x+i*.94,y+.075,-.91,.8,.032,.019,'teal')
   for k in range(3):
    stripe(x+i*.94-.38+k*.058,y+.08,-.2,.036,.034,.014,'green' if k==1 else 'screen')
  for i in range(14):
   stripe(x-1.32+i*.2,y-.47,-.745,.13,.21,.1,'ochre' if i in (2,8) else 'carbon')
   stripe(x-1.32+i*.2,y-.61,-.71,.09,.04,.04,'lamp' if i%3==0 else 'screen')
  # Shock mounted watch seats with head restraints, rails and armrests
  y-=1.83
  rod((x,y,-2.7),(x,y,-1.78),.22,'alloy',12)
  box(x,y,-1.82,1.07,1.09,.36,'pad',.12)
  box(x,y-.51,-1.03,1.04,.31,1.46,'alloy',.11)
  box(x,y-.575,-.39,.7,.43,.47,'pad',.09)
  box(x,y-.7,-.98,.8,.17,.87,'midnight',.07)
  stripe(x,y-.8,-.64,.45,.055,.035,'screen')
  # Reclining seat pan, bolsters, harness tracks and head restraint
  box(x,y-.29,-.93,.86,.24,1.24,'pad',.09)
  box(x,y-.805,-1.15,.44,.11,.45,'carbon',.032)
  for j in range(6):
   stripe(x,y-.869,-1.27+j*.054,.35,.03,.019,'alloy')
  for a in [-1,1]:
   rod((x+a*.49,y-.58,-1.72),(x+a*.41,y-.67,-.51),.074,'carbon',10,.045)
   rod((x+a*.37,y-.58,-.78),(x+a*.27,y-.64,-.18),.053,'ash',10)
   box(x+a*.31,y-.814,-.975,.068,.053,.58,'alloy')
   box(x+a*.33,y-.47,-.42,.11,.36,.37,'pad',.049)
   stripe(x+a*.31,y-.854,-.8,.04,.03,.15,'signal' if a==1 else 'screen')
   rod((x+a*.53,y-.42,-1.72),(x+a*.53,y+.34,-1.27),.064,'ash',8)
   box(x+a*.53,y,-1.33,.18,.91,.16,'pad',.04)
 for j in range(5):rod((s*5.4,-8+j*2,-2.64),(s*5.4,-8+j*2,-1.57),.04,'ash')
 rod((s*5.4,-8,-1.57),(s*5.4,0,-1.57),.07,'brass')
 stripe(s*5.4,-3,-2.52,.08,12,.09,'screen')
 box(s*3.3,-9.58,.2,2.4,.33,5.8,'midnight')
 stripe(s*3.3,-9.39,.44,.12,.09,4.7,'lamp')
# Central guidance station and instrument bezel. Runtime displays face the player.
box(0,2.89,-1.85,3.44,1.47,1.6,'navy',.11)
box(0,2.81,-1.12,3.71,1.51,.29,'carbon',.08)
box(0,2.53,-.84,3.03,.25,.59,'alloy',.055)
box(0,2.39,-.84,2.91,.08,.53,'carbon',.03)
for s in (-1,1):
 for k in range(4):
  x=s*(1.5+k*.11)
  tube(x,2.13,-.85,.048,.18,'ash',12)
  tube(x,2.09,-.85,.032,.06,'signal' if not k else 'screen',12)
 for k in range(10):
  stripe(s*(.12+k*.14),2.18,-.955,.094,.14,.064,'navy' if k%3 else 'ochre')
 box(s*1.68,2.59,-.83,.54,.53,.57,'midnight',.053)
# Aft chart well
rod((0,-5,-2.62),(0,-5,-1.36),1.12,'carbon',32,1.55)
rod((0,-5,-1.35),(0,-5,-1.26),1.45,'screen',32)
box(0,-9.6,.4,4,.31,5.7,'carbon',.05)
for s in (-1,1):box(s*.96,-9.36,.4,1.87,.18,5.4,'alloy',.05)
# Raised command dais and split access stairs
box(0,-1,-2.125,4.94,6.5,.91,'midnight',.14)
for i in range(5):
 box(0,-4.5-i*.28,-2.6+.105*(5-i),3.48,.33,.21*(5-i),'alloy',.034)
 stripe(0,-4.67-i*.28,-2.65+.21*(5-i),3.15,.021,.024,'screen')
for s in (-1,1):
 stripe(s*2.21,-1,-1.649,.045,6.3,.022,'lamp')
 for y in (-3.9,-2.3,-.6,1.18):
  rod((s*2.4,y,-1.7),(s*2.4,y,-.73),.045,'alloy',10)
 rod((s*2.4,-3.95,-.73),(s*2.4,1.2,-.73),.058,'carbon',12)
 # Hinged command display guards, detented selectors and backlit legends
 for j in range(5):
  x=s*(1.33+j*.105)
  box(x,2,-1.005,.079,.212,.14,'carbon',.012)
  stripe(x,1.94,-.93,.048,.062,.016,'lamp' if j==0 else 'screen')
 for z in (-1.06,-.58):
  stripe(s*.73,2.315,z,1.45,.04,.025,'carbon')
 for x in (.1,.64,1.2,1.39):
  tube(s*x,2.286,-.58,.016,.034,'brass',10)
 # Recessed overhead truss, grab rails, paired service panels and heat vents
 for j in range(5):
  x=s*(1.1+j*2.18)
  box(x,7.9,4.98,2.14,1.26,1.05,'midnight',.14)
  box(x,7.22,4.99,2.04,.143,.85,'carbon',.04)
  box(x,7.155,4.98,1.91,.09,.72,'navy',.05)
  stripe(x,7.089,4.705,1.73,.05,.032,'screen' if j%2 else 'lamp')
  for i in range(11):
   stripe(x+s*(-.58+i*.115),7.072,5.08,.068,.06,.25,'carbon')
  for a in (-.84,.84):
   tube(x+a,7.026,5.06,.042,.13,'ash',10)
   tube(x+a,7.008,5.06,.024,.035,'carbon',10)
  rod((x-.91,7.1,4.5),(x+.91,7.1,4.5),.046,'alloy',12)
 # Articulated forward window corners and ceramic rib reinforcement
 for x in (5.8,10.9):
  for z in (-1.48,1.54,4.06):
   cx=s*(x-(z+2.3)*.195)
   box(cx,8.15,z,.71,.52,.4,'navy',.064)
   for i in (-1,1):tube(cx+i*.22,7.85,z,.061,.08,'ash',12)
  rod((s*(x-.15),8.15,-1.81),(s*(x-1.18),8.15,3.95),.06,'brass',10)
  rod((s*(x-1.04),8.29,3.08),(s*(x-2.4),8.29,4.51),.158,'midnight',8)
  rod((s*(x-1.22),8.11,3.14),(s*(x-2.41),8.11,4.39),.026,'screen',8)
  rod((s*(x-.32),8.12,-.91),(s*(x-1.29),8.12,-1.92),.146,'alloy',8)
 for y in (1,4.42,7.3):
  box(s*5.1,y,4.88,.64,.23,.83,'navy',.06)
  rod((s*4.7,y,4.48),(s*7.9,y,4.48),.083,'alloy')
  rod((s*4.98,y,4.46),(s*7.61,y,4.46),.089,'lamp')
 # Port and starboard eye-level stations
 for i in range(3):
  x=s*(3.08+i*.43)
  box(x,4.48,-.013,.34,.18,.15,'carbon',.02)
  stripe(x,4.374,-.015,.21,.024,.025,'lamp' if i==1 else 'screen')
# Compound-curved transparent windscreen. Side returns wrap to either
# beam. Keep it as one material for view-dependent reflections and drops.
mat('windscreen','85b6d2',.06,.08)
def arch(a):
 t=abs(a)/(pi/2)
 return (11.64*sin(a),8.72*cos(a)**.69,4.32-1.32*t*t+.17*cos(a))
panes=[]
for i in range(73):
 a=pi*(i/72-.5)
 x,y,z=arch(a)
 panes.append([(x,y,-2.11),(x,y+.09,.98),(x,y,z)])
mesh(sum(panes,[]),[(3*i+j,3*i+j+1,3*i+j+4,3*i+j+3)
                    for i in range(72) for j in range(2)],'windscreen',name='panorama')
# Continuous enamel brow, shadow gap and inset strips around the curved rim.
for s in (-1,1):
 for section in range(6):
  for lo,hi,inset,depth,m in [(-.16,.51,.37,.67,'ceramic'),(-.25,-.16,.39,.47,'carbon'),
                             (-.231,-.205,.414,.061,'screen'),(-.13,-.04,.395,.12,'alloy')]:
   rows=[]
   for i in range(7):
    a=(section+(i+.022)/6.044)*pi/12
    x,y,z=arch(a)
    rows.append([(s*(x+(d-inset)*sin(a)),y+(d-inset)*cos(a),z+h)
                for d,h in [(0,lo),(depth,lo),(depth,hi),(0,hi)]])
   loft(rows,m,.009 if m=='ceramic' else 0,name='window frame')
 for j in range(2):
  x=5.8+5.1*j
  # Swept inner pillar covers with recessed shoulder lighting
  def rib(z,w,offset):
   cx=x-(z+2.3)*.195+offset
   return [(s*(cx+u*w),7.96+v*w,z) for u,v in [(-1,.2),(-.94,-.32),(-.6,-.58),(.48,-.58),(.94,-.24),(1,.54)]]
  loft([rib(-2,.53,0),rib(-1.24,.25,0),rib(.6,.18,0),rib(2.78,.19,0),
        rib(3.25,.23,-.04),rib(3.68,.41,-.18),rib(4.1,.76,-.31),rib(4.38,1,-.42)],'ceramic',.031)
  rod((s*(x-.034),7.82,-1.52),(s*(x-.89),7.82,2.88),.031,'teal',8)
  for z in (-1.21,2.62):
   cx=s*(x-(z+2.3)*.195)
   tube(cx,7.73,z,.114,.27,'carbon',16)
   tube(cx,7.705,z,.069,.029,'ash',12)
   tube(cx,7.69,z,.032,.017,'copper',8)
 # Ivory armoured instrument hoods with down-facing reading lights
 for x,y in [(3.5,4.1),(8,2.5)]:
  box(s*x,y+.19,-.096,3.05,.37,.09,'ceramic',.036)
  stripe(s*x,y+.002,-.126,2.68,.036,.024,'screen')
  for side in (-1,1):
   box(s*(x+side*1.5),y+.23,-.54,.086,.34,.92,'ceramic',.032)
 for k in range(4):
  x=s*(1.5+k*.11)
  tube(x,2.119,-.85,.048,.012,'alloy',16)
  tube(x,2.087,-.85,.024,.012,'carbon',16)
  stripe(x,2.077,-.843,.007,.009,.023,'lamp')
export('Cockpit')
if '--ship-only' in __import__('sys').argv:
 raise SystemExit(0)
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
