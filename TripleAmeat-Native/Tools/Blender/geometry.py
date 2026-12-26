"""Mesh construction in metres, Z up. No external asset library required."""
from math import cos, sin, tau
from pathlib import Path
import os
import bpy
from mathutils import Vector

output = Path(os.environ.get('TRIPLE_EXPORT', Path(__file__).resolve().parents[2] / 'Generated'))
output.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.unit_settings.system = 'METRIC'


def finish(name, rgb, metal=0., rough=.42, emission=0.):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bs = m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value = (*rgb, 1.)
    bs.inputs['Roughness'].default_value = rough
    bs.inputs['Metallic'].default_value = metal
    if emission:
        bs.inputs['Emission Color'].default_value = (*rgb, 1.)
        bs.inputs['Emission Strength'].default_value = emission
    return m


class Mesh:
    def __init__(self, name, material):
        self.name, self.material = name, material
        self.points, self.faces = [], []

    def rings(self, sections, caps=True):
        base, count = len(self.points), len(sections[0])
        for section in sections:
            assert len(section) == count
            self.points.extend(section)
        for j in range(len(sections)-1):
            i = base + j*count
            for k in range(count):
                a, b = i+k, i+(k+1) % count
                self.faces.append((a, b, b+count, a+count))
        if caps:
            self.faces.append(tuple(reversed(range(base, base+count))))
            self.faces.append(tuple(range(len(self.points)-count, len(self.points))))

    def sweep(self, path, cross):
        path = list(map(Vector, path))
        sections, axis = [], None
        for i, p in enumerate(path):
            tangent = (path[min(i+1, len(path)-1)] - path[max(0, i-1)]).normalized()
            if axis is None:
                axis = Vector((0, 0, 1)) if abs(tangent.z) < .95 else Vector((1, 0, 0))
            axis = (axis-tangent*tangent.dot(axis)).normalized()
            other = tangent.cross(axis)
            sections.append([tuple(p+axis*x+other*y) for x,y in cross])
        self.rings(sections)

    def pipe(self, path, radius, n=8):
        self.sweep(path, [(radius*cos(tau*i/n), radius*sin(tau*i/n)) for i in range(n)])

    def loft(self, sections, n=12):
        self.rings([[(x+rx*cos(i*tau/n), y+ry*sin(i*tau/n), z) for i in range(n)]
                     for x,y,z,rx,ry in sections])

    def build(self, smooth=True):
        data = bpy.data.meshes.new(self.name)
        data.from_pydata(self.points, [], self.faces)
        data.update()
        assert not data.validate(), self.name
        data.materials.append(self.material)
        if smooth:
            for face in data.polygons:
                face.use_smooth = len(face.vertices) == 4
        obj = bpy.data.objects.new(self.name, data)
        bpy.context.collection.objects.link(obj)
        return obj


def export(name):
    dest = output / (name+'.glb')
    result = bpy.ops.export_scene.gltf(filepath=str(dest), export_format='GLB', export_texcoords=True,
                                       export_yup=True, export_extras=True, export_animations=False)
    assert 'FINISHED' in result and dest.read_bytes()[:4] == b'glTF'
    print(dest.name, dest.stat().st_size, 'bytes', sum(len(o.data.vertices) for o in bpy.context.scene.objects), 'vertices')
