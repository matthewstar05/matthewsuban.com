"""Generate the floating island, bake its day + night lighting, and export it for the web.

  blender -b --factory-startup -P blender/build_island.py -- [--stage preview|bake|all]
          [--res 4096] [--samples 160] [--no-props]

Outputs: blender/island.blend, blender/out/*.png (bakes, previews), blender/out/island_raw.glb,
         src/assets/island/lightmap_{day,night}{,_2k}.webp, src/assets/island/island-meta.json
         (then `npm run optimize` writes src/assets/island/island.glb, and `npm run map` re-exports what the island
         map draws, src/assets/map/drawing.json, from the layout: run it whenever the layout changes)
"""
import argparse
import json
import subprocess
import importlib
import math
import os
import sys
import time

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import lib.layout as L  # noqa: E402
import lib.util as U  # noqa: E402
import lib.terrain as T  # noqa: E402
import lib.props as P  # noqa: E402
import lib.bake as B  # noqa: E402
import lib.export as X  # noqa: E402
import lib.denoise as D  # noqa: E402

for m in (L, U, T, P, B, X):
    importlib.reload(m)

ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
os.makedirs(OUT, exist_ok=True)


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--stage', default='all', choices=['preview', 'bake', 'all'])
    p.add_argument('--res', type=int, default=4096)
    p.add_argument('--samples', type=int, default=160)
    p.add_argument('--no-props', action='store_true')
    return p.parse_args(argv)


def reset():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.images, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            coll.remove(d)
    for c in list(bpy.data.collections):
        bpy.data.collections.remove(c)


def overview_camera(name='Cam_Overview', loc=(36, -36, 22), target=(0, 0, -1.5), lens=32):
    cam = bpy.data.cameras.new(name)
    cam.lens = lens
    cam.clip_end = 600
    ob = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = Vector(target) - Vector(loc)
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob


def preview_lights():
    sc = bpy.context.scene
    world = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    sc.world = world
    nt = world.node_tree
    bg = next(n for n in nt.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = U.srgb('#9cc3e6')
    bg.inputs['Strength'].default_value = 0.9
    sun = bpy.data.lights.new('PreviewSun', 'SUN')
    sun.energy = 4.0
    sun.color = (1.0, 0.86, 0.68)
    sun.angle = math.radians(4)
    ob = bpy.data.objects.new('PreviewSun', sun)
    sc.collection.objects.link(ob)
    ob.rotation_euler = (-Vector(L.SUN_DIR)).to_track_quat('-Z', 'Y').to_euler()
    return [ob]


def render_preview(path, engine='BLENDER_EEVEE', res=(1440, 900)):
    sc = bpy.context.scene
    sc.render.engine = engine
    sc.render.resolution_x, sc.render.resolution_y = res
    sc.render.resolution_percentage = 100
    sc.render.filepath = path
    sc.render.image_settings.file_format = 'PNG'
    try:
        sc.view_settings.view_transform = 'AgX'
    except TypeError:
        pass
    bpy.ops.render.render(write_still=True)


def main():
    a = args()
    t0 = time.time()
    reset()
    U.make_materials()
    world_c = U.collection('Island')
    water_c = U.collection('Water')
    proxy_c = U.collection('Proxies')
    T.build_main(world_c)
    T.build_water(water_c)
    print(f'[island] terrain built in {time.time() - t0:.1f}s')
    if not a.no_props:
        P.build_all(world_c, proxy_c)
        print(f'[island] props built in {time.time() - t0:.1f}s')
    tris = sum(sum(len(p.vertices) - 2 for p in o.data.polygons) for o in bpy.data.objects if o.type == 'MESH'
               and o.users_collection[0].name != 'Proxies')
    print(f'[island] {len([o for o in bpy.data.objects if o.type == "MESH"])} meshes, {tris} tris')

    if a.stage == 'preview':
        overview_camera()
        lights = preview_lights()
        render_preview(os.path.join(OUT, 'preview.png'))
        for ob in lights:
            bpy.data.objects.remove(ob, do_unlink=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'island.blend'))
        print(f'[island] preview done in {time.time() - t0:.1f}s')
        return

    # ---- bake + export
    objs = B.baked_objects()
    B.make_atlas_uvs(objs)
    print(f'[island] atlas UVs for {len(objs)} objects in {time.time() - t0:.1f}s')
    pngs = B.bake(objs, a.res, a.samples, OUT)
    os.makedirs(X.ASSET_DIR, exist_ok=True)
    for kind, png in pngs.items():
        td = time.time()
        D.denoise_png(png)   # OIDN: bakes at 128 spp are grainy, especially lantern light at night
        print(f'[island] denoised {kind} in {time.time() - td:.1f}s')
        webp = os.path.join(X.ASSET_DIR, f'lightmap_{kind}.webp')
        # quality 86: on screen it can't be told from 88 (and is as close to the PNG), and it's 0.4 MB lighter over both
        # maps, which is what pays for the chess corner within the first-load budget (roadmap/25-chess-board.md)
        subprocess.run(['cwebp', '-quiet', '-q', '86', '-m', '6', png, '-o', webp], check=True)
        # and at 2048² for the low tier (phones): a quarter of the GPU memory, half the download (roadmap/34-performance.md)
        small = webp.replace('.webp', '_2k.webp')
        subprocess.run(['cwebp', '-quiet', '-q', '86', '-m', '6', '-resize', '2048', '2048', png, '-o', small], check=True)
        print(f'[island] {webp}: {os.path.getsize(webp) / 1e6:.2f} MB, 2048²: {os.path.getsize(small) / 1e6:.2f} MB')
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'island.blend'))
    size = X.export(os.path.join(OUT, 'island_raw.glb'), os.path.join(X.ASSET_DIR, 'island-meta.json'),
                    {'res': a.res, 'samples': a.samples})
    print(f'[island] exported glb {size / 1e6:.2f} MB; total {time.time() - t0:.1f}s')


main()
