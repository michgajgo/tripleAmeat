"""Unreal Editor Python console, Python Editor Script Plugin enabled.
Import the car and three trackside meshes into /Game/TripleAmeat without replacing user assets.
"""
from pathlib import Path
import unreal

folder = Path(__file__).resolve().parents[3] / 'TripleAmeat-Unity/Assets/Resources'


settings = unreal.FbxImportUI()
settings.import_as_skeletal = False
settings.import_textures = False
settings.import_materials = False
settings.static_mesh_import_data.combine_meshes = True
settings.static_mesh_import_data.auto_generate_collision = False
settings.static_mesh_import_data.vertex_color_import_option = unreal.VertexColorImportOption.REPLACE
jobs = []
for name in ('Formula','Fir','Broadleaf','Cherry'):
    source = folder / (name + '.fbx')
    if not source.is_file():
        raise FileNotFoundError(source)
    if unreal.EditorAssetLibrary.does_asset_exist('/Game/TripleAmeat/' + name):
        continue
    job = unreal.AssetImportTask()
    job.filename = str(source)
    job.destination_path = '/Game/TripleAmeat'
    job.replace_existing = False
    job.automated = True
    job.options = settings
    job.save = True
    jobs.append(job)

if jobs:
    unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks(jobs)
for job in jobs:
    if not job.imported_object_paths:
        raise RuntimeError('Review the Interchange log for ' + job.filename)
    unreal.log('Imported ' + ', '.join(job.imported_object_paths))
