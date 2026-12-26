"""Ten seated supporters with vertex animation (local, glTF axes, metres)."""
import json
from math import cos, sin, pi, tau
from pathlib import Path
import sys
import numpy as np
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Mesh, finish, export, output

cloth = [finish('Jersey '+str(i), colour, 0, .77) for i, colour in enumerate([
    (.82,.03,.025), (.03,.16,.43), (.92,.29,.02), (.015,.25,.21), (.86,.8,.64)])]
tones = [finish('Skin '+str(i), colour, 0, .61) for i, colour in enumerate([
    (.53,.26,.13), (.8,.44,.29), (.18,.068,.04), (.42,.19,.095)])]
hair = [finish('Hair '+str(i), colour, 0, .76) for i, colour in enumerate([
    (.024,.012,.007), (.1,.042,.017), (.44,.23,.075)])]
navy = finish('Denim', (.028,.05,.078), 0, .84)
white = finish('Piping', (.82,.85,.88), 0, .62)
dark = finish('Rubber', (.015,.018,.023), 0, .57)
lens = finish('Lenses', (.019,.053,.102), .5, .16)
width, samples = 2048, 32
clips = ['watch','follow','cheer','surprise']
people, parts = [], []


def person(index):
    h = .94+.018*(index*7%10)
    w = .166+.008*(index*3%8)
    z = .47+.472*h
    shoulder = z-.039
    jersey = cloth[index%len(cloth)]
    skin = tones[index%len(tones)]
    mats, joints = [], []
    whole = Mesh('Supporter%02d'%index, jersey)

    def add(part, joint='torso'):
        if part.material not in mats: mats.append(part.material)
        mat = mats.index(part.material)
        offset = len(whole.points)
        whole.points.extend(part.points)
        whole.faces.extend(tuple(offset+j for j in face) for face in part.faces)
        joints.extend([joint]*len(part.points))
        material_ids.extend([mat]*len(part.faces))

    material_ids = []
    top = Mesh('Shirt', jersey)
    top.loft([(0,y,.46+a*h,w*b,d) for a,b,y,d in [
        (0,.78,.02,.12),(.069,.87,.024,.126),(.084,.81,.025,.12),(.2,.77,.03,.109),
        (.32,.92,.035,.134),(.415,1,.044,.11),(.455,.81,.046,.095),(.49,.42,.044,.068)]])
    add(top)
    trim = Mesh('Collar', white)
    trim.loft([(0,.044,z-.016,.092,.077),(0,.044,z+.002,.071,.066)])
    add(trim)
    head = Mesh('Head', skin)
    head.loft([(0,y,z+a,rx,ry) for a,y,rx,ry in [
        (-.02,.044,.057,.053),(.065,.054,.056,.054),(.078,.022,.042,.069),
        (.123,.034,.078,.098),(.179,.047,.081,.092),(.22,.05,.068,.08),(.247,.054,.04,.047)]])
    head.loft([(0,-.064,z+.128,.012,.017),(0,-.071,z+.138,.016,.017),(0,-.043,z+.17,.009,.008)],8)
    for sign in (-1,1):
        head.loft([(sign*.081,.045,z+a,r,r*.69) for a,r in [(.116,.009),(.137,.016),(.163,.012)]],8)
    add(head,'head')
    hairdo = Mesh('Hair', hair[index%3])
    hairdo.loft([(0,.056,z+.178,.086,.093),(0,.061,z+.224,.077,.091),(0,.065,z+.262,.036,.04)])
    if index%3==1:
        hairdo.loft([(0,.144,z-.04,.079,.035),(0,.134,z+.11,.089,.048),(0,.11,z+.217,.074,.059)])
    add(hairdo,'head')
    if index%2==0:
        cap = Mesh('Cap', jersey)
        cap.loft([(0,.051,z+.182,.091,.105),(0,.051,z+.234,.081,.096),(0,.054,z+.263,.046,.054),(0,.054,z+.273,.008,.009)])
        cap.loft([(0,-.068,z+.177,.091,.062),(0,-.067,z+.185,.092,.063)])
        add(cap,'head')
    eyes = Mesh('Shades' if index%3 else 'Eyes',lens if index%3 else dark)
    for sign in (-1,1):
        r = .031 if index%3 else .006
        eyes.loft([(sign*.034,-.044,z+.154+a*r,b*r,.009) for a,b in [(-.56,.64),(0,1),(.54,.91)]],8)
        if index%3: eyes.pipe([(0,-.056,z+.16),(sign*.063,-.052,z+.16),(sign*.081,.054,z+.16)],.004,6)
    eyes.pipe([(-.017,-.062,z+.108),(0,-.064,z+.105),(.017,-.062,z+.108)],.002,5)
    add(eyes,'head')
    for s in (-1,1):
        x = .105*s
        trousers = Mesh('Trousers',navy)
        trousers.loft([(x,y,a,rx,ry) for a,y,rx,ry in [
            (.075,-.32,.05,.061),(.16,-.32,.054,.06),(.33,-.33,.073,.071),
            (.412,-.324,.082,.082),(.47,-.19,.085,.223),(.535,-.16,.08,.21),(.55,-.08,.066,.12)]])
        add(trousers,'leg')
        shoe = Mesh('Trainer',dark)
        shoe.loft([(x,-.38,.021,.061,.129),(x,-.38,.066,.062,.123),(x,-.334,.122,.06,.077)])
        add(shoe,'leg')
        sole = Mesh('Sole',white)
        sole.loft([(x,-.383,.005,.062,.128),(x,-.382,.024,.063,.133)])
        add(sole,'leg')
        sleeve = Mesh('Sleeve',jersey)
        sleeve.loft([(s*w*b,y,shoulder-a,r,r*1.07) for a,b,y,r in [
            (.19,1.15,-.06,.056),(.17,1.15,-.052,.063),(.064,1.05,-.008,.069),
            (0,.91,.033,.063),(-.031,.83,.041,.041)]])
        add(sleeve,'upper'+str(s))
        arm = Mesh('Elbow',skin)
        arm.pipe([(s*w*1.11,-.046,shoulder-.15),(s*w*1.16,-.086,shoulder-.247)],.048,10)
        add(arm,'upper'+str(s))
        palm = Mesh('Forearm',skin)
        palm.pipe([(s*w*1.16,-.06,shoulder-.238),(s*w*1.16,-.103,shoulder-.25),
                   (s*w*.89,-.29,shoulder-.277)],.041,10)
        palm.loft([(s*w*.88,-.325,shoulder-a,r,r*1.55) for a,r in [(.324,.026),(.281,.048),(.233,.036)]],9)
        add(palm,'lower'+str(s))
    if index%5==0:
        staff = Mesh('Staff',white)
        staff.pipe([(w*.88,-.324,shoulder-.38),(w*.88,-.324,shoulder+.35)],.008)
        add(staff,'prop')
        flag = Mesh('Pennant',jersey)
        flag.sweep([(w*.88+i*.037,-.324+sin(i*.85)*.025,shoulder+.235-.003*i) for i in range(10)],
                   [(-.11,-.002),(.11,-.002),(.11,.002),(-.11,.002)])
        add(flag,'flag')
    elif index%5==2:
        cup = Mesh('Cup',cloth[0])
        cup.loft([(w*.88,-.358,shoulder-.346,.034,.034),(w*.88,-.358,shoulder-.194,.047,.047)])
        add(cup,'prop')
    elif index%5==3:
        camera = Mesh('Camera',dark)
        camera.loft([(0,-.133,z-.098,.076,.038),(0,-.133,z-.018,.077,.037)])
        camera.pipe([(0,-.154,z-.064),(0,-.221,z-.064)],.039,14)
        for s in (-1,1): camera.pipe([(s*.071,-.123,z-.036),(s*.081,.04,z+.012)],.006)
        add(camera)
    obj = whole.build()
    for m in mats[1:]: obj.data.materials.append(m)
    for p,mat in zip(obj.data.polygons,material_ids): p.material_index=mat
    obj.location.x=(index-4.5)*.88
    points = np.array(whole.points)
    parts.append((obj,points,np.array(joints),w,shoulder,z))


def pose(points,joints,w,shoulder,clip,phase,variant):
    # Apply child rotations first, then move the hips, trunk and head.
    p = points.copy()
    def rotate(mask,a,b,ox,oy,angle):
        x,y = p[mask,a]-ox,p[mask,b]-oy
        p[mask,a] = ox+cos(angle)*x-sin(angle)*y
        p[mask,b] = oy+sin(angle)*x+cos(angle)*y
    phase += variant*1.78
    wave = sin(phase)
    cheer,shock = clip=='cheer',clip=='surprise'
    reach = .86+.12*cos(variant*2.) if cheer else .72 if shock else .02*(1+wave)
    prop = (joints=='prop')|(joints=='flag')
    # Rotate the wrist back so the cup stays upright when the arm lifts.
    if prop.any():
        upper = reach*(1.68+.18*sin(phase+1))
        lower = reach*(.49 if cheer else .96)
        rotate(prop,1,2,-.325,shoulder-.281,upper+lower)
        if (joints=='flag').any():
            rotate(prop,0,2,w*.88,shoulder-.281,.24*(1+wave)*reach)
            edge = joints=='flag'
            p[edge,1] += .12*(points[edge,0]-w*.88)*sin(phase*2)
    for s in (-1,1):
        lower = joints=='lower'+str(s)
        if s==1: lower |= prop
        rotate(lower,1,2,-.086,shoulder-.247,-reach*(.49 if cheer else .96))
        rotate(lower|(joints=='upper'+str(s)),1,2,.033,shoulder,-reach*(1.68+.18*sin(phase+s)))
    turn = wave*(.98 if clip=='follow' else .18)
    rotate(joints=='head',0,1,0,.044,turn*.72)
    body = joints!='leg'
    rotate(body,0,1,0,.04,turn*.28)
    rotate(body,1,2,0,.46,(-.18 if shock else .027)*wave)
    if cheer or shock:
        stand = (.89+.11*wave) if cheer else .42*(1-cos(phase))
        # Straighten the seated legs, anchored at the shoes.
        t = np.clip((points[:,2]-.108)/.36,0,1)
        t[body] = 1
        p[:,2] += .362*stand*t
        p[:,1] -= .309*stand*t**2
    return p


for i in range(10): person(i)
rows = (sum(len(p[1]) for p in parts)+width-1)//width
atlas = np.zeros((rows*samples*len(clips),width,4),dtype=np.float32)
start = 0
for obj,points,joints,w,shoulder,z in parts:
    uv = obj.data.uv_layers.new(name='AnimationIndex')
    for loop in obj.data.loops:
        address = start+loop.vertex_index
        uv.data[loop.index].uv = ((address%width+.5)/width,1-(address//width+.5)/len(atlas))
    for j,clip in enumerate(clips):
        for frame in range(samples):
            idx = j*samples+frame
            moved = pose(points,joints,w,shoulder,clip,tau*frame/samples,len(people))
            delta = (moved-points)[:,[0,2,1]]*[1,1,-1]
            target = atlas[idx*rows:(idx+1)*rows].reshape(-1,4)[start:start+len(points)]
            target[:,:3] = delta
            target[:,3] = 1
    people.append({'name':obj.name,'first':start,'vertices':len(points)})
    start += len(points)

assert np.isfinite(atlas).all() and np.count_nonzero(atlas[:,:,3])==start*len(clips)*samples
image = bpy.data.images.new('SupporterOffsets',width,len(atlas),alpha=True,float_buffer=True)
image.colorspace_settings.name='Non-Color'
image.pixels.foreach_set(atlas[::-1].copy().ravel())
image.filepath_raw=str(output/'crowd_offsets.exr')
image.file_format='OPEN_EXR'
image.save()
meta = {'width':width,'height':len(atlas),'rowsPerFrame':rows,'framesPerClip':samples,
        'fps':24,'clips':clips,'people':people,'units':'metres','up':'Y','uv':'TEXCOORD_0'}
(output/'crowd_vat.json').write_text(json.dumps(meta,indent=2)+'\n')
export('crowd')
