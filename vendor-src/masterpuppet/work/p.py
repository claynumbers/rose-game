import bpy
print(bpy.ops.import_scene.fbx.get_rna_type().properties.keys())
print([m for m in dir(bpy.ops.import_scene)])
