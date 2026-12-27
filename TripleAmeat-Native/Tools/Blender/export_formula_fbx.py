"""Open art/formula-apex.blend and export the ten game pieces for both editors."""
from pathlib import Path
import bpy

root = Path(__file__).resolve().parents[3]
bpy.ops.object.select_all(action='DESELECT')
for name in ['Paint', 'Aero', 'RainLight', 'FrontWing', 'RearWing', 'Flap', 'Hub0', 'Hub1', 'Hub2', 'Hub3']:
    bpy.data.objects[name].select_set(True)
    # Both importers use the baked vertex colours. Drop external texture references.
    bpy.data.objects[name].data.materials.clear()
path = root / 'TripleAmeat-Unity/Assets/Resources/Formula.fbx'
assert 'FINISHED' in bpy.ops.export_scene.fbx(
    filepath=str(path), object_types={'MESH'}, use_selection=True, bake_anim=False,
    axis_forward='-Z', axis_up='Y', apply_unit_scale=True, colors_type='LINEAR',
    path_mode='STRIP', use_custom_props=False)
print('Formula FBX', path.stat().st_size, 'bytes')
