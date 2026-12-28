"""Run blender -b -t 2 -P tools/glove.py. Bake a compact deformable driving glove."""
import bpy, json, struct, subprocess
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.interpolate import poly_3d_calc
from pathlib import Path
root = Path(__file__).resolve().parents[1]
js = """import {handShape} from './hand-shape.js'
const {position,normal,uv,shade,joints,weights,triangles}=handShape()
console.log(JSON.stringify([position,normal,uv,shade,joints,weights,triangles].map(a=>Array.from(a))))"""
pos,norm,uv,shade,joints,weights,tri=json.loads(subprocess.check_output(
    ['node','--input-type=module','-e',js],cwd=root))
points=[Vector(pos[j:j+3]) for j in range(0,len(pos),3)]
faces=[tri[j:j+3] for j in range(0,len(tri),3)]
tree=BVHTree.FromPolygons(points,faces,all_triangles=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
mesh=bpy.data.meshes.new('Sewn glove')
mesh.from_pydata(points,[],faces)
model=bpy.data.objects.new('Right glove',mesh)
bpy.context.collection.objects.link(model)
bpy.context.view_layer.objects.active=model
model.select_set(True)
dec=model.modifiers.new('Knuckle contours','DECIMATE')
dec.ratio=.23
dec.use_collapse_triangulate=True
bpy.ops.object.modifier_apply(modifier=dec.name)
mesh=model.data
mesh.calc_loop_triangles()
# Retain the high density source normals, unfolded cloth coordinates and
# bone weights, including on the moving thumb. Normalise after pruning.
streams=[[] for _ in range(6)]
maxError=0
for v in mesh.vertices:
    q,_,f,err=tree.find_nearest(v.co)
    maxError=max(err,maxError)
    ids=faces[f]
    ratios=poly_3d_calc([points[i] for i in ids],q)
    def sample(data,size):
        return [sum(t*data[i*size+k] for i,t in zip(ids,ratios)) for k in range(size)]
    group=[0.]*5
    for i,t in zip(ids,ratios):
        for j in range(i*4,i*4+4):
            group[joints[j]]+=t*weights[j]
    best=sorted(range(5),key=lambda b:-group[b])[:4]
    total=sum(group[b] for b in best)
    for dst,values in zip(streams,[q,Vector(sample(norm,3)).normalized(),sample(uv,2),sample(shade,3),best,[group[b]/total for b in best]]):
        dst.extend(values)
indices=[i for f in mesh.loop_triangles for i in f.vertices]
assert len(mesh.vertices)<65536 and maxError<.0015
with (root/'art/glove.bin').open('wb') as out:
    out.write(struct.pack('<4sII',b'GRP1',len(mesh.vertices),len(indices)))
    for stream,kind in zip(streams+[indices],'ffffHfH'):
        out.write(struct.pack(f'<{len(stream)}{kind}',*stream))
print('Glove triangles:',len(faces),'to',len(indices)//3,'max vertex deviation (mm)',1000*maxError)
