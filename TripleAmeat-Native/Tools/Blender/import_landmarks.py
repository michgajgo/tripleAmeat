"""Rebuild the five web landmark lots in metres, preserving their survey frame."""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from geometry import bpy, export, finish, Mesh, output


def linear(byte):
    value = byte / 255.
    return value / 12.92 if value <= .04045 else ((value + .055) / 1.055) ** 2.4


def convert(source):
    scene = json.loads(source.read_text())
    assert scene['axis'] == 'Z_UP' and scene['units'] == 'm'
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    groups = {}
    for kind, tint, points in scene['faces']:
        key = kind, tint
        if key not in groups:
            name = f'surface_{kind}_{tint:06x}'
            glass, metal = kind in (8, 19, 31), kind in (21, 24)
            colour = tuple(linear((tint >> shift) & 255) for shift in (16, 8, 0))
            mat = finish(name, colour, .75 if metal else .24 if glass else 0.,
                         .16 if glass else .34 if metal else .72, 1.5 if kind in (16, 32, 35) else 0.)
            mat.use_backface_culling = False
            groups[key] = Mesh(name, mat)
        group = groups[key]
        assert len(points) in (3, 4) and all(math.isfinite(v) for point in points for v in point)
        group.faces.append(tuple(range(len(group.points), len(group.points) + len(points))))
        group.points.extend(points)
    for group in groups.values():
        obj = group.build(smooth=False)
        obj['circuit'] = scene['course']
        if 'attribution' in scene:
            obj['credits'] = scene['attribution']
    assert groups
    name = scene['course'] + '_landmarks'
    export(name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(output / (name + '.glb')))
    triangles = sum(len(p.vertices) - 2 for obj in bpy.context.scene.objects if obj.type == 'MESH' for p in obj.data.polygons)
    assert triangles == sum(len(pts) - 2 for _, _, pts in scene['faces'])
    print(name, triangles, 'triangles verified')


if __name__ == '__main__':
    directory = Path(sys.argv[-1]) if len(sys.argv) > 1 else output / 'Tracks'
    for course in ('spa', 'monaco', 'yas', 'suzuka', 'silverstone'):
        convert(directory / (course + '-landmarks.json'))
