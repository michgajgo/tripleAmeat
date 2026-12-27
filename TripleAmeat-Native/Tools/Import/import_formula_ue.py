"""Unreal Editor Python console, Python Editor Script Plugin enabled.
Import a new static mesh into /Game/TripleAmeat without replacing user assets.
"""
from pathlib import Path
import unreal

source = Path(__file__).resolve().parents[3] / 'TripleAmeat-Unity/Assets/Resources/Formula.fbx'
if not source.is_file():
    raise FileNotFoundError(source)

settings = unreal.FbxImportUI()
settings.import_as_skeletal = False
settings.import_textures = False
settings.import_materials = False
settings.static_mesh_import_data.combine_meshes = True
settings.static_mesh_import_data.auto_generate_collision = False
settings.static_mesh_import_data.vertex_color_import_option = unreal.VertexColorImportOption.REPLACE
job = unreal.AssetImportTask()
job.filename = str(source)
job.destination_path = '/Game/TripleAmeat'
job.replace_existing = False
job.automated = True
job.options = settings
job.save = True
unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([job])
if not job.imported_object_paths:
    raise RuntimeError('No mesh was imported. Check for an existing Formula mesh and review the Interchange log.')
unreal.log('Imported ' + ', '.join(job.imported_object_paths))
