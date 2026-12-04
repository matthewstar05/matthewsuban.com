"""Render QA close-ups from the View_* empties of island.blend (EEVEE, preview lighting).
  blender -b blender/island.blend -P blender/qa_views.py -- about creative"""
import math, os, sys
import bpy
from mathutils import Vector
ids = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else ['about']
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'out')
sc = bpy.context.scene
sun = bpy.data.lights.new('QASun', 'SUN'); sun.energy = 4.0; sun.color = (1, 0.88, 0.72); sun.angle = math.radians(4)
so = bpy.data.objects.new('QASun', sun); sc.collection.objects.link(so)
so.rotation_euler = (math.radians(55), 0, math.radians(70))
w = sc.world or bpy.data.worlds.new('W'); sc.world = w
bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs['Color'].default_value = (0.55, 0.7, 0.9, 1); bg.inputs['Strength'].default_value = 0.9
for c in bpy.data.collections:
    if c.name == 'Proxies':
        for o in c.objects: o.hide_render = False
cam = bpy.data.cameras.new('QA'); cam.lens = 32; co = bpy.data.objects.new('QA', cam); sc.collection.objects.link(co); sc.camera = co
sc.render.engine = 'BLENDER_EEVEE'; sc.render.resolution_x, sc.render.resolution_y = 1280, 800
for i in ids:
    v, l = bpy.data.objects.get('View_' + i), bpy.data.objects.get('Look_' + i)
    if not v: continue
    co.location = v.location
    co.rotation_euler = (l.location - v.location).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = os.path.join(out, f'qa_{i}.png')
    bpy.ops.render.render(write_still=True)
    print('[qa]', sc.render.filepath)
