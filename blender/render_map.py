"""Draw the island map (task 29) from the built island, so it always matches the real layout.

  blender -b --factory-startup blender/island.blend -P blender/render_map.py      (npm run map)

1. A top-down orthographic Workbench render of the island: vertex colours, soft studio light, cavity and ink-brown
   object outlines, with round crowns standing in for the trees and bushes the site grows at load.
   "Up" on the map is the overview camera's view direction, so the map reads like the island does from the overview.
2. A parchment treatment in numpy: paper with blotches, fibres and a few stains, the island washed into it in softer
   colours, an inked coastline with two ripple lines out into a pale sky wash, and a deckled, darkened edge.
3. src/assets/map/map.webp (2048 px) and src/assets/map/places.json: where each clickable place sits on the map
   (0..1 from the top-left), for the site's labels and buttons (src/ui/map.ts). Names, icons and the compass are
   drawn by the site on top, so they stay sharp and accessible.

The .blend isn't saved.
"""
import json
import math
import os
import subprocess
import sys
from collections import defaultdict

import bmesh
import bpy
import numpy as np
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import layout as L      # noqa: E402

OUT_DIR = os.path.join(HERE, '..', 'src', 'assets', 'map')
N = 2048
SCALE = 46.0                     # metres across the map: the island (30 m) and pier, with room round it
UP_DEG = 45.0                    # the overview camera looks along (-1, 1): that's up on the map
SEED = 29


# ---------------------------------------------------------------- 1. the render

def _crown(name, loc, r, col, coll):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r)
    bm.to_mesh(me)
    bm.free()
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    for d in a.data:
        d.color = col
    ob = bpy.data.objects.new(name, me)
    ob.location = loc
    coll.objects.link(ob)


def render(path):
    sc = bpy.context.scene
    for o in bpy.data.objects:
        if o.users_collection and o.users_collection[0].name == 'Proxies':
            o.hide_render = True
        if o.type == 'MESH' and o.data.color_attributes:
            o.data.color_attributes.active_color = o.data.color_attributes[0]
    for o in [o for o in bpy.data.objects if o.name.startswith(('Canopy_', 'Bush_'))]:
        tree = o.name.startswith('Canopy_')
        _crown('Crown_' + o.name, o.matrix_world.translation, o.matrix_world.to_scale().x * 0.8,
               (0.2, 0.42, 0.13, 1) if tree else (0.25, 0.48, 0.16, 1), sc.collection)
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'VERTEX'
    sh.show_shadows = True
    sh.shadow_intensity = 0.35
    sh.show_cavity = True
    sh.cavity_type = 'BOTH'
    sh.show_object_outline = True
    sh.object_outline_color = (0.25, 0.17, 0.11)
    sc.display.light_direction = (-0.35, 0.45, 0.82)
    sc.render.film_transparent = True
    sc.render.resolution_x = sc.render.resolution_y = N
    sc.render.resolution_percentage = 100
    try:
        sc.view_settings.view_transform = 'Standard'
    except TypeError:
        pass
    cam = bpy.data.cameras.new('MapCam')
    cam.type = 'ORTHO'
    cam.ortho_scale = SCALE
    cam.clip_end = 200
    co = bpy.data.objects.new('MapCam', cam)
    sc.collection.objects.link(co)
    sc.camera = co
    co.location = (0, 0, 60)
    co.rotation_euler = (0, 0, math.radians(UP_DEG))
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    return sc, co


def places(sc, co):
    """Each hotspot's middle (its objects' bounding boxes, seen from above) and a few named landmarks, as 0..1."""
    pts = defaultdict(list)
    for o in bpy.data.objects:
        h = o.get('hotspot')
        if not h or o.name.endswith('_Glow'):
            continue
        if o.type == 'MESH':
            pts[h] += [o.matrix_world @ Vector(c) for c in o.bound_box]
        else:
            pts[h].append(o.matrix_world.translation.copy())
    world = {}
    for h, ps in pts.items():
        lo = Vector((min(p.x for p in ps), min(p.y for p in ps), 0))
        hi = Vector((max(p.x for p in ps), max(p.y for p in ps), 0))
        world[h] = (lo + hi) / 2
    world['creative'] = Vector((*L.TREE, 0))          # the trunk, not the middle of the spreading branches
    world['pond'] = Vector((*L.POND[:2], 0))
    px, py, heading = L.PIER
    d = Vector((math.cos(math.radians(heading)), math.sin(math.radians(heading)), 0))
    world['pier'] = Vector((px, py, 0)) + d * 2.5
    out = {}
    for h, p in sorted(world.items()):
        v = world_to_camera_view(sc, co, Vector((p.x, p.y, 0)))
        out[h] = [round(v.x, 4), round(1 - v.y, 4)]
    return out


# ---------------------------------------------------------------- 2. the parchment

def _noise(rng, h, w, cell):
    """Smooth value noise in 0..1, features about `cell` px across."""
    gh, gw = h // cell + 2, w // cell + 2
    g = rng.random((gh, gw)).astype(np.float32)
    y = np.arange(h, dtype=np.float32) / cell
    x = np.arange(w, dtype=np.float32) / cell
    y0, x0 = y.astype(int), x.astype(int)
    fy, fx = y - y0, x - x0
    fy, fx = fy * fy * (3 - 2 * fy), fx * fx * (3 - 2 * fx)
    a = g[y0][:, x0] * (1 - fx) + g[y0][:, x0 + 1] * fx
    b = g[y0 + 1][:, x0] * (1 - fx) + g[y0 + 1][:, x0 + 1] * fx
    return a * (1 - fy[:, None]) + b * fy[:, None]


def _fbm(rng, h, w, cells, weights):
    n = sum(_noise(rng, h, w, c) * wt for c, wt in zip(cells, weights))
    return n / sum(weights)


def _blur(a, r):
    """Box blur of radius r, three passes (close to a Gaussian)."""
    for _ in range(3):
        for ax in (0, 1):
            p = np.pad(a, [(r + 1, r)] if a.ndim == 1 else [((r + 1, r) if i == ax else (0, 0)) for i in range(a.ndim)],
                       mode='edge')
            c = np.cumsum(p, axis=ax, dtype=np.float64)
            hi = np.take(c, np.arange(2 * r + 1, c.shape[ax]), axis=ax)
            lo = np.take(c, np.arange(0, c.shape[ax] - 2 * r - 1), axis=ax)
            a = ((hi - lo) / (2 * r + 1)).astype(np.float32)
    return a


def _smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def parchment(src, dst):
    img = bpy.data.images.load(src)
    px = np.empty(N * N * 4, np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(N, N, 4)[::-1]          # Blender stores rows bottom-up
    rgb, A = px[..., :3], px[..., 3]
    rng = np.random.default_rng(SEED)

    # paper: warm cream, blotchy, with fibres and a few tea stains
    blot = _fbm(rng, N, N, (420, 180, 70), (0.5, 0.3, 0.2))
    fib = _blur(rng.random((N, N)).astype(np.float32), 1)
    paper = np.array([0.93, 0.86, 0.71], np.float32) * (0.92 + 0.12 * blot[..., None])
    paper *= (0.985 + 0.03 * (fib[..., None] - 0.5))
    yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
    wob = _noise(rng, N, N, 45)
    for cx, cy, r in ((0.15, 0.82, 0.075), (0.87, 0.16, 0.05)):
        d = np.hypot(xx / N - cx, yy / N - cy) / r * (1 + 0.3 * (wob - 0.5))   # tea stains, not compass circles
        ring = np.exp(-((d - 1) ** 2) / 0.012) * 0.055 + np.exp(-(d ** 2) / 0.45) * 0.03
        paper *= (1 - ring[..., None] * np.array([0.6, 0.85, 1.2], np.float32))

    # the island: lighter, softer colours with the paper's grain showing through
    lum = rgb @ np.array([0.299, 0.587, 0.114], np.float32)
    isl = 1 - (1 - rgb) * 0.72
    g = isl @ np.array([0.299, 0.587, 0.114], np.float32)
    isl = g[..., None] + (isl - g[..., None]) * 0.74
    isl *= np.array([1.03, 1.0, 0.88], np.float32)
    gran = _fbm(rng, N, N, (5, 14), (0.6, 0.4))           # watercolour pigment settling into the grain
    isl *= (0.9 + 0.1 * blot[..., None]) * (0.95 + 0.1 * gran[..., None]) * (0.985 + 0.03 * (fib[..., None] - 0.5))

    # the sky round it: a pale wash, an inked coast and two ripple lines
    soft = _blur(A, 6)
    far = _blur(A, 40)
    bloom = _fbm(rng, N, N, (150, 60), (0.6, 0.4))
    wash = np.clip(far * 2.4, 0, 1) * 0.85 * (0.55 + 0.9 * bloom)
    sky = np.array([0.66, 0.78, 0.86], np.float32)
    out = paper * (1 - wash[..., None]) + paper * sky / 0.9 * wash[..., None]
    ink = np.array([0.29, 0.2, 0.13], np.float32)
    for level, width, strength in ((0.16, 0.035, 0.45), (0.055, 0.02, 0.3)):
        line = np.clip(1 - np.abs(far - level) / width, 0, 1) * (1 - _smooth(0.3, 0.6, soft))
        line *= 0.75 + 0.5 * _noise(rng, N, N, 90)          # the pen lifts a little here and there
        out = out * (1 - line[..., None] * strength) + ink * line[..., None] * strength
    a = _smooth(0.15, 0.85, A)[..., None]
    out = out * (1 - a) + isl * a
    coast = np.clip(1 - np.abs(soft - 0.5) / 0.22, 0, 1)
    out = out * (1 - coast[..., None] * 0.8) + ink * coast[..., None] * 0.8
    # fine ink lines where colours change inside the island (paths, roofs, the plaza)
    gy, gx = np.gradient(_blur(lum, 1))
    edge = np.clip((np.hypot(gx, gy) - 0.02) * 12, 0, 1) * a[..., 0]
    out = out * (1 - edge[..., None] * 0.5) + ink * edge[..., None] * 0.5

    # a deckled edge, darkened like old paper
    m = 26 + 14 * _noise(rng, N, N, 60) + 8 * _noise(rng, N, N, 13)
    d = np.minimum(np.minimum(xx, N - 1 - xx), np.minimum(yy, N - 1 - yy)) - m
    alpha = np.clip(d / 2.5, 0, 1)
    burn = np.exp(-np.clip(d, 0, None) / 55) * 0.35 + np.exp(-np.clip(d, 0, None) / 8) * 0.25
    out *= 1 - burn[..., None] * np.array([0.55, 0.75, 1.0], np.float32)

    res = np.dstack([np.clip(out, 0, 1), alpha])[::-1].astype(np.float32)
    o8 = bpy.data.images.new('MapOut', N, N, alpha=True)
    o8.colorspace_settings.name = 'Non-Color'
    o8.pixels.foreach_set(res.ravel())
    o8.filepath_raw = dst
    o8.file_format = 'PNG'
    o8.save()


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    tmp = os.path.join(HERE, 'out')
    os.makedirs(tmp, exist_ok=True)
    raw, png = os.path.join(tmp, 'map_raw.png'), os.path.join(tmp, 'map.png')
    sc, co = render(raw)
    spots = places(sc, co)
    parchment(raw, png)
    webp = os.path.join(OUT_DIR, 'map.webp')
    subprocess.run(['cwebp', '-quiet', '-q', '78', '-alpha_q', '60', '-m', '6', png, '-o', webp], check=True)
    with open(os.path.join(OUT_DIR, 'places.json'), 'w') as f:
        json.dump({'size': N, 'up_deg': UP_DEG, 'places': spots}, f, indent=1)
        f.write('\n')
    print(f'[map] {webp}: {os.path.getsize(webp) / 1e3:.0f} KB; places: {", ".join(spots)}')


main()
