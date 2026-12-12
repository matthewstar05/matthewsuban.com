"""Lightmap atlas: one shared UV space for every static mesh, baked twice (day, night) with Cycles."""
import math
import time

import bpy
import numpy as np
from mathutils import Vector

from . import layout as L
from . import terrain as T
from .util import set_glow, srgb

# Relative texel density per object family (pre-scales UV islands before packing).
# relative texel density: the cliffs are big and seen from afar, props are small and seen up close
# The chess board's 5 cm squares and the pieces' small faces need far more to show at all (about 10 texels a
# square); they're tiny, so it costs the rest of the island only about half a percent of its density.
DENSITY = [('Cliff_Main', 0.34), ('Cliff_', 0.26), ('Ground_Main', 0.85), ('Ground_', 0.45),
           ('Chess_Board', 147.0), ('ChessPieces', 40.0), ('', 2.5)]


def baked_objects():
    return [o for o in bpy.data.objects if o.type == 'MESH' and o.users_collection
            and o.users_collection[0].name == 'Island']


def _ctx(objs, active):
    return dict(object=active, active_object=active, selected_objects=objs, selected_editable_objects=objs,
                edit_object=active)


def make_atlas_uvs(objs):
    for o in objs:
        me = o.data
        while me.uv_layers:
            me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name='Bake')
    vl = bpy.context.view_layer
    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    vl.objects.active = objs[0]
    with bpy.context.temp_override(**_ctx(objs, objs[0])):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        r = bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0,
                                     correct_aspect=True, scale_to_bounds=False)
        assert r == {'FINISHED'}, r
        bpy.ops.object.mode_set(mode='OBJECT')
    # weight texel density per family, then pack everything together
    for o in objs:
        w = next(w for pre, w in DENSITY if o.name.startswith(pre))
        uv = o.data.uv_layers['Bake'].data
        arr = np.empty(len(uv) * 2, dtype=np.float32)
        uv.foreach_get('uv', arr)
        uv.foreach_set('uv', arr * math.sqrt(w))
    with bpy.context.temp_override(**_ctx(objs, objs[0])):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.select_all(action='SELECT')
        r = bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, scale=True, margin=0.0012,
                                    shape_method='CONCAVE')
        assert r == {'FINISHED'}, r
        bpy.ops.object.mode_set(mode='OBJECT')


def _setup_cycles(samples):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    prefs = bpy.context.preferences.addons['cycles'].preferences
    sc.cycles.device = 'CPU'
    for backend in ('METAL', 'OPTIX', 'CUDA', 'HIP', 'ONEAPI'):
        try:
            prefs.compute_device_type = backend
        except TypeError:
            continue
        prefs.refresh_devices()
        if any(d.type != 'CPU' for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type != 'CPU'
            sc.cycles.device = 'GPU'
            break
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 5      # more bounce light = softer, more diffuse shading
    sc.cycles.glossy_bounces = 0
    sc.cycles.transmission_bounces = 0
    sc.cycles.sample_clamp_indirect = 4.0
    print(f'[bake] cycles device: {sc.cycles.device}')


def _world(color_hex, strength):
    sc = bpy.context.scene
    w = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    sc.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = srgb(color_hex)
    bg.inputs['Strength'].default_value = strength


def _sun(name, direction, energy, color_hex, angle_deg):
    lt = bpy.data.lights.new(name, 'SUN')
    lt.energy = energy
    lt.color = srgb(color_hex)[:3]
    lt.angle = math.radians(angle_deg)
    ob = bpy.data.objects.new(name, lt)
    bpy.context.scene.collection.objects.link(ob)
    ob.rotation_euler = (-Vector(direction)).to_track_quat('-Z', 'Y').to_euler()
    return ob


def _point(name, loc, watts, color_hex, radius=0.12):
    lt = bpy.data.lights.new(name, 'POINT')
    lt.energy = watts
    lt.color = srgb(color_hex)[:3]
    lt.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, lt)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    return ob


def _lighting(kind):
    from mathutils import Vector
    made = []
    if kind == 'day':
        # golden hour, but soft: a big warm sun disc (wide penumbras) and a warm-leaning sky fill
        _world('#c9d0d8', 1.25)
        made.append(_sun('BakeSun', L.SUN_DIR, 3.0, '#ffcf96', 9.0))
        set_glow(0.6)
    else:
        _world('#44558f', 0.5)
        made.append(_sun('BakeMoon', L.MOON_DIR, 0.6, '#c6cdf2', 5.0))
        set_glow(4.2)
        # Broad, low sources give the luminous water soft spill on the bank and dock.
        x, y, _ = L.POND
        z = T.pond_level() + 0.37
        for dx, dy in ((-0.95, -0.48), (0.83, -0.42), (0.12, 0.89)):
            made.append(_point('L_pond', (x + dx, y + dy, z), 12.0, '#50d9b9', 0.54))
        for o in bpy.data.objects:
            if o.type == 'EMPTY' and o.name.startswith('Lantern_'):
                made.append(_point(f'L_{o.name}', o.location, 55.0, '#ffa75a', 0.35))
        # warm pools of light under the cottage windows
        cot = bpy.data.objects.get('Cottage_Glow')
        if cot:
            for v in list(cot.data.vertices)[::max(1, len(cot.data.vertices) // 4)]:
                made.append(_point('L_window', cot.matrix_world @ v.co, 10.0, '#ffbd70', 0.4))
        # warm pools of light on the wishing tree polaroids
        for idx in (0, 2, 4):
            slot = bpy.data.objects.get(f'Slot_photo_{idx}')
            if slot:
                loc = slot.matrix_world @ Vector((0, -0.58, 0.28))
                made.append(_point(f'L_photo_{idx}', loc, 7.5, '#ffc87d', 0.45))
        # the workshop lamp and the grove's charms light their surroundings too
        for name, watts in (('Workshop_Glow', 18.0), ('Charm_Arcade_Glow', 5.0)):
            gl = bpy.data.objects.get(name)
            if gl and len(gl.data.vertices):
                c = sum((gl.matrix_world @ v.co for v in gl.data.vertices), gl.matrix_world @ gl.data.vertices[0].co * 0) / len(gl.data.vertices)
                made.append(_point(f'L_{name}', c, watts, '#ffb874', 0.3))
        st_gl = bpy.data.objects.get('Charm_Studio_Glow')
        if st_gl and len(st_gl.data.vertices):
            low_pts = [st_gl.matrix_world @ v.co for v in st_gl.data.vertices if (st_gl.matrix_world @ v.co).z < 4.5]
            hi_pts = [st_gl.matrix_world @ v.co for v in st_gl.data.vertices if (st_gl.matrix_world @ v.co).z >= 4.5]
            if low_pts:
                made.append(_point('L_Charm_Studio_box', sum(low_pts, Vector()) / len(low_pts), 4.5, '#ffb874', 0.28))
            if hi_pts:
                made.append(_point('L_Charm_Studio_chime', sum(hi_pts, Vector()) / len(hi_pts), 6.5, '#ffc278', 0.35))
    # Fill the sealed doorway vestibule behind the closed door during both bakes so the sill, inner jambs, and door bottom never bake pitch-black.
    cot_glow = bpy.data.objects.get('Cottage_Glow')
    slot_door = bpy.data.objects.get('Slot_door')
    if cot_glow and slot_door:
        low = [cot_glow.matrix_world @ v.co for v in cot_glow.data.vertices if (cot_glow.matrix_world @ v.co).z < 1.0]
        if low:
            gc = sum(low, Vector()) / len(low)
            vx = gc.x + (slot_door.location.x - gc.x) * 0.48
            vy = gc.y + (slot_door.location.y - gc.y) * 0.48
            watts = 11.0 if kind == 'day' else 8.0
            for k, dz in enumerate((0.24, 0.85)):
                made.append(_point(f'L_door_vest_{k}', (vx, vy, gc.z + dz), watts, '#ffd08e', 0.24))
    return made


def _tonemap(px, exposure, knee=0.72):
    """Exposure + soft shoulder above `knee`, then linear -> sRGB. px: (N, 4) float."""
    c = px[:, :3] * exposure
    over = np.maximum(c - knee, 0.0)
    c = np.where(c > knee, knee + (1 - knee) * (1 - np.exp(-over / (1 - knee))), c)
    c = np.clip(c, 0.0, 1.0)
    c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    out = np.ones_like(px)
    out[:, :3] = c
    return out


def bake(objs, res, samples, out_dir):
    _setup_cycles(samples)
    sc = bpy.context.scene
    bk = sc.render.bake
    bk.margin = max(4, res // 512)
    bk.margin_type = 'EXTEND'
    bk.use_selected_to_active = False
    bk.target = 'IMAGE_TEXTURES'
    bk.use_clear = True
    bk.use_pass_direct = bk.use_pass_indirect = True
    bk.use_pass_diffuse = bk.use_pass_emit = True
    bk.use_pass_glossy = False
    bk.use_pass_transmission = False

    img = bpy.data.images.new('BakeTarget', res, res, alpha=False, float_buffer=True)
    mats = {s.material for o in objs for s in o.material_slots if s.material}
    nodes = []
    for m in mats:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        n.image = img
        n.interpolation = 'Linear'
        m.node_tree.nodes.active = n
        nodes.append((m, n))

    for o in bpy.data.objects:
        o.select_set(False)
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    results = {}
    for kind, exposure in (('day', 1.0), ('night', 2.4)):
        lights = _lighting(kind)
        t0 = time.time()
        with bpy.context.temp_override(**_ctx(objs, objs[0])):
            r = bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'EMIT'},
                                    margin=bk.margin, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')
        assert r == {'FINISHED'}, r
        print(f'[bake] {kind}: {time.time() - t0:.1f}s at {res}px / {samples} spp')
        px = np.empty(res * res * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(-1, 4)
        print(f'[bake] {kind} radiance p50={np.percentile(px[:, :3], 50):.3f} p99={np.percentile(px[:, :3], 99):.3f}')
        out = _tonemap(px, exposure)
        o8 = bpy.data.images.new(f'lightmap_{kind}', res, res, alpha=False, float_buffer=False)
        o8.colorspace_settings.name = 'Non-Color'
        o8.pixels.foreach_set(out.ravel())
        path = f'{out_dir}/lightmap_{kind}.png'
        o8.filepath_raw = path
        o8.file_format = 'PNG'
        o8.save()
        results[kind] = path
        for lo in lights:
            data = lo.data
            bpy.data.objects.remove(lo, do_unlink=True)
            bpy.data.lights.remove(data)
    for m, n in nodes:
        m.node_tree.nodes.remove(n)
    return results
