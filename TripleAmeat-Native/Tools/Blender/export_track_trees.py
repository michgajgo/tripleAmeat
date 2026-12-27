"""blender -b --factory-startup --python-exit-code 1 --python .../export_track_trees.py"""
from math import cos, sin, tau
from random import Random
from pathlib import Path
import bpy

directory = Path(__file__).resolve().parents[3] / 'TripleAmeat-Unity/Assets/Resources'


def export(species):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    rng = Random(208)
    verts, faces, tints = [], [], []

    def branch(centre, profile, colour, sides=7, wobble=.095):
        start = len(verts)
        for j, (z, radius) in enumerate(profile):
            for i in range(sides):
                a = tau*i/sides + j*.24
                r = radius*rng.uniform(1-wobble, 1+wobble)
                verts.append((centre[0]+r*cos(a), centre[1]+r*sin(a), z))
                if j:
                    k = start + (j-1)*sides
                    p, q = k+i, k+(i+1)%sides
                    faces.append((p,q,q+sides,p+sides))
                    tints.append(tuple(c*rng.uniform(.84,1.12)*(.64+.36*z) for c in colour)+(1.,))

    branch((0,0),[(0,.078),(.37,.05),(.81,.013)],(.36,.255,.16),6)
    if species == 'Fir':
        for k in range(5):
            z, r = .155+.137*k, 1-.137*k
            branch((0,0),[(z,.035),(z+.015,r),(z+.125,r*.70),(min(1.,z+.35),.004)],
                   (.145+.022*k,.33+.025*k,.18+.02*k),10,.17)
    else:
        blush = species == 'Cherry'
        for i in range(9):
            x, y = (.56*cos(i*2.4), .56*sin(i*2.4)) if i<7 else (0,0)
            z = .56+.076*sin(i*4.2) if i<7 else .76
            colour = (.97,.68+.07*cos(i),.76) if blush else (.26+.04*cos(i),.49+.04*sin(i),.175)
            branch((x,y),[(z-.21,.015),(z-.093,.41),(z+.06,.5),(z+.176,.33),(z+.24,.01)],colour,7,.19)
    mesh = bpy.data.meshes.new(species)
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    attr = mesh.color_attributes.new(name='Canopy',type='FLOAT_COLOR',domain='CORNER')
    for face, col in zip(mesh.polygons,tints):
        for loop in face.loop_indices:
            attr.data[loop].color = col
    obj = bpy.data.objects.new(species, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    path = str(directory/(species+'.fbx'))
    bpy.ops.export_scene.fbx(filepath=path, object_types={'MESH'}, bake_anim=False,
        axis_forward='-Z', axis_up='Y', apply_unit_scale=True, colors_type='LINEAR', path_mode='STRIP')
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=path,colors_type='LINEAR')
    check = next(o for o in bpy.context.scene.objects if o.type == 'MESH')
    assert len(check.data.polygons)==len(faces) and check.data.color_attributes
    print(species, len(faces), 'faces checked')


for name in ('Fir','Broadleaf','Cherry'):
    export(name)
