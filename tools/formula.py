"""blender -b --factory-startup --python tools/formula.py
Original 1:1 medium-distance race car. Inputs use Three's X right, Y up, -Z forward.
The two front hubs steer about Y, all four tyres spin about local X.
"""
import bpy, bmesh, math
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from pathlib import Path
from math import pi, sin, cos, copysign
root = Path(__file__).resolve().parents[1]
import os
edition=os.getenv('APEX_EDITION')=='1'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
def xyz(v): return Vector((v[0],-v[2],v[1]))
def signed(v,n): return copysign(abs(v)**n,v)
nodes={}
def node(name,origin=(0,0,0)):
    global part
    part=nodes[name]=[xyz(origin),[],[],[]]
def surface(rows,col,caps=True):
    origin,vs,fs,cs=part
    start=len(vs)
    n=len(rows[0])
    for i,row in enumerate(rows):
        vs.extend(xyz(v)-origin for v in row)
        cs.extend([col]*n)
        if i:
            for j in range(n):
                a=start+(i-1)*n+j
                b=start+(i-1)*n+(j+1)%n
                fs.append((a,b,b+n,a+n))
    if caps: fs.extend([tuple(range(start,start+n)),tuple(range(len(vs)-1,len(vs)-n-1,-1))])
def loft(sections,col,n=14,exp=.72):
    rows=[]
    if edition and col==white and len(sections)>4:
        # Smooth mould curves with limited tangents to avoid inflating narrow
        # sections near a nose/inlet. Keep all the original mounting stations.
        n=24
        controls=sections
        sections=[]
        for i,(a,b) in enumerate(zip(controls,controls[1:])):
            prev,nxt=controls[max(0,i-1)],controls[min(i+2,len(controls)-1)]
            for t in (0,1/3,2/3):
                def interp(j):
                    delta=b[j]-a[j]
                    if j==2:return a[j]+delta*t
                    def slope(z):return 2*z*delta/(z+delta) if delta*z>0 else 0
                    return a[j]+delta*t*t*(3-2*t)+t*(1-t)*((1-t)*slope(a[j]-prev[j])-t*slope(nxt[j]-b[j]))
                sections.append(tuple(interp(k) for k in range(6)))
        sections.append(controls[-1])
    for x,y,z,w,h,cut in sections:
        row=[]
        for j in range(n):
            a=2*pi*j/n
            t=signed(sin(a),exp)
            row.append((x+w*signed(cos(a),exp)*(1+cut*min(0,t)),y+h*t,z))
        rows.append(row)
    surface(rows,col)
def bar(a,b,r,col,n=7):
    axis=Vector(b)-Vector(a)
    u=axis.orthogonal().normalized()*r
    v=axis.normalized().cross(u)
    surface([[Vector(p)+u*cos(2*pi*i/n)+v*sin(2*pi*i/n) for i in range(n)] for p in (a,b)],col)
def blade(x,y,z,span,chord,rise,sweep,camber,col):
    rows=[]
    if edition and chord>.05:
        # Span-dependent twist, rounded leading edges and a gull-wing front.
        for i in range(25):
            f=i/12-1
            kink=math.exp(-((abs(f)-.61)/.24)**2) if z<0 else 0
            row=[]
            for j in range(12):
                a=pi*j/6
                t=.5-.5*cos(a)
                lift=camber*f*f+.029*kink-.014*math.exp(-13*f*f)
                profile=rise*(t-.5)*(1+.36*kink)+.017*sin(pi*t)+sin(a)*(.015-.011*t)
                row.append((x+span*f,y+lift+profile,z+chord*(t-.5)*(1-.105*f**4)+sweep*f*f))
            rows.append(row)
        surface(rows,col)
        return
    for i in range(9):
        f=i/4-1
        rows.append([(x+span*f,y+rise*(t-.5)+h+camber*f*f,z+chord*(t-.5)+sweep*f*f)
          for t,h in [(0,0),(.12,.016),(.4,.019),(.98,.005),(1,0),(.42,-.004),(.1,-.009)]])
    surface(rows,col)
def plate(x,profile,col,width=.019):
    surface([[(x+d,y,z) for y,z in profile] for d in (-width/2,width/2)],col)
carbon=(.019,.023,.031)
black=(.005,.007,.01)
teal=(.002,.48,.54)
steel=(.31,.34,.4)
white=(.91,.95,1)
node('Paint')
loft([(0,y,z,w,h,cut) for z,y,w,h,cut in [
 (-2.72,.199,.064,.04,0),(-2.56,.254,.119,.085,0),(-1.48,.443,.202,.15,.1),
 (-.72,.481,.343,.244,.19),(-.37,.456,.371,.244,.17),(.46,.43,.415,.25,.15),
 (1.11,.37,.335,.19,0),(1.81,.31,.18,.14,0),(2.07,.283,.107,.123,0)]],white)
loft([(0,y,z,w,h,0) for z,y,w,h in [(.21,.89,.136,.194),(.34,.91,.194,.262),(.65,.813,.19,.293),
 (1.04,.705,.142,.252),(1.55,.558,.105,.19),(1.93,.465,.062,.085)]],white)
plate(0,[(1.084,.63),(.862,1.65),(.635,1.69),(.8,.55)],white)
for side in [-1,1]:
    loft([(side*x,y,z,w,h,cut) for z,x,y,w,h,cut in [
      (-.659,.536,.557,.214,.063,.28),(-.53,.542,.487,.309,.152,.55),(-.29,.537,.429,.334,.207,.53),
      (.09,.52,.399,.316,.214,.42),(.46,.476,.343,.284,.192,.15),(.89,.384,.277,.187,.126,.08),(1.4,.334,.214,.07,.052,0)]],white)
    loft([(side*.69,.719,-.76,.108,.028,0),(side*.69,.72,-.712,.127,.042,0),(side*.69,.72,-.671,.116,.032,0)],white,10)
node('Aero')
if edition:
    # Driver cell, scalloped roll hoop and nested inboard turning vanes.
    loft([(0,y,z,w,h,0) for y,z,w,h in [(.674,-.49,.157,.028),(.674,-.25,.237,.057),(.676,.1,.234,.047),(.7,.24,.164,.073)]],black,18)
    for side in (-1,1):
        for k in range(3):
            plate(side*(.408+.149*k),[(.072,-.93),(.24,-.792),(.163,-.432),(.082,-.331)],carbon,.012)
        for k in range(6):
            z=.28+.081*k
            bar((side*.41,.575-.023*k,z),(side*.61,.51-.022*k,z+.031),.009,black,5)
        for z in (-1.54,1.58):
            loft([(side*.61,.36,z+dz,w,h,0) for dz,w,h in [(-.173,.046,.074),(-.15,.061,.089),(.024,.075,.122)]],carbon,9,.66)
            bar((side*.61,.36,z-.174),(side*.61,.36,z-.176),.042,black,9)
        bar((side*.29,.89,-.19),(side*.25,.678,.17),.021,carbon)
        bar((side*.52,.69,-.695),(side*.584,.715,-.718),.011,steel)
        plate(side*.764,[(.13,-.821),(.17,-.634),(.204,.75),(.117,.987)],carbon,.009)
loft([(0,.114,z,w,.041,0) for z,w in [(-1.12,.46),(-.84,.881),(.58,.89),(1.11,.76),(1.54,.58),(2.14,.55)]],carbon,10,.3)
loft([(0,.51,z,.079,.079,0) for z in [1.61,2.14]],steel,12,1)
bar((0,.51,2.14),(0,.51,2.154),.067,black,14)
for side in [-1,1]:
    x=side*.53
    loft([(x,.546,z,.195,.058,0) for z in [-.674,-.65]],black,10)
    bar((side*.25,.59,-.58),(side*.68,.717,-.725),.015,carbon)
    bar((side*.875,.156,-.76),(side*.874,.19,.86),.017,teal)
    for z in [-1.54,1.58]:
        for y in [.22,.46]:
            for dz in [-.34,.34]: bar((side*.156,y,z+dz),(side*.69,.35,z),.022,carbon,5)
        bar((side*.18,.56,z+.12),(side*.69,.27,z),.014,steel,5)
        bar((side*.554,.365,z),(side*.693,.365,z),.126,carbon,10)
    for k in range(4):
        bar((side*.421,.598-k*.019,.145+k*.065),(side*.683,.585-k*.019,.145+k*.065),.014,carbon,5)
    bar((side*.14,.317,1.7),(side*.17,.797,2.04),.032,carbon)
    bar((side*.318,.671,.21),(side*.297,.887,-.219),.029,carbon)
    bar((side*.297,.887,-.219),(0,.935,-.549),.028,carbon)
bar((0,.935,-.549),(0,.613,-.64),.022,carbon)
bar((0,1.012,.238),(0,1.012,.182),.113,black,12)
loft([(0,.815,z,w,w,0) for z,w in [(-.207,.055),(-.154,.121),(-.06,.143),(.04,.092)]],(.96,.57,.012),12,1)
bar((0,.837,-.22),(0,.837,-.18),.082,carbon,10)
for i in range(-4,5): plate(.133*i,[(.077,1.56),(.164,1.56),(.327,2.27),(.086,2.27)],carbon,.014)
blade(0,.205,2.031,.575,.49,.093,0,0,carbon)
if edition:
    # Venturi exit arches, blade edges and turning fences under each inlet.
    for side in (-1,1):
        for k in range(4):
            sections=[(-1.015+.047*k,.074,.09,.23+k*.147),
                (-.855+.044*k,.05,.191,.27+k*.145),
                (-.55,.048,.173,.315+k*.141),(-.21,.076,.12,.36+k*.135)]
            surface([[(side*(x+d),y,z) for d,y in [(-.004,a),(.004,a),(.004,b),(-.004,b)]] for z,a,b,x in sections],carbon)
        for level in (0,.041):
            loft([(side*x,y+level,z,w,.009,0) for x,y,z,w in [
                (.684,.123,-.93,.02),(.852,.169,-.714,.045),(.875,.193,-.42,.031),
                (.873,.161,.24,.027),(.854,.15,.81,.046),(.796,.202,1.04,.013)]],carbon,8)
        # Tapered secondary beam wing rising from the exhaust.
        surface([[(side*x,y+dy,z+dz) for dy,dz in [(0,-.088),(.026,-.045),(.046,.06),(.033,.065),(.001,-.043)]]
                 for x,y,z in [(.051,.36,2.067),(.21,.405,2.01),(.42,.414,2.019),(.556,.403,2.061)]],carbon)
        for k in range(3):
            x=side*(.26+k*.127)
            bar((x,.097,1.79),(x,.203,2.27),.008,steel)
    for z in (2.079,2.118,2.156):
        surface([[(r*cos(j*pi/14),.51+r*sin(j*pi/14),z+dz) for j in range(28)]
                 for r,dz in [(.074,-.006),(.082,-.004),(.082,.004),(.074,.006),(.074,-.006)]],steel,False)
node('FrontWing',(0,.18,-2.4))
for i in range(4): blade(0,.115+i*.048,-2.614+i*.135,.96,.189,.038+i*.009,.041,.036,carbon if i!=3 else teal)
for side in [-1,1]:
    plate(side*.955,[(.066,-2.719),(.173,-2.71),(.334,-2.41),(.376,-2.066),(.166,-2.014),(.08,-2.13)],carbon,.027)
    bar((side*.958,.341,-2.41),(side*.958,.381,-2.068),.017,teal)
node('RearWing',(0,.73,2.08))
for i in range(2):blade(0,.641+i*.083,1.941+i*.097,.591,.214,.068,.019,.067,carbon)
for side in [-1,1]:
    if edition:
        surface([[(side*(x+d),y,z) for d,z in [(-.011,a),(.011,a),(.011,b),(-.011,b)]] for y,x,a,b in [
            (.287,.474,1.861,2.14),(.46,.487,1.874,2.14),(.535,.514,1.861,2.16),
            (.61,.553,1.819,2.18),(.76,.598,1.84,2.244),(.9,.602,1.921,2.268),(.951,.598,2.01,2.261)]],carbon)
    else:
        plate(side*.598,[(.531,1.892),(.73,1.78),(.952,2.004),(.956,2.262),(.602,2.278)],carbon,.029)
    bar((side*.603,.953,2.002),(side*.603,.957,2.265),.015,teal)
node('Flap',(0,.946,2.21))
blade(0,-.099+.946,2.208,.581,.028,.191,0,0,carbon)
node('RainLight',(0,.316,2.253))
loft([(0,.316,z,.064,.079,0) for z in [2.218,2.27]],white,8,.34)
for i in range(4):
    side=1 if i%2 else -1
    w=.161 if i<2 else .211
    x,z=side*(1-w),-1.54 if i<2 else 1.58
    node('Hub'+str(i),(x,.365,z))
    surface([[(x+u,.365+r*cos(pi*j/10),z+r*sin(pi*j/10)) for j in range(20)] for u,r in
        [(-w,.231),(-w,.312),(-w+.026,.354),(0,.364),(w-.026,.354),(w,.312),(w,.231)]],(.024,.025,.028))
    bar((x+side*w,.365,z),(x+side*(w+.009),.365,z),.213,carbon,18)
    bar((x+side*w,.365,z),(x+side*(w+.016),.365,z),.065,steel,10)
    if edition:
        for radius,color in [(.281,(.81,.56,.066)),(.232,steel),(.107,carbon)]:
            surface([[(x+side*(w+dx),.365+(radius+dr)*cos(j*pi/20),z+(radius+dr)*sin(j*pi/20)) for j in range(40)]
                     for dx,dr in [(-.002,-.005),(.006,-.004),(.006,.004),(-.002,.005),(-.002,-.005)]],color,False)
    for j in range(7):
        a=j*2*pi/7
        bar((x+side*(w+.011),.365,z),(x+side*(w+.011),.365+.19*cos(a),z+.19*sin(a)),.011,steel,4)
# Bake a short-range ambient visibility term into linear vertex colours.
all_v=[]; all_f=[]
for name,(pivot,vs,fs,cs) in nodes.items():
    base=len(all_v)
    all_v.extend(v+pivot for v in vs)
    all_f.extend([tuple(i+base for i in face) for face in fs])
tree=BVHTree.FromPolygons(all_v,all_f)
for name,(pivot,vs,fs,cs) in nodes.items():
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vs,[],fs)
    assert not mesh.validate()
    bm=bmesh.new();bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh);bm.free();mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj);obj.location=pivot
    col=mesh.color_attributes.new(name='COLOR_0',type='FLOAT_COLOR',domain='POINT')
    for v in mesh.vertices:
        normal=v.normal
        tangent=normal.orthogonal().normalized()
        other=normal.cross(tangent)
        hits=0
        for j in range(8):
            a=j*pi/4
            d=normal*.66+tangent*cos(a)+other*sin(a)
            if tree.ray_cast(v.co+pivot+normal*.004,d,.21)[0] is not None: hits+=1
        occ=1-.055*hits if name!='RainLight' else 1
        col.data[v.index].color=(*[k*occ for k in cs[v.index]],1)
    for p in mesh.polygons:p.use_smooth=len(p.vertices)==4
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    shader=mat.node_tree.nodes.get('Principled BSDF')
    color=mat.node_tree.nodes.new('ShaderNodeVertexColor');color.layer_name='COLOR_0'
    mat.node_tree.links.new(color.outputs['Color'],shader.inputs['Base Color'])
    shader.inputs['Roughness'].default_value=.26 if name=='Paint' else .6
    obj.data.materials.append(mat)
    if name in ('FrontWing','RearWing','Aero','Flap'):
        bevel=obj.modifiers.new('Edge radii','BEVEL');bevel.width=.0025;bevel.segments=1;bevel.angle_limit=1.03
        bevel.harden_normals=True
    print(name,len(vs),'vertices',obj.location[:])
(root/'art').mkdir(exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
if edition:
    # Separate high source; the manually sectioned hull is the low cage. Bake
    # a tangent-space detail map from the subdivided surface onto that cage.
    low=scene.objects['Paint'];bpy.context.view_layer.objects.active=low
    low.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.012)
    bpy.ops.object.mode_set(mode='OBJECT')
    high=low.copy();high.data=low.data.copy();high.name='Paint sculpt';scene.collection.objects.link(high)
    sub=high.modifiers.new('Continuous loft','SUBSURF');sub.levels=sub.render_levels=2
    high.select_set(True)
    scene.render.engine='CYCLES';scene.cycles.samples=4;scene.render.threads_mode='FIXED';scene.render.threads=2
    img=bpy.data.images.new('Hull normal',width=1024,height=1024,alpha=False)
    img.colorspace_settings.name='Non-Color'
    tree=low.active_material.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage');tex.image=img;tree.nodes.active=tex
    bpy.ops.object.bake(type='NORMAL',use_selected_to_active=True,cage_extrusion=.025,max_ray_distance=.064,margin=4)
    img.pack();normal=tree.nodes.new('ShaderNodeNormalMap');normal.inputs['Strength'].default_value=.31
    tree.links.new(tex.outputs['Color'],normal.inputs['Color']);tree.links.new(normal.outputs['Normal'],tree.nodes.get('Principled BSDF').inputs['Normal'])
    high.select_set(False);high.hide_render=True;high.hide_set(True)
    bpy.ops.object.select_all(action='SELECT')
name='formula-apex' if edition else 'formula'
bpy.ops.wm.save_as_mainfile(filepath=str(root/f'art/{name}.blend'),compress=True)
bpy.ops.export_scene.gltf(filepath=str(root/f'art/{name}.glb'),export_format='GLB',export_apply=True,export_yup=True,export_vertex_color='ACTIVE',use_selection=edition)
if edition:
    bpy.data.objects.remove(high,do_unlink=True)
    exec((root/'tools/inspect-formula.py').read_text())
