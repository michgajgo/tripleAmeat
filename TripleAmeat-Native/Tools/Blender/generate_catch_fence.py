"""One 3.5 m catch fence bay with a separate hinged service gate."""
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Mesh, finish, export

steel = finish('Galvanized', (.29,.33,.36), .82, .33)
wire = Mesh('Diamond weave', finish('Drawn steel', (.16,.19,.21), .76, .43))
beams = Mesh('Swan necks', steel)
gate, anchors, tension = Mesh('Gate leaf', steel), Mesh('Clamps', steel), Mesh('Preloaded cables', steel)
base = Mesh('Barrier', finish('Cast concrete', (.36,.34,.31), 0, .87))
base.sweep([(0,0,0),(3.5,0,0)], [(0,-.34),(.21,-.34),(.47,-.21),(1.08,-.15),
                                  (1.12,-.12),(1.12,.12),(1.08,.15),(.47,.21),(.21,.34),(0,.34)])
section = [(-.065,-.074),(.065,-.074),(.065,-.063),(.006,-.063),(.006,.063),(.065,.063),
           (.065,.074),(-.065,.074),(-.065,.063),(-.006,.063),(-.006,-.063),(-.065,-.063)]
for x in (.12, 3.38):
    beams.sweep([(x,0,1.13),(x,0,3.57),(x,-.04,3.76),(x,-.135,3.94),(x,-.43,4.32)],section)
    anchors.sweep([(x,0,1.12),(x,0,1.15)],[(-.118,-.12),(.118,-.12),(.118,.12),(-.118,.12)])
    for dx in (-.088,.088):
        for dy in (-.091,.091):
            anchors.pipe([(x+dx,dy,1.15),(x+dx,dy,1.188)],.018,6)


def fence_point(x, z, dy=0):
    # The overhang starts above the gate and follows the folded post.
    return (x, -.083 - max(0,z-3.57)*.3 - max(0,z-3.92)*.51 + dy, z)


for z in (1.22,2.18,3.37,3.99,4.29):
    for a,b in ([(0,3.5)] if z>3.3 else [(0,2.22),(3.22,3.5)]):
        tension.pipe([fence_point(a,z),fence_point(b,z)],.009)
        for x in (a+.024,b-.024):
            anchors.pipe([fence_point(x-.023,z),fence_point(x+.023,z)],.018)
for z in (1.18,4.29):
    for a,b in ([(0,3.5)] if z>2 else [(0,2.22),(3.22,3.5)]):
        beams.sweep([fence_point(a,z),fence_point(b,z)], [(-.023,-.01),(.023,-.01),(.023,.01),(-.023,.01)])


def weave(dest, x0, x1, z0, z1):
    # Clip both sets of real steel strands to the bounds of each panel.
    pitch = .095
    for sign in (-1,1):
        for i in range(-40,80):
            u = x0+i*pitch
            low,high = sorted((sign*(x0-u),sign*(x1-u)))
            low,high = max(0.,low),min(z1-z0,high)
            if high-low < .002: continue
            heights = [low]+[v-z0 for v in (3.57,3.92) if low < v-z0 < high]+[high]
            dest.pipe([fence_point(u+sign*h,z0+h,sign*.0026) for h in heights],.0022,6)


weave(wire,0,2.22,1.18,3.31)
weave(wire,3.22,3.5,1.18,3.31)
weave(wire,0,3.5,3.31,4.29)
weave(gate,2.25,3.19,1.21,3.28)
for x in (2.22,3.22):
    beams.pipe([fence_point(x,1.15),fence_point(x,3.34)],.021)
for z in (1.21,3.28): gate.pipe([fence_point(x,z) for x in (2.25,3.19)],.018)
for x in (2.25,3.19): gate.pipe([fence_point(x,z) for z in (1.21,3.28)],.018)
for z in (1.4,2.95): anchors.pipe([fence_point(2.235,z),fence_point(2.235,z+.14)],.031)
gate.pipe([fence_point(3.08,2.18),fence_point(3.08,2.18,-.07),fence_point(3.22,2.18,-.07)],.014)
for mesh in (base,beams,anchors,tension,wire): mesh.build(mesh in (wire,tension))
hinge = fence_point(2.235,1.21)
leaf = gate.build()
leaf.location = hinge
for v in leaf.data.vertices: v.co -= leaf.location
export('catch_fence')
