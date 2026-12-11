"""Build the cottage's interior (tasks 37 and 46), bake its light four ways, and export it for the /cottage/ page.

  blender -b --factory-startup -P blender/build_cottage.py -- [--stage preview|bake|all] [--res 4096] [--samples 256]
  (or `npm run cottage`)

Four light maps share one atlas:
  day    sky light through the windows and the open roof, a sunbeam, the lamps just on
  night  moonlight, every lamp, the string lights
  fire   the fire's light alone (everything else black), so the page can make it flicker: room = mix(day, night) + fire * flicker
  tree   the Christmas tree's warm bulbs alone (task 56), added by the page as the tree's lights come up and breathe

The maps carry the colour too (the glb has none): vertex colours times the materials' grain, stone speckle and plaster
mottle, all baked in. Day and night bake at --res, the fire and the tree at half that (each lights one corner).

Outputs: blender/out/cottage_*.png (bakes, previews), blender/cottage.blend, src/assets/cottage/room.glb (meshopt),
         src/assets/cottage/light_{day,night}{,_2k,_1k}.webp and light_{fire,tree}{,_1k}.webp
"""
import argparse
import importlib
import math
import os
import subprocess
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import lib.util as U  # noqa: E402
import lib.cottage_base as CBASE  # noqa: E402
import lib.cottage_shell as CSHELL  # noqa: E402
import lib.cottage_living as CLIVING  # noqa: E402
import lib.cottage_wings as CWINGS  # noqa: E402
import lib.cottage_room as C  # noqa: E402
import lib.denoise as D  # noqa: E402
import lib.xmas_tree as XT  # noqa: E402

for m in (U, CBASE, CSHELL, CLIVING, CWINGS, C, D, XT):
    importlib.reload(m)

ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
ASSETS = os.path.join(ROOT, 'src', 'assets', 'cottage')
os.makedirs(OUT, exist_ok=True)
os.makedirs(ASSETS, exist_ok=True)

# texel density per object (relative): the shell is big and seen whole; the things you click get looked at up close
DENSITY = [('Room_Shell', 0.8), ('Room_Floor', 0.95), ('Room_Timber', 1.2), ('Room_Roof', 0.7), ('Passage', 1.5),
           ('Rug', 0.8), ('Laptop', 6.0), ('RecordPlayer', 3.4), ('Record', 4.0), ('ScentBottle', 6.0),
           ('FragranceCabinet', 3.2), ('ClosetDoor', 2.8), ('LiftingSet', 2.8), ('PerfumeTable', 3.0),
           ('TeaTable', 3.2), ('Fireplace', 2.2), ('Bookshelf', 2.6), ('Desk', 2.6), ('ReadingChair', 2.6),
           ('CatBed', 2.6), ('DoorSurround', 1.8), ('Door', 1.8), ('Kettle', 4.0), ('Kitchen', 2.4), ('Sofa', 2.2),
           ('Dining', 2.6), ('WindowSeat', 2.4), ('Studio_Decor', 2.0), ('Apothecary_Decor', 1.8), ('Barrels', 2.0),
           ('Herbs', 1.8), ('TreeSkirt', 2.6), ('', 2.0)]
# the Christmas tree (task 56): its plan, made once in main() and shared by the proxy and the `tree` bake's lights
TREE = {}


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--stage', default='all', choices=['preview', 'bake', 'all'])
    p.add_argument('--res', type=int, default=4096)
    p.add_argument('--samples', type=int, default=256)
    return p.parse_args(argv)


def reset():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            coll.remove(d)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def emissive(name, strength):
    """A vertex-coloured emissive material whose strength each bake sets (like M_Glow)."""
    m, nt, bsdf, attr = U._base(name)
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Emission Color'])
    v = nt.nodes.new('ShaderNodeValue')
    v.outputs[0].default_value = strength
    nt.links.new(v.outputs[0], bsdf.inputs['Emission Strength'])
    return m


def set_strength(name, s):
    for n in bpy.data.materials[name].node_tree.nodes:
        if n.type == 'VALUE':
            n.outputs[0].default_value = s


def _noise(nt, vec, scale, detail=2.0, rough=0.55):
    n = nt.nodes.new('ShaderNodeTexNoise')
    n.inputs['Scale'].default_value = scale
    n.inputs['Detail'].default_value = detail
    n.inputs['Roughness'].default_value = rough
    nt.links.new(vec, n.inputs['Vector'])
    return n.outputs['Fac']


def _vmath(nt, op, a, b=None, scale=None):
    v = nt.nodes.new('ShaderNodeVectorMath')
    v.operation = op
    nt.links.new(a, v.inputs[0])
    if b is not None:
        if isinstance(b, (tuple, list)):
            v.inputs[1].default_value = b
        else:
            nt.links.new(b, v.inputs[1])
    if scale is not None:
        v.inputs['Scale'].default_value = scale
    return v.outputs['Value'] if op == 'DOT_PRODUCT' else v.outputs['Vector']


def cottage_materials():
    """The interior's own wood, stone and plaster (the island's stay as they are): detail the bake carries into the
    light maps. Wood reads the 'Grain' attribute (cottage_room.CB): coordinates squashed along each board's length,
    so the noise draws long streaks and fine fibres along it; parts without grain get the plain, isotropic noise."""
    # wood
    m, nt, bsdf, attr = U._base('M_Wood')
    g = nt.nodes.new('ShaderNodeVertexColor')
    g.layer_name = 'Grain'
    p = U._coords(nt)
    along = _vmath(nt, 'DOT_PRODUCT', p, g.outputs['Color'])
    squash = nt.nodes.new('ShaderNodeMath')
    squash.operation = 'MULTIPLY'
    squash.inputs[1].default_value = 0.06 - 1.0        # keep 6% of the coordinate along the grain
    nt.links.new(along, squash.inputs[0])
    shift = _vmath(nt, 'SCALE', g.outputs['Color'])
    nt.links.new(squash.outputs[0], shift.node.inputs['Scale'])
    q = _vmath(nt, 'ADD', p, shift)
    streak = U._ramp(nt, _noise(nt, q, 34.0, 3.0, 0.6), 0.84, 1.1)
    fibre = U._ramp(nt, _noise(nt, q, 150.0, 1.0, 0.5), 0.93, 1.05)
    knots = U._ramp(nt, _noise(nt, p, 3.2, 1.0, 0.5), 0.94, 1.04)     # a slow drift from board to board
    c = U._mul(nt, U._mul(nt, U._mul(nt, attr.outputs['Color'], streak), fibre), knots)
    nt.links.new(c, bsdf.inputs['Base Color'])
    # stone: a speckle and a broader mottle
    m, nt, bsdf, attr = U._base('M_Stone')
    p = U._coords(nt)
    c = U._mul(nt, U._mul(nt, attr.outputs['Color'], U._ramp(nt, _noise(nt, p, 9.0, 3.0, 0.6), 0.86, 1.08)),
               U._ramp(nt, _noise(nt, p, 85.0, 1.0, 0.5), 0.9, 1.06))
    nt.links.new(c, bsdf.inputs['Base Color'])
    # plaster: the island's broad wash, and a fine trowelled mottle on top
    m, nt, bsdf, attr = U._base('M_CottagePlaster')
    p = U._coords(nt)
    c = U._mul(nt, U._mul(nt, attr.outputs['Color'], U._ramp(nt, _noise(nt, p, 6.0, 2.6, 0.62), 0.9, 1.04)),
               U._ramp(nt, _noise(nt, p, 46.0, 2.0, 0.55), 0.95, 1.025))
    nt.links.new(c, bsdf.inputs['Base Color'])


def make_materials():
    U.make_materials()
    cottage_materials()
    emissive('M_Ember', 0.0)
    m, nt, bsdf, attr = U._base('M_Sky')        # the window glass: hidden while baking, its own shader on the page
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])


def camera(view, look, lens=40):
    cam = bpy.data.cameras.new('Cam_Room')
    cam.lens = lens
    ob = bpy.data.objects.new('Cam_Room', cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = view
    ob.rotation_euler = (Vector(look) - Vector(view)).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob


# ---------------------------------------------------------------------------------------------------- bake

def _ctx(objs, active):
    return dict(object=active, active_object=active, selected_objects=objs, selected_editable_objects=objs,
                edit_object=active)


def atlas_uvs(objs):
    for o in objs:
        while o.data.uv_layers:
            o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='Bake')
    for o in bpy.data.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    with bpy.context.temp_override(**_ctx(objs, objs[0])):
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        r = bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.0, area_weight=0.0,
                                     correct_aspect=True, scale_to_bounds=False)
        assert r == {'FINISHED'}, r
        bpy.ops.object.mode_set(mode='OBJECT')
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
        r = bpy.ops.uv.pack_islands(udim_source='CLOSEST_UDIM', rotate=True, scale=True, margin=0.002,
                                    shape_method='CONCAVE')
        assert r == {'FINISHED'}, r
        bpy.ops.object.mode_set(mode='OBJECT')


def setup_cycles(samples):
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
    sc.cycles.max_bounces = 8
    sc.cycles.diffuse_bounces = 6        # a room is lit mostly by bounce light
    sc.cycles.glossy_bounces = 0
    sc.cycles.transmission_bounces = 0
    sc.cycles.sample_clamp_indirect = 6.0
    print(f'[cottage] cycles device: {sc.cycles.device}')


def world(color_hex, strength):
    sc = bpy.context.scene
    w = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    sc.world = w
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = U.srgb(color_hex)
    bg.inputs['Strength'].default_value = strength


def light(kind, name, loc_or_dir, energy, color_hex, size):
    lt = bpy.data.lights.new(name, kind)
    lt.energy = energy
    lt.color = U.srgb(color_hex)[:3]
    ob = bpy.data.objects.new(name, lt)
    bpy.context.scene.collection.objects.link(ob)
    if kind == 'SUN':
        lt.angle = math.radians(size)
        ob.rotation_euler = (-Vector(loc_or_dir)).to_track_quat('-Z', 'Y').to_euler()
    else:
        lt.shadow_soft_size = size
        ob.location = loc_or_dir
    return ob


# toward the sun: low, behind wall L and a little behind wall R, so beams cross the floor from the back windows. The
# Proxies collection's bake-only ceiling keeps it (and the sky) from pouring straight down into the open-topped house:
# daylight comes in through the windows and the open front, brighter toward the front, so the room keeps its shape
SUN = Vector((-0.36, -0.74, 0.52)).normalized()


def lighting(kind):
    """Lights for one bake. Lamps are the `Light_*` empties (watts in their extras); the fire is the `Fire` empty."""
    made = []
    # (the empties have no parents, and their world matrices aren't evaluated yet: read their locations)
    lamps = [(o.location.copy(), float(o.get('watts', 5))) for o in bpy.data.objects
             if o.type == 'EMPTY' and o.name.startswith('Light_')]
    fire = bpy.data.objects['Fire'].location.copy()
    if kind == 'day':
        world('#c9dbf0', 1.15)
        made.append(light('SUN', 'B_Sun', SUN, 5.4, '#ffe2b8', 2.0))
        U.set_glow(0.5)
        set_strength('M_Ember', 0.0)
        for k, (p, w) in enumerate(lamps):
            made.append(light('POINT', f'B_lamp{k}', p, w * 0.12, '#ffc884', 0.06))
    elif kind == 'night':
        world('#262f6c', 0.3)
        made.append(light('SUN', 'B_Moon', Vector((0.62, 0.42, 0.66)).normalized(), 0.32, '#c6cdf2', 1.0))
        U.set_glow(5.0)
        set_strength('M_Ember', 0.0)
        for k, (p, w) in enumerate(lamps):
            made.append(light('POINT', f'B_lamp{k}', p, w, '#ffb46a', 0.06))
    elif kind == 'tree':   # the Christmas tree's bulbs only (warm white, about 2700 K)
        world('#000000', 0.0)
        U.set_glow(0.0)
        set_strength('M_Ember', 0.0)
        for k, (p, col, w) in enumerate(XT.bake_lights(TREE['plan'])):
            made.append(light('POINT', f'B_tree{k}', p, w, col, 0.03))
    else:   # fire only
        world('#000000', 0.0)
        U.set_glow(0.0)
        set_strength('M_Ember', 9.0)
        # a low, wide spread of light from the logs and one at the opening, warm orange
        for k, (du, dz, w) in enumerate(((-0.12, 0.1, 15.0), (0.12, 0.12, 15.0), (0.0, 0.24, 18.0))):
            made.append(light('POINT', f'B_fire{k}', fire + Vector((du * 0.7, -du * 0.7, dz)), w, '#ff8c3a', 0.12))
        made.append(light('POINT', 'B_fire_mouth', fire + Vector((0.18, 0.18, 0.2)), 10.0, '#ffa04a', 0.2))
    return made


def tonemap(px, exposure, knee):
    """Exposure, then (below 1.0) a soft shoulder above `knee` applied to each texel's brightest channel and the
    others scaled with it, so a sunlit roof stays terracotta rather than clipping to white; then linear -> sRGB."""
    c = px[:, :3] * exposure
    if knee < 1.0:
        m = np.maximum(c.max(axis=1, keepdims=True), 1e-6)
        over = np.maximum(m - knee, 0.0)
        mm = np.where(m > knee, knee + (1 - knee) * (1 - np.exp(-over / (1 - knee))), m)
        c = c * (mm / m)
    c = np.clip(c, 0.0, 1.0)
    c = np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055)
    out = np.ones_like(px)
    out[:, :3] = c
    return out


def bake(objs, res, samples):
    setup_cycles(samples)
    sc = bpy.context.scene
    bk = sc.render.bake
    bk.use_pass_direct = bk.use_pass_indirect = True
    bk.use_pass_diffuse = bk.use_pass_emit = True
    bk.use_pass_glossy = bk.use_pass_transmission = False
    # the glass lets the sky in while baking (on the page it shows the sky)
    for o in bpy.data.collections['Windows'].objects:
        o.hide_render = True
    nodes = []
    for m in {s.material for o in objs for s in o.material_slots if s.material}:
        n = m.node_tree.nodes.new('ShaderNodeTexImage')
        m.node_tree.nodes.active = n
        nodes.append((m, n))
    for o in bpy.data.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    results, info = {}, {}
    night_exposure = 1.0
    for kind in ('day', 'night', 'fire', 'tree'):
        size = res if kind in ('day', 'night') else max(1024, res // 2)
        margin = max(4, size // 256)
        img = bpy.data.images.new(f'BakeTarget_{kind}', size, size, alpha=False, float_buffer=True)
        for m, n in nodes:
            n.image = img
        lights = lighting(kind)
        t0 = time.time()
        with bpy.context.temp_override(**_ctx(objs, objs[0])):
            r = bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'EMIT'},
                                    margin=margin, margin_type='EXTEND', use_clear=True, target='IMAGE_TEXTURES')
        assert r == {'FINISHED'}, r
        px = np.empty(size * size * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        px = px.reshape(-1, 4)
        lum = px[:, :3].max(axis=1)
        lit = lum[lum > 1e-4]
        p70 = float(np.percentile(lit, 70)) if len(lit) else 1.0
        # exposure from the room's own levels: by day an airy room, by night a dimmer, warmer one; the fire's and the
        # tree's maps share the night's exposure, so their light adds to the lamps' in proportion, with the same
        # shoulder, so the firebox glows orange instead of clipping to white
        if kind == 'day':
            exposure, knee = 0.47 / p70, 0.72
        elif kind == 'night':
            exposure, knee = 0.22 / p70, 0.72
            night_exposure = exposure
        else:
            exposure, knee = night_exposure, 0.7
        print(f'[cottage] {kind}: {time.time() - t0:.1f}s at {size}px/{samples}spp, lit p70 {p70:.4f}, exposure {exposure:.2f}')
        info[kind] = {'exposure': round(exposure, 4), 'p70': round(p70, 5)}
        out = tonemap(px, exposure, knee)
        o8 = bpy.data.images.new(f'cottage_{kind}', size, size, alpha=False, float_buffer=False)
        o8.colorspace_settings.name = 'Non-Color'
        o8.pixels.foreach_set(out.ravel())
        path = os.path.join(OUT, f'cottage_{kind}.png')
        o8.filepath_raw = path
        o8.file_format = 'PNG'
        o8.save()
        results[kind] = path
        bpy.data.images.remove(img)
        for lo in lights:
            data = lo.data
            bpy.data.objects.remove(lo, do_unlink=True)
            bpy.data.lights.remove(data)
    for m, n in nodes:
        m.node_tree.nodes.remove(n)
    for o in bpy.data.collections['Windows'].objects:
        o.hide_render = False
    return results, info


# ---------------------------------------------------------------------------------------------------- export

def export(glb):
    keep = []
    for o in bpy.data.objects:
        coll = o.users_collection[0].name if o.users_collection else ''
        if o.type == 'MESH' and coll in ('Room', 'Windows'):
            for name in ('Col', 'Grain'):
                if name in o.data.color_attributes:
                    o.data.color_attributes.remove(o.data.color_attributes[name])
            keep.append(o)
        elif o.type == 'EMPTY' and coll == 'Room':
            keep.append(o)
    for o in bpy.data.objects:
        o.select_set(o in keep)
    r = bpy.ops.export_scene.gltf(filepath=glb, export_format='GLB', use_selection=True, export_yup=True,
                                  export_apply=True, export_texcoords=True, export_normals=True, export_tangents=False,
                                  export_materials='NONE', export_extras=True, export_cameras=False,
                                  export_lights=False, export_animations=False)
    assert r == {'FINISHED'}, r


def main():
    a = args()
    t0 = time.time()
    reset()
    make_materials()
    room, wins, proxies = U.collection('Room'), U.collection('Windows'), U.collection('Proxies')
    C.build_room(room, proxies, wins)
    # the Christmas tree (task 56): its stand, skirt and presents are part of the room; the tree itself is drawn by
    # the page (src/cottage/Tree.ts), so here it's a bake-only stand-in that shades the floor and lets its light out
    TREE['plan'] = XT.plan()
    XT.skirt_and_presents(room)
    XT.proxy(TREE['plan'], proxies)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    tris = {o.name: sum(len(p.vertices) - 2 for p in o.data.polygons) for o in meshes}
    print(f'[cottage] {len(meshes)} meshes, {sum(v for k, v in tris.items() if not k.startswith("Proxy"))} tris '
          f'(shell {tris.get("Room_Shell", 0)}) in {time.time() - t0:.1f}s')

    if a.stage == 'preview':
        sc = bpy.context.scene
        sc.render.engine = 'BLENDER_EEVEE'
        sc.render.resolution_x, sc.render.resolution_y = 1440, 900
        try:
            sc.view_settings.view_transform = 'AgX'
        except TypeError:
            pass
        for o in wins.objects:
            o.hide_render = True
        cam = camera((0, 0, 0), (1, 0, 0))

        def shot(name, view, look, lens=40):
            cam.data.lens = lens
            cam.location = view
            cam.rotation_euler = (Vector(look) - Vector(view)).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = os.path.join(OUT, f'cottage_preview_{name}.png')
            bpy.ops.render.render(write_still=True)

        def loc(n):
            return bpy.data.objects[n].location.copy()
        only = os.environ.get('PREVIEW_ONLY', '')
        for kind in ('night', 'day'):
            lights = lighting(kind)
            shot(f'{kind}_whole', loc('View_room'), loc('Look_room'))
            if kind == 'night':
                for r in ('studio', 'living', 'apothecary'):
                    shot(f'{kind}_{r}', loc(f'View_{r}'), loc(f'Look_{r}'))
                fids = [o.name[6:] for o in bpy.data.objects if o.name.startswith('Focus_')]
                for fid in fids:
                    if only and fid not in only.split(','):
                        continue
                    swing = fid == 'fragrances'
                    if swing:
                        bpy.data.objects['ClosetDoor_L'].rotation_euler.z = math.radians(-100)
                        bpy.data.objects['ClosetDoor_R'].rotation_euler.z = math.radians(100)
                    shot(f'focus_{fid}', loc(f'Focus_{fid}'), loc(f'FocusLook_{fid}'))
                    if swing:
                        bpy.data.objects['ClosetDoor_L'].rotation_euler.z = 0
                        bpy.data.objects['ClosetDoor_R'].rotation_euler.z = 0
            for lo in lights:
                data = lo.data
                bpy.data.objects.remove(lo, do_unlink=True)
                bpy.data.lights.remove(data)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'cottage.blend'))
        print(f'[cottage] preview in {time.time() - t0:.1f}s')
        return

    objs = [o for o in room.objects if o.type == 'MESH']
    atlas_uvs(objs)
    print(f'[cottage] atlas for {len(objs)} objects in {time.time() - t0:.1f}s')
    pngs, info = bake(objs, a.res, a.samples)
    for kind, png in pngs.items():
        D.denoise_png(png)
        webp = os.path.join(ASSETS, f'light_{kind}.webp')
        subprocess.run(['cwebp', '-quiet', '-q', '86', '-m', '6', png, '-o', webp], check=True)
        sizes = [f'{os.path.getsize(webp) / 1e6:.2f} MB']
        for tag, px in (('_2k', 2048), ('_1k', 1024)):
            if kind in ('fire', 'tree') and tag == '_2k':
                continue    # the fire's and the tree's full maps are already half size
            small = webp.replace('.webp', f'{tag}.webp')
            subprocess.run(['cwebp', '-quiet', '-q', '86', '-m', '6', '-resize', str(px), str(px), png, '-o', small],
                           check=True)
            sizes.append(f'{tag[1:]} {os.path.getsize(small) / 1e6:.2f} MB')
        print(f'[cottage] {kind}: ' + ', '.join(sizes))
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'cottage.blend'))
    raw = os.path.join(OUT, 'cottage_raw.glb')
    export(raw)
    glb = os.path.join(ASSETS, 'room.glb')
    subprocess.run(['npx', 'gltf-transform', 'meshopt', raw, glb, '--level', 'high', '--quantize-position', '16',
                    '--quantize-texcoord', '14', '--quantize-normal', '8'], check=True, cwd=ROOT)
    print(f'[cottage] {glb}: {os.path.getsize(glb) / 1e6:.2f} MB; bake {info}; total {time.time() - t0:.1f}s')


# importable (cottage_export_only.py uses export()); Blender runs `-P` scripts as __main__
if __name__ == '__main__':
    main()
