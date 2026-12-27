"""Bake the Monaco jet fan in metres. Run with Blender --background --python.
The web worker uses the same mesh, quantised to millimetres, without a loader.
"""
from pathlib import Path
from math import tau, sin, cos
import json
import sys
import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Mesh, export, finish, output

parts = []
def part(name, rgb, rough=.36):
    color = tuple(((rgb >> shift & 255)/255)**2.2 for shift in (16, 8, 0))
    mesh = Mesh(name, finish(name, color, .74, rough))
    parts.append((mesh, rgb))
    return mesh


def ring(y, radius, n=20):
    return [(radius*cos(i*tau/n), y, radius*sin(i*tau/n)) for i in reversed(range(n))]


def lip(dest, profile):
    dest.rings([ring(y, radius) for y, radius in profile], caps=False)


shell = part("Brushed steel casing", 0x929da5)
lip(shell, [(.0, .444), (.028, .493), (.092, .506), (.17, .487),
            (3.52, .487), (3.6, .504), (3.69, .449)])
inside = part("Silencer", 0x202b31, .64)
lip(inside, [(3.69, .449), (3.52, .407), (.126, .407), (0, .444)])
inside.rings([ring(.35, .41), ring(3.35, .41)])
bands = part("Clamps", 0xc2c9cc)
for y in (.36, 3.26):
    lip(bands, [(y, .482), (y+.012, .503), (y+.106, .503), (y+.118, .482)])
    for x in [-.31, .31]:
        bands.pipe([(x, y+.06, .35), (x*1.25, y+.06, .675)], .044, 5)
blades = part("Impeller", 0x76848b)
hub = part("Hub", 0xb4bec0)
hub.rings([ring(.072, .054, 10), ring(.124, .114, 10), ring(.344, .11, 10)])
for j in range(9):
    angle = j*tau/9
    sides = []
    for r, sweep, depth, twist in [(.09, 0, .2, .045), (.23, .04, .21, .033), (.391, .27, .21, .018)]:
        sides.append([(r*cos(angle+sweep+sign*.114), depth+sign*twist+dz,
                       r*sin(angle+sweep+sign*.114)) for sign,dz in [(-1,0),(1,0),(1,.012),(-1,.012)]])
    blades.rings(sides)

# Index directly from Blender data so the native and web pieces stay aligned.
vertices, faces = [], []
for mesh, color in parts:
    data = mesh.build(mesh != blades).data
    base = len(vertices)
    vertices.extend([[round(c * 1000) for c in p.co] for p in data.vertices])
    for poly in data.polygons:
        if len(poly.vertices) == 4:
            faces.append([color, *(base + i for i in poly.vertices)])
        else:
            for i in range(1, len(poly.vertices)-1):
                a,b,c = [base + poly.vertices[k] for k in (0,i,i+1)]
                faces.append([color,a,b,c,c])
(output / "gallery-fan.json").write_text(json.dumps(dict(vertices=vertices, faces=faces), separators=(',',':'))+'\n')
export("GalleryFan")
bpy.ops.wm.save_as_mainfile(filepath=str(output/"GalleryFan.blend"))
