"""Terraced harbour clubhouse in a local metre frame. Blender 4.3 or newer."""
import json
import math
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import bpy, Mesh, finish, output

root = Path(__file__).resolve().parents[3]
palette = [0xf7f6ef, 0x344a55, 0x8d999c, 0xb89778, 0xc6343b, 0x435b69]
parts = []
for i, tint in enumerate(palette):
    color = tuple(((tint >> k & 255) / 255.)**2.2 for k in (16, 8, 0))
    name = ['Deck', 'Windows', 'Rigging', 'Teak', 'Pennant', 'Shutters'][i]
    parts.append(Mesh(name,finish(name, color, .38 if i==2 else .03, .15 if i==1 else .53)))
deck, glass, rail, wood, flag, fins = parts

def floor(group, start, end, half, z, dz):
    # Rounded bow at either end, with a sheltered gallery below its nose.
    def ring(h):
        return [(x + sign*half*math.cos(a),sign*half*math.sin(a),h)
                for x,sign in ((end,1),(start,-1))
                for a in [math.pi*(j/10-.5) for j in range(11)]]
    group.rings([ring(z),ring(z+dz)])

floor(wood,-46,45,12,-1,2.5)
for i in range(4):
    z = 1.5+4.05*i
    left,right,width = -46+i*7,44-i*4,11.6-i*.97
    floor(deck,left,right,width,z,.52)
    floor(glass,left+3,right-5,width-2.7,z+.52,3.53)
    for sign in (-1,1):
        y=sign*(width-.24)
        for lift in (1.03,1.54):
            rail.pipe([(left,y,z+lift),(right,y,z+lift)],.052,4)
        for x in range(left+1,right-1,4):
            rail.pipe([(x,y,z+.5),(x,y,z+1.56)],.047,4)
            if left+6<=x<=right-7:
                deck.pipe([(x,y*.95,z+.5),(x+.85,y*.87,z+4.07)],.15,5)
        for x in range(left+4,right-6,2):
            fins.pipe([(x,sign*(width-2.68),z+.5),(x,sign*(width-2.68),z+4.1)],.075,4)
floor(deck,-24,32,8.3,17.7,.48)
for x in (-21,5,30):
    rail.pipe([(x,0,16),(x,0,23.6)],.11,6)
    for side in (-1,1):
        rail.pipe([(x,0,22),(x+7*side,6*side,18.12)],.044,4)
    for mat,z in [(deck,22.1),(flag,22.8)]:
        n=len(mat.points)
        mat.points.extend([(x,0,z),(x+2.4,.4,z-.22),(x+2.4,.4,z+.48),(x,0,z+.7)])
        mat.faces.append((n,n+1,n+2,n+3))

# Use Blender's own tessellation of the long top and bottom caps.
result=[]
for index,part in enumerate(parts):
    mesh=part.build(False).data
    mesh.calc_loop_triangles()
    points=[[round(v,3) for v in point.co] for point in mesh.vertices]
    faces=[list(poly.vertices) for poly in mesh.polygons if len(poly.vertices)==4]
    faces.extend(list(t.vertices) for t in mesh.loop_triangles if len(mesh.polygons[t.polygon_index].vertices)!=4)
    result.append([palette[index],points,faces])
(root/'club-decks.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
dest=output/'PortHercule.fbx'
assert 'FINISHED' in bpy.ops.export_scene.fbx(filepath=str(dest),object_types={'MESH'},bake_anim=False,axis_forward='-Z',axis_up='Y',apply_unit_scale=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
assert 'FINISHED' in bpy.ops.import_scene.fbx(filepath=str(dest))
assert sum(len(obj.data.vertices) for obj in bpy.context.scene.objects if obj.type=='MESH')==sum(len(p) for _,p,_ in result)
print('Clubhouse FBX verified',dest)
