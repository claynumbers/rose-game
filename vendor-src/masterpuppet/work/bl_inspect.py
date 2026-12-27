import bpy,sys,math
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=sys.argv[-1])
for o in bpy.data.objects:
    print(o.type,o.name,tuple(round(x,3) for x in o.location),tuple(round(x,3) for x in o.rotation_euler),tuple(round(x,3) for x in o.scale), o.dimensions[:] if o.type=='MESH' else '')
    if o.type=='ARMATURE':
        for b in o.data.bones:
            h=o.matrix_world@b.head_local
            print('  ',b.name,'<-',b.parent.name if b.parent else None,tuple(round(x,3) for x in h))
print(bpy.data.actions[:])
