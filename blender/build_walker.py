"""Build a small ginger walker with independently articulated legs for the island."""
import bpy
import math
from pathlib import Path
from mathutils import Vector

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
root = Path(__file__).resolve().parents[1]
out = root / 'src/assets/walker/ginger.glb'

def material(name, color):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    mat.node_tree.nodes.get('Principled BSDF').inputs['Base Color'].default_value = (*color, 1)
    mat.node_tree.nodes.get('Principled BSDF').inputs['Roughness'].default_value = 0.78
    return mat

ginger = material('Ginger', (0.72, 0.29, 0.08))
cream = material('Cream', (0.93, 0.84, 0.67))
stripe = material('Tabby', (0.36, 0.12, 0.04))
pink = material('Nose', (0.65, 0.24, 0.23))
eye = material('Eyes', (0.12, 0.38, 0.14))
collar = material('Collar', (0.04, 0.36, 0.34))
gold = material('Bell', (0.72, 0.49, 0.12))

def sphere(name, location, size, mat, parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=12, ring_count=6, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    for face in obj.data.polygons: face.use_smooth = True
    obj.data.materials.append(mat)
    if parent:
        obj.parent = parent
        obj.matrix_parent_inverse = parent.matrix_world.inverted()
    return obj

def cone(name, location, radius, depth, mat):
    bpy.ops.mesh.primitive_cone_add(vertices=12, radius1=radius, radius2=0.003, depth=depth, location=location)
    obj = bpy.context.object
    obj.name = name
    obj.data.materials.append(mat)
    for face in obj.data.polygons: face.use_smooth = True
    return obj

# Blender forward is -Y. The glTF conversion makes this -Z in Three.
sphere('Body', (0, 0, .31), (.15, .27, .145), ginger)
sphere('Chest', (0, -.19, .31), (.135, .13, .14), ginger)
sphere('Head', (0, -.28, .43), (.13, .115, .115), ginger)
sphere('Muzzle', (0, -.374, .405), (.075, .042, .046), cream)
sphere('Chin', (0, -.36, .375), (.06, .027, .022), cream)
sphere('Nose', (0, -.412, .425), (.015, .009, .009), pink)
for s in (-1, 1):
    ear = cone('Ear_L' if s < 0 else 'Ear_R', (s*.087, -.28, .535), .044, .085, ginger)
    ear.rotation_euler.y = s*.12
    sphere('Eye', (s*.055, -.378, .458), (.018, .009, .022), eye)
    sphere('Pupil', (s*.055, -.386, .459), (.007, .004, .015), stripe)
    sphere('Eye_glint', (s*.06, -.39, .466), (.004, .003, .004), cream)

# Each upper leg has its origin at the shoulder or hip. Its visible meshes are children.
for y, front in ((-.18, True), (.17, False)):
    for s in (-1, 1):
        name = ('front' if front else 'hind') + ('_L' if s < 0 else '_R')
        pivot = bpy.data.objects.new('leg_' + name, None)
        bpy.context.collection.objects.link(pivot)
        pivot.location = (s*.105, y, .29)
        bpy.context.view_layer.update()
        sphere(name+'_leg', (s*.105, y, .17), (.049, .055, .125), ginger, pivot)
        sphere(name+'_sock', (s*.105, y-.012, .06), (.052, .06, .06), cream, pivot)
        sphere(name+'_paw', (s*.105, y-.035, .028), (.054, .08, .028), cream, pivot)

# A visible raised tail, made from overlapping rounded segments.
tail = bpy.data.objects.new('tail_pivot', None)
bpy.context.collection.objects.link(tail)
tail.location = (0, .23, .34)
bpy.context.view_layer.update()
for i in range(7):
    p = i / 6
    sphere('tail_'+str(i), (.015*math.sin(p*math.pi), .24 + p*.12, .34+p*.27),
           (.052-p*.021, .052-p*.021, .065), stripe if i in (2, 5) else ginger, tail)

# Narrow stripes across the flanks, with their lower edges embedded into the torso.
for y in (-.10, .0, .10):
    for s in (-1, 1):
        sphere('flank_stripe', (s*.142, y, .34), (.012, .018, .085), stripe)

bpy.ops.mesh.primitive_torus_add(major_radius=.103, minor_radius=.009, major_segments=20, minor_segments=6,
    location=(0, -.235, .345), rotation=(math.pi/2, 0, 0))
bpy.context.object.name = 'Collar'
bpy.context.object.data.materials.append(collar)
sphere('Bell', (0, -.245, .245), (.02, .02, .02), gold)

bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath='/tmp/ms-web-walker-review.blend')
print('WALKER', out, out.stat().st_size, 'triangles',
      sum(len(o.data.polygons)*2 for o in bpy.data.objects if o.type == 'MESH'))
