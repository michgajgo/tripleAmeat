"""Parametric two-lobe canopy. Panel UVs identify each luminaire independently."""
from math import pi, sin, cos, exp
from pathlib import Path
import sys
sys.path.insert(0, str(Path(__file__).resolve().parent))
from geometry import Mesh, finish, export

frame = Mesh('Gridshell',finish('Anodised aluminium',(.61,.64,.68),.73,.32))
lights = Mesh('Addressable panes',finish('Porcelain LED',(.32,.54,1.),.11,.17,1.8))
nx,ny = 96,32


def point(i,j,offset=0):
    u = 2*i/nx-1
    v = pi*(j/ny-.5)
    lobe = exp(-((abs(u)-.57)/.32)**2)
    width = 21+12*lobe
    arch = 21+9*lobe+4*u
    return (u*94+sin(v)*5, 6*sin(u*pi)+(width+offset)*sin(v),
            11+3*cos(pi*u)+(arch+offset)*cos(v)+sin(v)*4*sin(u*pi))


for i in range(nx+1):
    frame.pipe([point(i,j) for j in range(ny+1)],.125 if i%6==0 else .066)
for j in range(ny+1):
    frame.pipe([point(i,j) for i in range(nx+1)],.16 if j in (0,ny) else .065)
for i in range(nx):
    for j in range(ny):
        flip=(i+j)%2
        frame.pipe([point(i,j+flip),point(i+1,j+1-flip)],.042,6)
        first=len(lights.points)
        lights.points.extend(point(i+x,j+y,.017) for x,y in ((.08,.08),(.92,.08),(.92,.92),(.08,.92)))
        lights.faces.append(tuple(range(first,first+4)))
frame.build()
obj=lights.build(False)
obj['columns'],obj['rows']=nx,ny
uv=obj.data.uv_layers.new(name='PanelAddress')
for p in obj.data.polygons:
    i,j=divmod(p.index,ny)
    for k in p.loop_indices: uv.data[k].uv=((i+.5)/nx,(j+.5)/ny)
export('yas_hotel_gridshell')
