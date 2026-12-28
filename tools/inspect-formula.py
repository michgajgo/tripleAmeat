"""Run against art/formula.blend, without modifying the original file.
blender -b art/formula.blend --python tools/inspect-formula.py
"""
from pathlib import Path
import bpy
from mathutils import Vector
import math
scene=bpy.context.scene
assert len([o for o in scene.objects if o.type=='MESH'])==10
for obj in scene.objects:
    assert all(math.isfinite(x) for v in obj.data.vertices for x in v.co)
    assert all(p.area>0 for p in obj.data.polygons)
    assert obj.data.color_attributes.get('COLOR_0') is not None
    print(obj.name, len(obj.data.vertices), 'vertices', len(obj.data.polygons), 'polygons')
target=Vector((0,.16,.39))
def aim(obj):
    obj.rotation_euler=(target-obj.location).to_track_quat('-Z','Y').to_euler()
bpy.ops.object.camera_add(location=(5.6,8.4,4.1))
cam=bpy.context.object
cam.data.type='ORTHO'
cam.data.ortho_scale=6.4
aim(cam)
scene.camera=cam
bpy.ops.mesh.primitive_plane_add(size=80,location=(0,0,0))
floor=bpy.context.object
mat=bpy.data.materials.new('Inspection floor')
mat.diffuse_color=(.1,.135,.175,1)
floor.data.materials.append(mat)
for pos,size,power,color in [((4,3,7),5,940,(1,.97,.93)),((-4,1,3),4,540,(.78,.86,1)),((0,-5,4),3,840,(.73,.91,1))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    lamp=bpy.context.object
    lamp.data.shape='RECTANGLE';lamp.data.size=size;lamp.data.size_y=1.4
    lamp.data.energy=power;lamp.data.color=color;aim(lamp)
scene.world=bpy.data.worlds.new('Inspection sky')
scene.world.color=(.22,.25,.3)
scene.render.engine='CYCLES'
scene.cycles.samples=20
scene.cycles.use_denoising=False
scene.cycles.max_bounces=3
scene.render.resolution_x=1080;scene.render.resolution_y=660
scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
out=Path(__file__).resolve().parents[1]/'reports'
out.mkdir(exist_ok=True)
scene.render.filepath=str(out/'formula.png')
bpy.ops.render.render(write_still=True)
