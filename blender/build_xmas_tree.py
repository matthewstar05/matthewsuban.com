"""Build the living room's Christmas tree (task 56) for the /cottage/ page.

  blender -b --factory-startup -P blender/build_xmas_tree.py -- [--audit] [--samples 128]
  (or `npm run tree`)

Outputs (meshopt): src/assets/cottage/tree.glb (LOD0, the high tier) and tree_lod1.glb (medium and low), each with
  Tree_Foliage   trunk, branches, needles, the bulbs' wires, the beaded garland, bows and wooden stars
  Tree_Baubles   the glass baubles, their caps and hooks
  Tree_Star      the star on top
  Tree_Data      an empty whose extras carry the bulbs (three coords: position, then the way each points), the
                 palette and where the star is

Every vertex's colour has its light baked in. Cycles bakes a soft sky from above and the shade of the tree's own boughs
into the vertex colours, so the inside is dark and the tips bright without a light map. The colours are stored
sRGB-encoded (eight bits keep the dark greens that way); the page decodes them. UV0 holds each vertex's two
nearest bulbs as (index + 0.5) / 256, and UV1 how strongly each lights it, so the page can tint the needles with their
bulbs' twinkle.

--audit builds LOD0's parts as separate objects (needles, wood, wire, beads, bows, wooden stars, baubles, the bulbs as
the page draws them, the star) and lists any two that cross.
"""
import argparse
import importlib
import os
import subprocess
import sys
import time

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import lib.util as U  # noqa: E402
import lib.xmas_tree as XT  # noqa: E402

for m in (U, XT):
    importlib.reload(m)

ROOT = os.path.dirname(HERE)
OUT = os.path.join(HERE, 'out')
ASSETS = os.path.join(ROOT, 'src', 'assets', 'cottage')
os.makedirs(OUT, exist_ok=True)
BUDGET = {0: 28000, 1: 12000}


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--audit', action='store_true')
    p.add_argument('--samples', type=int, default=128)
    return p.parse_args(argv)


def reset():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras, bpy.data.worlds):
        for d in list(coll):
            coll.remove(d)


def build(pl, lod, coll):
    """One LOD's three meshes, with the needles thinned to fit its budget."""
    trial = XT.parts(pl, lod, 1000)
    other = trial['foliage'].tris - trial['needles'].tris + trial['baubles'].tris + trial['star'].tris
    pp = XT.parts(pl, lod, BUDGET[lod] - other)
    total = pp['foliage'].tris + pp['baubles'].tris + pp['star'].tris
    print(f'[tree] LOD{lod}: {total} tris (needles {pp["needles"].tris}, wood {pp["wood"].tris}, '
          f'baubles {pp["baubles"].tris}, beads {pp["beads"].tris}, wire {pp["wire"].tris}, bows {pp["bows"].tris}, '
          f'stars {pp["wstars"].tris}, top {pp["star"].tris})')
    obs = [XT.to_object(pp['foliage'], f'Tree_Foliage_LOD{lod}', coll),
           XT.to_object(pp['baubles'], f'Tree_Baubles_LOD{lod}', coll),
           XT.to_object(pp['star'], f'Tree_Star_LOD{lod}', coll)]
    return obs, pp


# ---------------------------------------------------------------------------------------------------- the bake

def bake_scene():
    """A soft sky (bright overhead, dim toward the floor) and a floor: what the vertex bake sees."""
    sc = bpy.context.scene
    w = bpy.data.worlds.new('Sky')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputWorld')
    bg = nt.nodes.new('ShaderNodeBackground')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['From Min'].default_value = -0.4
    mr.inputs['From Max'].default_value = 1.0
    mr.inputs['To Min'].default_value = 0.15
    mr.inputs['To Max'].default_value = 1.3
    nt.links.new(tc.outputs['Generated'], sep.inputs[0])
    nt.links.new(sep.outputs['Z'], mr.inputs['Value'])
    nt.links.new(mr.outputs['Result'], bg.inputs['Strength'])
    bg.inputs['Color'].default_value = (1, 1, 1, 1)
    nt.links.new(bg.outputs[0], out.inputs['Surface'])
    m = bpy.data.materials.new('M_Bake')
    m.use_nodes = True
    bsdf = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    bsdf.inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1)
    bsdf.inputs['Roughness'].default_value = 1.0
    me = bpy.data.meshes.new('BakeFloor')
    s = 4.0
    me.from_pydata([(XT.BASE.x - s, XT.BASE.y - s, 0), (XT.BASE.x + s, XT.BASE.y - s, 0),
                    (XT.BASE.x + s, XT.BASE.y + s, 0), (XT.BASE.x - s, XT.BASE.y + s, 0)], [], [(0, 1, 2, 3)])
    me.materials.append(m)
    floor = bpy.data.objects.new('BakeFloor', me)
    sc.collection.objects.link(floor)
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    return m, floor


def bake_vertex_light(objs, mat, samples):
    sc = bpy.context.scene
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    for o in objs:
        o.data.materials.clear()
        o.data.materials.append(mat)
        a = o.data.color_attributes.new('Bake', 'FLOAT_COLOR', 'POINT')
        o.data.color_attributes.active_color = a
    for o in bpy.data.objects:
        o.select_set(o in objs)
    bpy.context.view_layer.objects.active = objs[0]
    ctx = dict(object=objs[0], active_object=objs[0], selected_objects=objs, selected_editable_objects=objs)
    t0 = time.time()
    with bpy.context.temp_override(**ctx):
        r = bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS',
                                use_clear=True)
    assert r == {'FINISHED'}, r
    print(f'[tree] vertex bake: {time.time() - t0:.1f}s at {samples}spp')
    for o in objs:
        me = o.data
        n = len(me.vertices)
        light = np.empty(n * 4, np.float32)
        me.color_attributes['Bake'].data.foreach_get('color', light)
        light = light.reshape(-1, 4)[:, :3].mean(1)
        col = np.empty(n * 4, np.float32)
        me.color_attributes['Col'].data.foreach_get('color', col)
        col = col.reshape(-1, 4)
        p = np.percentile(light, [5, 50, 95])
        print(f'[tree] {o.name}: sky+shade p5 {p[0]:.3f} p50 {p[1]:.3f} p95 {p[2]:.3f}')
        # deep in the tree a little light still gets through (needles aren't solid); the outside keeps its colour
        # a deep inside and bright outer sprays: a little steeper than the light itself
        f = np.clip(0.05 + 1.08 * np.power(np.clip(light, 0, None) / 0.95, 1.3), 0.0, 1.06)
        # stored sRGB-encoded: eight bits a channel keep the dark greens' hue that way (linear eight bits would crush
        # the inside of the tree to a few steps); the page decodes them
        col[:, :3] = np.power(np.clip(col[:, :3] * f[:, None], 0, 1), 1 / 2.2)
        me.color_attributes['Col'].data.foreach_set('color', col.ravel())
        me.color_attributes.remove(me.color_attributes['Bake'])
        me.color_attributes.active_color = me.color_attributes['Col']
        me.materials.clear()


# ---------------------------------------------------------------------------------------------------- for the page

def bulb_glass(b):
    return b['p'] + b['d'] * (XT.BULB_LEN * 0.55)


def bulb_uvs(objs, pl, reach):
    """UV0 = each vertex's two nearest bulbs, UV1 = how strongly each lights it (falling off over `reach` metres)."""
    centres = np.array([tuple(bulb_glass(b)) for b in pl['bulbs']])
    for o in objs:
        me = o.data
        n = len(me.vertices)
        co = np.empty(n * 3, np.float32)
        me.vertices.foreach_get('co', co)
        co = co.reshape(-1, 3)
        ia = np.zeros(n, int)
        ib = np.zeros(n, int)
        wa = np.zeros(n)
        wb = np.zeros(n)
        for s in range(0, n, 4096):
            d = np.linalg.norm(co[s:s + 4096, None, :] - centres[None, :, :], axis=2)
            order = np.argsort(d, axis=1)[:, :2]
            ia[s:s + 4096], ib[s:s + 4096] = order[:, 0], order[:, 1]
            da = np.take_along_axis(d, order, axis=1)
            w = np.clip(1 - da / reach, 0, 1) ** 2
            wa[s:s + 4096], wb[s:s + 4096] = w[:, 0], w[:, 1]
        loops = np.empty(len(me.loops), np.int64)
        me.loops.foreach_get('vertex_index', loops)
        for name, a, b in (('Bulbs', (ia + 0.5) / 256, (ib + 0.5) / 256), ('BulbLight', wa, wb)):
            uv = me.uv_layers.new(name=name)
            # (the glTF exporter flips v to glTF's top-left origin: flip it first, so the page reads the values as is)
            uv.data.foreach_set('uv', np.stack([a[loops], 1 - b[loops]], 1).astype(np.float32).ravel())
        me.uv_layers.active_index = 0


def data_empty(pl, coll):
    ob = bpy.data.objects.new('Tree_Data', None)
    coll.objects.link(ob)
    flat = []
    for b in pl['bulbs']:
        flat += XT.three(b['p']) + XT.three(b['d'])
    ob['bulbs'] = flat
    ob['strings'] = XT.STRINGS
    ob['perString'] = XT.PER_STRING
    ob['palette'] = ','.join(XT.PALETTE)
    ob['star'] = XT.three(Vector((XT.BASE.x, XT.BASE.y, XT.STAR_Z)))
    ob['base'] = XT.three(XT.BASE)
    ob['reach'] = XT.R0 + 0.06
    ob['height'] = XT.STAR_Z + 0.1
    ob['bulbLength'] = XT.BULB_LEN
    ob['bulbRadius'] = XT.BULB_RAD
    return ob


def export(objs, name):
    raw = os.path.join(OUT, f'{name}_raw.glb')
    for o in bpy.data.objects:
        o.select_set(o in objs)
    kw = dict(filepath=raw, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='NONE',
              export_extras=True, export_cameras=False, export_lights=False, export_animations=False)
    props = bpy.ops.export_scene.gltf.get_rna_type().properties
    if 'export_vertex_color' in props:
        kw['export_vertex_color'] = 'ACTIVE'
    if 'export_all_vertex_colors' in props:
        kw['export_all_vertex_colors'] = False
    if 'export_active_vertex_color_when_no_material' in props:
        kw['export_active_vertex_color_when_no_material'] = True
    r = bpy.ops.export_scene.gltf(**kw)
    assert r == {'FINISHED'}, r
    glb = os.path.join(ASSETS, f'{name}.glb')
    subprocess.run(['npx', 'gltf-transform', 'meshopt', raw, glb, '--level', 'high', '--quantize-position', '16',
                    '--quantize-texcoord', '14', '--quantize-normal', '8'], check=True, cwd=ROOT)
    print(f'[tree] {glb}: {os.path.getsize(glb) / 1e6:.2f} MB')


# ---------------------------------------------------------------------------------------------------- audit

def audit(pl, coll):
    pp = XT.parts(pl, 0, 17000)
    objs = {}
    for k in ('needles', 'wood', 'wire', 'beads', 'wstars', 'bows', 'baubles', 'star'):
        if pp[k].count:
            objs[k] = XT.to_object(pp[k], f'Audit_{k}', coll)
    bulbs = XT.Acc()
    for b in pl['bulbs']:
        bulbs.add(*XT.sphere(tuple(bulb_glass(b)), XT.BULB_RAD, 8, 6, (1, 1, 1, 1)))      # the glass
        bulbs.add(*XT.sphere(tuple(b['p'] + b['d'] * 0.0065), 0.0055, 6, 4, (0, 0, 0, 1)))  # its socket, on the wire
    objs['bulbs'] = XT.to_object(bulbs, 'Audit_bulbs', coll)
    trees = {}
    for k, o in objs.items():
        me = o.data
        trees[k] = BVHTree.FromPolygons([v.co.copy() for v in me.vertices], [tuple(p.vertices) for p in me.polygons])
    keys = list(objs)
    bad = 0
    for i, a in enumerate(keys):
        for b in keys[i + 1:]:
            hits = trees[a].overlap(trees[b])
            if hits:
                bad += len(hits)
                pa = objs[a].data.polygons[hits[0][0]].center
                print(f'[tree audit] {a} x {b}: {len(hits)} crossing pairs, e.g. at ({pa.x:.3f}, {pa.y:.3f}, {pa.z:.3f})')
    print(f'[tree audit] {bad} crossing pairs in all')


def main():
    a = args()
    t0 = time.time()
    reset()
    coll = bpy.context.scene.collection
    pl = XT.plan()
    print(f'[tree] plan: {len(pl["branches"])} branches, {len(pl["bulbs"])} bulbs, {len(pl["baubles"])} baubles, '
          f'{len(pl["beads"])} beads, {len(pl["bows"])} bows, {len(pl["stars"])} wooden stars ({time.time() - t0:.1f}s)')
    if a.audit:
        audit(pl, coll)
        return
    mat, floor = bake_scene()
    lods = {}
    for lod in (0, 1):
        objs, _ = build(pl, lod, coll)
        lods[lod] = objs
    for lod, objs in lods.items():
        for other, oo in lods.items():
            for o in oo:
                o.hide_render = other != lod
        bake_vertex_light(objs, mat, a.samples)
    for lod, objs in lods.items():
        bulb_uvs(objs[:1], pl, 0.32)
        bulb_uvs(objs[1:2], pl, 0.6)
    data = data_empty(pl, coll)
    bpy.data.objects.remove(floor, do_unlink=True)
    for lod, objs in lods.items():
        for o in objs:
            o.hide_render = False
        export(objs + [data], 'tree' if lod == 0 else 'tree_lod1')
    print(f'[tree] done in {time.time() - t0:.1f}s')


if __name__ == '__main__':
    main()
