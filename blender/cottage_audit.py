"""Audit the cottage's geometry for z-fighting and clipping in the parts that changed (task 55; task 51's checks, kept).

  npm run cottage:audit -- --box 4.4,0,0,7.4,1.6,2.6 --box 6.4,0,0,7.4,4.6,0.3
  (blender -b --factory-startup -P blender/cottage_audit.py -- --box x0,y0,z0,x1,y1,z1 [--box ...] [--gap 0.0025])

Builds the room fresh (no bake, nothing saved) and looks only at faces with their centre inside one of the boxes
(Blender coordinates, metres). Two checks:

  coplanar        a face lying on another face that points the same way, closer than --gap (2.5 mm): the pair
                  z-fights. Faces of the same object that share a corner are left out (a mesh's own neighbours).
  interpenetrate  a triangle of one object crossing a triangle of another. Parts of one object overlapping each other
                  are left out: the builders weld boxes into one mesh and their joints are hidden by design.

Prints every hit grouped by object pair with an example position, then a one-line summary. Some hits are fine on
purpose (a rug's underside on the floor, a book's back against its shelf): read them, don't chase a zero.
"""
import argparse
import os
import sys
from collections import defaultdict

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import build_cottage as B  # noqa: E402  (importing doesn't build)


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--box', action='append', required=True, help='x0,y0,z0,x1,y1,z1 in Blender metres')
    p.add_argument('--gap', type=float, default=0.0025)
    return p.parse_args(argv)


def boxes_of(specs):
    out = []
    for s in specs:
        v = [float(t) for t in s.split(',')]
        assert len(v) == 6, f'--box needs six numbers: {s}'
        out.append((Vector((min(v[0], v[3]), min(v[1], v[4]), min(v[2], v[5]))),
                    Vector((max(v[0], v[3]), max(v[1], v[4]), max(v[2], v[5])))))
    return out


def inside(p, boxes):
    return any(a.x <= p.x <= b.x and a.y <= p.y <= b.y and a.z <= p.z <= b.z for a, b in boxes)


def world_meshes():
    """Every visible mesh of the room in world space: (name, bmesh, bvh)."""
    dg = bpy.context.evaluated_depsgraph_get()
    out = []
    for o in bpy.data.objects:
        if o.type != 'MESH' or o.name.startswith('Proxy') or not o.users_collection:
            continue
        if o.users_collection[0].name not in ('Room', 'Windows'):
            continue
        bm = bmesh.new()
        bm.from_object(o, dg)
        bm.transform(o.matrix_world)
        bm.faces.ensure_lookup_table()
        bm.verts.ensure_lookup_table()
        out.append((o.name, bm, BVHTree.FromBMesh(bm)))
    return out


def bounds(bm):
    lo = Vector((1e9, 1e9, 1e9))
    hi = -lo
    for v in bm.verts:
        lo = Vector(map(min, lo, v.co))
        hi = Vector(map(max, hi, v.co))
    return lo, hi


def near(a, b, pad):
    return all(a[0][k] - pad <= b[1][k] and b[0][k] - pad <= a[1][k] for k in range(3))


def main():
    a = args()
    boxes = boxes_of(a.box)
    B.reset()
    B.make_materials()
    room, wins, proxies = B.U.collection('Room'), B.U.collection('Windows'), B.U.collection('Proxies')
    B.C.build_room(room, proxies, wins)
    B.XT.skirt_and_presents(room)      # the tree's skirt and presents are part of the room since task 56
    meshes = world_meshes()
    box_all = (Vector([min(c) for c in zip(*[b[0] for b in boxes])]), Vector([max(c) for c in zip(*[b[1] for b in boxes])]))
    bnd = {n: bounds(bm) for n, bm, _ in meshes}
    # only objects reaching into a box take part
    meshes = [m for m in meshes if near(bnd[m[0]], box_all, 0.01)]
    print(f'[audit] {len(meshes)} objects reach the boxes: {", ".join(m[0] for m in meshes)}')

    # ---- coplanar: a face's centre (and its corners pulled in a little) lying on a same-facing face nearby
    coplanar = defaultdict(list)
    for na, bma, _ in meshes:
        for f in bma.faces:
            c = f.calc_center_median()
            if f.calc_area() < 1e-7 or not inside(c, boxes):
                continue
            probes = [c] + [c.lerp(v.co, 0.7) for v in f.verts]
            mine = {v.index for v in f.verts}
            for nb, bmb, tb in meshes:
                if not near(bnd[nb], (c - Vector((0.05,) * 3), c + Vector((0.05,) * 3)), 0.0):
                    continue
                hit = None
                for p in probes:
                    for loc, nrm, idx, dist in tb.find_nearest_range(p, a.gap):
                        if nb == na and (idx == f.index or mine & {v.index for v in bmb.faces[idx].verts}):
                            continue
                        g = bmb.faces[idx]
                        if g.normal.dot(f.normal) > 0.995 and abs((p - g.calc_center_median()).dot(g.normal)) < a.gap:
                            hit = (idx, p)
                            break
                    if hit:
                        break
                if hit:
                    coplanar[(na, nb)].append((nb, hit[0], f.index, tuple(round(t, 3) for t in hit[1])))

    # ---- interpenetration: triangles of two different objects crossing
    clips = defaultdict(list)
    for i, (na, bma, ta) in enumerate(meshes):
        for nb, bmb, tb in meshes[i + 1:]:
            if not near(bnd[na], bnd[nb], 0.0):
                continue
            for ia, ib in ta.overlap(tb):
                ca, cb = bma.faces[ia].calc_center_median(), bmb.faces[ib].calc_center_median()
                if inside(ca, boxes) or inside(cb, boxes):
                    clips[(na, nb)].append(tuple(round(t, 3) for t in ca))

    n_co = sum(len(v) for v in coplanar.values())
    n_cl = sum(len(v) for v in clips.values())
    print(f'[audit] coplanar (same-facing, under {a.gap * 1000:.1f} mm): {n_co} faces')
    for (na, nb), hits in sorted(coplanar.items(), key=lambda kv: -len(kv[1])):
        print(f'  {na} on {nb}: {len(hits)} faces, e.g. at {hits[0][3]}')
    print(f'[audit] interpenetrating triangle pairs between objects: {n_cl}')
    for (na, nb), hits in sorted(clips.items(), key=lambda kv: -len(kv[1])):
        print(f'  {na} x {nb}: {len(hits)} pairs, e.g. at {hits[0]}')
    print(f'[audit] summary: {n_co} coplanar faces, {n_cl} crossing triangle pairs in {len(boxes)} boxes')
    for _, bm, _ in meshes:
        bm.free()


main()
