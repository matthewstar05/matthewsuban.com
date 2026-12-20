"""Hand-scripted props: chunky, slightly wonky, cozy. All coordinates in metres, Z up.

Naming contract with the web app (src/world/Island.ts):
  meshes with custom prop `hotspot`  -> clickable section (about/projects/contact/creative/...), or a
                                        clickable thing of its own (windmill, guitar, viola)
  meshes with custom prop `glow`     -> emissive parts, brightened at night for bloom
  meshes with custom prop `sway`     -> swing gently from their origin (hanging things)
  meshes with custom prop `spin`     -> rotate around their local X axis (windmill sails)
                                        with `spin_by: 'music'` only while music plays (music box)
  meshes with custom prop `group`    -> a hotspot that is part of a bigger one: it lights up with it, and is its
                                        own thing only at that one's view (the journal, `writing`, in `studio`)
  meshes with custom prop `outside_only` -> ignored as a hotspot (no pick, no hover glow) while at that view id
                                        (the wind chime opens `studio` from afar, not inside `studio`)
  empties  Canopy_*  Bush_*          -> real-time foliage clumps (scale = radius)
  empty    Wishing_Crown             -> canopy vine, leaf and light-string paths (Three.js axes)
  empties  Lantern_*                 -> night glow sprites + fireflies
  empties  Smoke_*                   -> chimney smoke emitters
  empties  Slot_*                    -> where the app attaches things (photos, the CRTs; Slot_chess: the board;
                                        Slot_selene: the swing's nest)
  empties  View_<id> / Look_<id>     -> camera position / target for each section
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from . import layout as L
from . import terrain as T
from . import util as U
from .cottage_details import SAGE, TIMBER, chimney, entry_details, planter, ridge, roof_plane
from .grove_details import film_details, garland_tie, photo_details, root_details
from .workshop_details import add_windmill_details, add_windmill_sail_details, add_workshop_details
from .nook_details import arcade_details, mailbox_details, studio_details
from .chess import HEADING as CHESS_HEADING, chess_table
from .fairy_lights import build as build_fairy_lights
from .swing import ANCHORS as SWING_ANCHORS, grove_swing
from .wishing_crown import add_crown
from .signpost import signpost
from .music_corner import guitar, music_box, viola
from .arcade import cabinet, stool
from .workshop_interior import computer, interior
from .lamps import IRON, LANTERN_TOP, lamp_post, pane_lantern, replay
from .util import PAL, Builder, empty, mix, srgb

RNG = random.Random(5)
R = math.radians
PROXY_C = None


def H(x, y):
    return T.height(x, y)


def frame(x, y, deg, z=None, dz=0.0):
    z = H(x, y) if z is None else z
    return Matrix.Translation((x, y, z + dz)) @ Matrix.Rotation(R(deg), 4, 'Z')


def heading(deg):
    return Vector((math.cos(R(deg)), math.sin(R(deg)), 0.0))


def proxy_sphere(coll, loc, rad):
    """Bake-only shadow caster standing in for a real-time canopy."""
    b = Builder()
    b.ico(loc, rad, PAL['grass_deep'], 'M_Proxy', sub=2, noise_amt=0.12, jit=0)
    # open the underside: the shell still shades the ground from the low sun, but the branches inside
    # get bounce light from below instead of baking pitch black
    cut = [f for f in b.bm.faces if f.calc_center_median().z - loc[2] < -0.4 * rad]
    bmesh.ops.delete(b.bm, geom=cut, context='FACES')
    ob = b.build(f'Proxy_{len(PROXY_C.objects)}', PROXY_C)
    return ob


def view(coll, sid, cam, look):
    empty(f'View_{sid}', coll, cam)
    empty(f'Look_{sid}', coll, look)


# ====================================================================== cottage (About)

def _face_frame(M, axis, sign, offset):
    """Frame for a wall face: (u along the wall, v up, w out of the wall). axis 'x' or 'y'."""
    if axis == 'x':
        F = Matrix(((0, 0, sign, sign * offset), (sign, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
    else:
        F = Matrix(((-sign, 0, 0, 0), (0, 0, sign, sign * offset), (0, 1, 0, 0), (0, 0, 0, 1)))
    return M @ F


def _arch(w, spring, r, seg=10):
    pts = [(-w / 2, 0.0), (w / 2, 0.0), (w / 2, spring)]
    for k in range(1, seg):
        a = math.pi * k / seg
        pts.append((math.cos(a) * r, spring + math.sin(a) * r))
    pts.append((-w / 2, spring))
    return pts


def _window(b, g, F, u, v, w=0.8, h=0.9, shutters=True, box=False):
    """Rectangular window on a wall frame F, centred at (u, v): recessed glass, frame, mullions, sill."""
    T = Matrix.Translation((u, v, 0))
    glass_w, glass_h = w / 2 - 0.008, h / 2 - 0.008
    g.extrude([(-glass_w, -glass_h), (glass_w, -glass_h), (glass_w, glass_h), (-glass_w, glass_h)], 0.03, PAL['glow_window'], 'M_Glow',
              frame=F @ T @ Matrix.Translation((0, 0, -0.02)), jit=0)
    t = 0.09
    # Rails cover the ends of the uprights without laying one front face over another.
    frame_w, stile_h = (w + t) / 2, (h - t) / 2
    for sign in (-1, 1):
        b.beam((-frame_w, sign * h / 2, 0.04), (frame_w, sign * h / 2, 0.04),
               t, 0.1, PAL['wood_dark'], mtx=F @ T)
        b.beam((sign * w / 2, -stile_h, 0.04), (sign * w / 2, stile_h, 0.04),
               t, 0.1, PAL['wood_dark'], mtx=F @ T)
    b.beam((0, -h / 2, 0.05), (0, h / 2, 0.05), 0.05, 0.05, PAL['wood_dark'], mtx=F @ T, up=(0, 0, 1))
    b.beam((-w / 2, 0, 0.058), (w / 2, 0, 0.058), 0.05, 0.05, PAL['wood_dark'], mtx=F @ T, up=(0, 0, 1))
    b.box((0, -h / 2 - 0.06, 0.1), (w + 0.3, 0.07, 0.2), PAL['wood'], 'M_Wood', mtx=F @ T)
    if shutters:
        for sx in (-1, 1):
            b.box((sx * (w / 2 + 0.25), 0, 0.05), (0.4, h + 0.06, 0.05), PAL['teal'], 'M_Wood', bevel=0.012, mtx=F @ T)
            for k in (-1, 1):
                b.box((sx * (w / 2 + 0.25), k * h * 0.22, 0.085), (0.32, 0.05, 0.03), mix(PAL['teal'], PAL['white'], 0.25),
                      'M_Wood', jit=0, mtx=F @ T)
    if box:
        planter(b, F @ T, 0, -h / 2 - 0.18, w + 0.2, seed=152)


def cottage(coll):
    x, y, _, face = L.COTTAGE
    M = frame(x, y, face, dz=-0.12)
    b, g = Builder(), Builder()
    D, W, HW = 3.6, 4.6, 2.6          # depth (front axis X), width (Y), wall height
    zb = 0.5
    zt, zr = zb + HW, zb + HW + 2.3
    # ---- foundation: a ring of individual stones, sunk into the ground
    b.box((0, 0, 0.2), (D + 0.06, W + 0.06, 0.62), PAL['stone_dark'], 'M_Stone', mtx=M)
    per = [((-D / 2 - 0.1, -W / 2 - 0.1), (D / 2 + 0.1, -W / 2 - 0.1)), ((D / 2 + 0.1, -W / 2 - 0.1), (D / 2 + 0.1, W / 2 + 0.1)),
           ((D / 2 + 0.1, W / 2 + 0.1), (-D / 2 - 0.1, W / 2 + 0.1)), ((-D / 2 - 0.1, W / 2 + 0.1), (-D / 2 - 0.1, -W / 2 - 0.1))]
    for a, c in per:
        a, c = Vector(a), Vector(c)
        n = int((c - a).length / 0.48)
        recess = 0.007 if abs(a.x - c.x) < 0.001 else 0
        for k in range(n):
            t = (k + 0.5) / n
            q = a.lerp(c, t)
            ang = math.atan2(c.y - a.y, c.x - a.x)
            hh = RNG.uniform(0.42, 0.58)
            b.box((q.x, q.y, hh / 2 - 0.05 - recess), ((c - a).length / n * 0.94, 0.3, hh),
                  mix(PAL['stone'], PAL['stone_dark'], RNG.random() * 0.6), 'M_Stone', rot=ang, bevel=0.05, jit=0.06, mtx=M)
    # ---- plaster walls (front 0.36 m leaves a clean arched recess behind the door for task 40)
    du, dw, front_d, seg = 0.95, 1.0, 0.36, 10
    b.box((-front_d / 2, 0, zb + HW / 2), (D - front_d, W, HW), PAL['plaster'], 'M_CottagePlaster', bevel=0.0, jit=0.0, mtx=M)
    Ff_wall = _face_frame(M, 'x', 1, D / 2) @ Matrix.Translation((0, 0, -front_d))
    # Tuck the plaster arch reveal 6 mm behind the wood jamb frame & sink bottom 5 mm into the foundation so no coplanar seam triggers z-fighting
    uL, uR, u0, u1, r, yc = -W / 2, W / 2, du - dw / 2 - 0.006, du + dw / 2 + 0.006, dw / 2 + 0.006, zb + 1.5
    zb_w = zb + 0.005
    arch_pts = [(du - math.cos(math.pi * k / seg) * r, yc + math.sin(math.pi * k / seg) * r) for k in range(seg + 1)]
    top_pts = [(u0 + (u1 - u0) * (k / seg), zt) for k in range(seg + 1)]
    wall_quads = [
        [(uL, zb_w), (u0, zb_w), (u0, yc), (uL, yc)],
        [(uL, yc), (u0, yc), (u0, zt), (uL, zt)],
        [(u1, zb_w), (uR, zb_w), (uR, yc), (u1, yc)],
        [(u1, yc), (uR, yc), (uR, zt), (u1, zt)],
        *[([arch_pts[k], arch_pts[k + 1], top_pts[k + 1], top_pts[k]]) for k in range(seg)],
    ]
    wm = {}
    for wv in (0.0, front_d):
        for quad in wall_quads:
            for uv in quad:
                key = (round(uv[0], 5), round(uv[1], 5), wv)
                if key not in wm:
                    wm[key] = b.bm.verts.new(Ff_wall @ Vector((uv[0], uv[1], wv)))
    wfaces = []
    for quad in wall_quads:
        vf = [wm[(round(u, 5), round(v, 5), front_d)] for u, v in quad]
        vb = [wm[(round(u, 5), round(v, 5), 0.0)] for u, v in reversed(quad)]
        wfaces.extend((b.bm.faces.new(vf), b.bm.faces.new(vb)))
    # cap perimeter + arched doorway reveal (no internal seam faces)
    perim = (
        [(uL, zb_w), (u0, zb_w), (u0, yc)]
        + arch_pts[1:-1]
        + [(u1, yc), (u1, zb_w), (uR, zb_w), (uR, yc), (uR, zt), *reversed(top_pts), (uL, zt), (uL, yc)]
    )
    for k in range(len(perim)):
        p0, p1 = perim[k], perim[(k + 1) % len(perim)]
        k0 = (round(p0[0], 5), round(p0[1], 5))
        k1 = (round(p1[0], 5), round(p1[1], 5))
        wfaces.append(b.bm.faces.new((wm[(k0[0], k0[1], 0.0)], wm[(k1[0], k1[1], 0.0)],
                                      wm[(k1[0], k1[1], front_d)], wm[(k0[0], k0[1], front_d)])))
    b.paint(wfaces, PAL['plaster'], 'M_CottagePlaster', 0.0)
    # doorway warm threshold (step lip) and glowing back panel revealed when the door opens (overlap 8 mm behind threshold so zero seam/crack appears)
    b.box((D / 2 - 0.16, du, zb + 0.029), (0.32, dw + 0.04, 0.058), PAL['wood'], 'M_Wood', jit=0.0, mtx=M)
    g.extrude(_arch(dw - 0.02, 1.45, dw / 2 - 0.01), 0.02, PAL['glow_window'], 'M_Glow',
              frame=_face_frame(M, 'x', 1, D / 2) @ Matrix.Translation((du, zb + 0.050, -0.345)), jit=0)
    # ---- half-timbering (beams sit 2-7 cm proud of the wall)
    tw, td = 0.14, 0.1
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((sx * (D / 2 - 0.03), sy * (W / 2 - 0.03), zb + HW / 2), (0.22, 0.22, HW + 0.04),
                  PAL['wood_dark'], 'M_Wood', bevel=0.02, mtx=M)
    for axis, sign, off, half in (('x', 1, D / 2, W / 2), ('x', -1, D / 2, W / 2), ('y', 1, W / 2, D / 2), ('y', -1, W / 2, D / 2)):
        F = _face_frame(M, axis, sign, off)
        # Keep the front fascia below the door leaf's bottom edge and threshold.
        sill_z = zb + (0.08 - 0.093 if axis == 'x' and sign > 0 else 0.08)
        b.beam((-half, sill_z, 0.02), (half, sill_z, 0.02), tw, td, PAL['wood_dark'], mtx=F)        # sill
        b.beam((-half, zt - 0.08, 0.02), (half, zt - 0.08, 0.02), tw, td, PAL['wood_dark'], mtx=F)        # top plate
        if axis == 'y':   # side walls: studs, mid rails, corner braces (window in the middle)
            for us in (-1, 1):
                u0 = us * 1.15
                b.beam((u0, zb + 0.08, 0.03), (u0, zt - 0.08, 0.03), tw, td, PAL['wood_dark'], mtx=F)
                b.beam((us * half, zb + 1.3, 0.04), (u0, zb + 1.3, 0.04), tw, td, PAL['wood_dark'], mtx=F)
                b.beam((us * (half - 0.05), zb + 0.12, 0.01), (u0, zb + 1.28, 0.01), tw * 0.85, td, PAL['wood_dark'], mtx=F)
                b.beam((us * (half - 0.05), zt - 0.12, 0.01), (u0, zb + 1.32, 0.01), tw * 0.85, td, PAL['wood_dark'], mtx=F)
        elif sign < 0:     # back wall
            for us in (-1, 1):
                b.beam((us * 0.9, zb + 0.08, 0.03), (us * 0.9, zt - 0.08, 0.03), tw, td, PAL['wood_dark'], mtx=F)
            b.beam((-half + 0.022, zb + 1.3, 0.015), (half - 0.022, zb + 1.3, 0.015),
                   tw, td, PAL['wood_dark'], mtx=F)
        else:              # front: one stud between window and door
            b.beam((-0.22, zb + 0.08, 0.03), (-0.22, zt - 0.08, 0.03), tw, td, PAL['wood_dark'], mtx=F)
    # ---- gable ends (closed prism) with a king post, a cross beam and a little round vent
    yy = W / 2 - 0.02
    b.mesh([(-D / 2, -yy, zt), (D / 2, -yy, zt), (0, -yy, zr), (-D / 2, yy, zt), (D / 2, yy, zt), (0, yy, zr)],
           [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)],
           PAL['plaster_shade'], 'M_CottagePlaster', mtx=M, jit=0)
    for sy in (-1, 1):
        F = _face_frame(M, 'y', sy, W / 2 - 0.02)
        b.beam((0, zt - 0.008, 0.02), (0, zr - 0.1, 0.02), tw, td, PAL['wood_dark'], mtx=F)
        b.beam((-1.05, zt + 0.95, 0.032), (1.05, zt + 0.95, 0.032), tw, td, PAL['wood_dark'], mtx=F)
        b.ring(0.24, 0.17, 0.09, PAL['wood_dark'], 'M_Wood', seg=14, frame=F @ Matrix.Translation((0, zt + 1.5, -0.01)))
        g.extrude([(math.cos(a) * 0.18, math.sin(a) * 0.18) for a in (2 * math.pi * k / 14 for k in range(14))], 0.02,
                  PAL['glow_window'], 'M_Glow', frame=F @ Matrix.Translation((0, zt + 1.5, -0.003)), jit=0)
    # ---- lapped, hand-shaped clay tiles, laid in staggered courses
    run, roof_half = D / 2 + 0.55, W / 2 + 0.42
    z_eave = zt - 0.45
    z_peak = zr + 0.04
    tile_rng = random.Random(56)
    for side in (-1, 1):
        Mr = M if side < 0 else M @ Matrix.Rotation(math.pi, 4, 'Z')
        roof_plane(b, Mr, (-run, z_eave), (0, z_peak), roof_half, 11, 15, tile_rng)
        for k in range(12):
            yk = -roof_half + (k + 0.5) * 2 * roof_half / 12
            b.beam((-run - 0.025, yk, z_eave - 0.125), (-D / 2 + 0.1, yk, zt + 0.04),
                   0.081, 0.092, TIMBER, mtx=Mr, bevel=0.009)
    ridge(b, M, roof_half + 0.065, z_peak + 0.055, 16)
    # ---- the dormer has its own closed gable and smaller courses. Its roof
    # finishes inside the main pitch, where the two surfaces meet as valleys.
    dx0, dx1, dy = 0.21, 1.48, -0.86
    dz0 = z_eave + (z_peak - z_eave) * (1 - dx1 / run) - 0.13
    wall_top, peak = dz0 + 1.09, dz0 + 1.57
    b.box(((dx0 + dx1) / 2, dy, dz0 + 0.54), (dx1 - dx0, 1.0, 1.08),
          PAL['plaster'], 'M_CottagePlaster', bevel=0.016, mtx=M, jit=0)
    Fd = _face_frame(M, 'x', 1, dx1) @ Matrix.Translation((dy, 0, 0))
    b.extrude([(-0.50, wall_top), (0.50, wall_top), (0, peak)], 0.14,
              TIMBER, 'M_Wood', frame=Fd @ Matrix.Translation((0, 0, -0.13)), jit=0)
    for u in (-0.46, 0.46):
        b.beam((u, dz0 + 0.06, 0.018), (u, wall_top + 0.018, 0.018),
               0.065, 0.083, TIMBER, mtx=Fd, up=(0, 0, 1), bevel=0.009)
    b.beam((-0.50, wall_top, 0.03), (0.50, wall_top, 0.03), 0.074, 0.08, TIMBER, mtx=Fd)
    _window(b, g, Fd, 0.0, dz0 + 0.53, w=0.58, h=0.62, shutters=False)
    dormer_x = (dx0 + dx1) / 2 + 0.04
    for side in (-1, 1):
        Mr = M @ Matrix.Translation((dormer_x, dy, 0)) @ Matrix.Rotation(side * math.pi / 2, 4, 'Z')
        roof_plane(b, Mr, (-0.67, wall_top - 0.04), (0, peak),
                   (dx1 - dx0) / 2 + 0.09, 3, 5, tile_rng, verge=False)
        b.slab((-0.67, wall_top - 0.066), (0, peak - 0.025), 0.09, 0.105,
               TIMBER, 'M_Wood', y=-side * ((dx1 - dx0) / 2 + 0.09), mtx=Mr)
    ridge(b, M @ Matrix.Translation((dormer_x, dy, 0)) @ Matrix.Rotation(math.pi / 2, 4, 'Z'),
          (dx1 - dx0) / 2 + 0.12, peak + 0.05, 5, size=0.63)
    # ---- staggered brick courses and an open flue
    cx, cy = -0.75, 1.35
    smoke_z = chimney(b, M, cx, cy, zt + 0.56)
    empty('Smoke_cottage', coll, tuple(M @ Vector((cx, cy, smoke_z))))
    # ---- front: hinged arched plank door in a timber arch, porch canopy, round window
    Ff = _face_frame(M, 'x', 1, D / 2)
    Fd = Ff @ Matrix.Translation((0, 0, 0.02))
    zb_door, dw_door = zb + 0.06, dw - 0.016
    door = Builder()
    door.extrude(_arch(dw_door, 1.43, dw_door / 2), 0.06, PAL['wood'], 'M_Wood', frame=Ff @ Matrix.Translation((du, zb_door, 0.0)))
    for k in range(1, 4):
        door.beam((du - dw / 2 + k * dw / 4, zb_door + 0.04, 0.07), (du - dw / 2 + k * dw / 4, zb_door + 1.43 + 0.37 * math.sin(math.acos(min(1, abs(-dw / 2 + k * dw / 4) / (dw / 2)))), 0.07),
                  0.025, 0.03, PAL['wood_dark'], mtx=Ff, up=(0, 0, 1))
    door.beam((du - dw / 2 + 0.02, zb + 0.35, 0.08), (du + dw / 2 - 0.03, zb + 0.35, 0.08), 0.09, 0.04, PAL['wood_dark'], mtx=Ff)
    door.beam((du - dw / 2 + 0.02, zb + 1.2, 0.08), (du + dw / 2 - 0.03, zb + 1.2, 0.08), 0.09, 0.04, PAL['wood_dark'], mtx=Ff)
    door.ico(tuple(Ff @ Vector((du - 0.32, zb + 0.85, 0.12))), 0.05, PAL['brass'])
    entry_details(door, Fd, du, dw, zb)
    # The inner face swings into view. Leave a narrow recessed seam between the oak boards.
    r = dw_door / 2
    reverse = Ff @ Matrix.Translation((du, zb_door, -0.018))
    for k, color in enumerate(('#bb8c61', '#c89a72', '#b78763', '#c5976e', '#bb8c61')):
        left = -r + k * 2 * r / 5 + 0.015
        right = -r + (k + 1) * 2 * r / 5 - 0.015
        top = []
        for j in range(5):
            u = right + (left - right) * j / 4
            top.append((u, 1.41 + math.sqrt(r * r - u * u)))
        door.extrude([(left, 0.0), (right, 0.0), *top], 0.025, srgb(color), 'M_Wood', frame=reverse)
    for rail_y in (0.28, 1.15):
        door.box((0, rail_y, -0.012), (dw_door - 0.068, 0.115, 0.04), PAL['wood_dark'], mtx=reverse, bevel=0.009)
        for bolt_x in (-0.29, 0, 0.29):
            door.ico(tuple(reverse @ Vector((bolt_x, rail_y, -0.034))), 0.017, PAL['brass'])
    door.ico(tuple(reverse @ Vector((-0.28, 0.79, -0.032))), 0.041, PAL['brass'])
    hinge = Ff @ Vector((du + dw / 2, zb_door, 0.068))
    pivot = empty('Cottage_Door_Pivot', coll, tuple(hinge))
    # world Z up so both Blender (Z) and glTF (Y) swing cleanly on a vertical axis without Euler tilt
    pivot.rotation_euler = (0.0, 0.0, 0.0)
    bpy.context.view_layer.update()
    leaf = door.build('Cottage_Door', coll, origin=hinge, extras={'hotspot': 'door', 'group': 'about'})
    leaf.parent = pivot
    leaf.matrix_parent_inverse = pivot.matrix_world.inverted()
    for hy in (zb + 0.35, zb + 1.20):
        b.cyl(tuple(Ff @ Vector((du + dw / 2 + 0.005, hy - 0.035, 0.065))), 0.018, 0.018, 0.07, IRON, seg=8)
    empty('Slot_door', coll, tuple(Ff @ Vector((du, zb + 1.0, 0.06))))
    for s2 in (-1, 1):
        b.beam((du + s2 * (dw / 2 + 0.07), zb, 0.0), (du + s2 * (dw / 2 + 0.07), zb + 1.5, 0.0), 0.14, 0.12, PAL['wood_dark'], mtx=Ff)
    for k in range(8):
        a0, a1 = math.pi * k / 8, math.pi * (k + 1) / 8
        rr = dw / 2 + 0.07
        w = -0.017 + 0.013 * (k % 2)
        b.beam((du + math.cos(a0) * rr, zb + 1.5 + math.sin(a0) * rr, w), (du + math.cos(a1) * rr, zb + 1.5 + math.sin(a1) * rr, w),
               0.14, 0.12, PAL['wood_dark'], mtx=Ff)
    # lantern beside the door
    lp = Vector((D / 2 + 0.32, du - 0.75, zb + 1.65))
    b.beam((D / 2 - 0.015, lp.y, lp.z + 0.32), (lp.x, lp.y, lp.z + 0.32), 0.04, 0.04, PAL['metal'], mtx=M)
    replay(lambda d: d.cyl((0, 0, 0), 0.12, 0.05, 0.1, PAL['metal'], seg=6))   # the old lamp hood's colour draws
    pane_lantern(b, g, M, lp, 0.85)
    b.tube([M @ (lp + Vector((0, 0, LANTERN_TOP * 0.85 - 0.02))), M @ (lp + Vector((0, 0, 0.33)))], [0.008, 0.008], IRON,
           'M_Wood', seg=4, jit=0)
    empty('Lantern_cottage', coll, tuple(M @ lp))
    # round window
    wu, wv = -1.05, zb + 1.5
    Fw = Ff @ Matrix.Translation((wu, wv, -0.018))
    b.ring(0.651, 0.520, 0.115, TIMBER, 'M_Wood', seg=32, frame=Fw)
    b.ring(0.607, 0.517, 0.029, SAGE, 'M_Wood', seg=32,
           frame=Fw @ Matrix.Translation((0, 0, 0.111)), jit=0)
    b.ring(0.527, 0.501, 0.023, PAL['wood_light'], 'M_Wood', seg=32,
           frame=Fw @ Matrix.Translation((0, 0, 0.085)), jit=0)
    g.extrude([(math.cos(a) * 0.52, math.sin(a) * 0.52) for a in (2 * math.pi * k / 32 for k in range(32))], 0.04,
              PAL['glow_window'], 'M_Glow', frame=Ff @ Matrix.Translation((wu, wv, -0.02)), jit=0)
    b.beam((wu, wv - 0.5, 0.05), (wu, wv + 0.5, 0.05), 0.05, 0.05, PAL['wood_dark'], mtx=Ff, up=(0, 0, 1))
    b.beam((wu - 0.5, wv, 0.058), (wu + 0.5, wv, 0.058), 0.05, 0.05, PAL['wood_dark'], mtx=Ff, up=(0, 0, 1))
    # Tie-back curtains leave the center of the window warm and clear.
    curtain = srgb('#e3bf93')
    for side in (-1, 1):
        outline = [(side * u, v) for u, v in ((0.47, 0.15), (0.35, 0.35), (0.17, 0.47),
                   (0.15, 0.36), (0.20, 0.21), (0.30, 0.04), (0.30, -0.09),
                   (0.26, -0.27), (0.33, -0.37), (0.43, -0.22), (0.48, -0.10))]
        b.extrude(outline, 0.009, curtain, 'M_CottagePlaster',
                  frame=Fw @ Matrix.Translation((0, 0, 0.058)), jit=0)
        b.beam((side * 0.30, -0.081, 0.066), (side * 0.465, -0.099, 0.068),
               0.022, 0.018, PAL['brass'], mtx=Fw)
    planter(b, Ff, wu, wv - 0.70, 1.34, seed=52)
    # ---- side windows
    for sy in (-1, 1):
        _window(b, g, _face_frame(M, 'y', sy, W / 2), 0.0, zb + 1.55, box=(sy < 0))
    _window(b, g, _face_frame(M, 'x', -1, D / 2), 0.0, zb + 1.6, w=0.7, h=0.8, shutters=True)
    # ---- doorstep, mat, pots, firewood, rain barrel
    b.box((D / 2 + 0.4, du, 0.18), (0.7, 1.3, 0.3), PAL['stone'], 'M_Stone', bevel=0.05, mtx=M)
    b.box((D / 2 + 0.85, du, 0.08), (0.5, 1.1, 0.22), PAL['stone_dark'], 'M_Stone', bevel=0.05, mtx=M)
    b.box((D / 2 + 0.4, du, 0.34), (0.45, 0.8, 0.02), PAL['red'], jit=0, mtx=M)
    for k, (pu, pc) in enumerate(((du + 1.12, PAL['pink']), (du - 0.95 - 0.1, PAL['brass']))):
        p = M @ Vector((D / 2 + 0.55, pu, 0.1))
        b.cyl(tuple(p), 0.16, 0.22, 0.36, PAL['roof_dark'], 'M_Roof', seg=8)
        b.ico(tuple(p + Vector((0, 0, 0.55))), 0.26, PAL['grass_deep'], sub=1, noise_amt=0.15)
        for j in range(4):
            b.ico(tuple(p + Vector((RNG.uniform(-0.15, 0.15), RNG.uniform(-0.15, 0.15), 0.72))), 0.07, pc, sub=1)
    for row in range(3):   # firewood against the back-left wall
        for k in range(6 - row):
            p = Vector((-D / 2 - 0.35, -1.2 + k * 0.24 + row * 0.12, 0.14 + row * 0.22))
            b.cyl((0, 0, 0), 0.11, 0.11, 0.6, PAL['bark'], 'M_Wood', seg=7,
                  rot=Matrix.Rotation(R(90), 4, 'Y'), mtx=M @ Matrix.Translation(p - Vector((0.3, 0, 0))))
            b.cyl((0, 0, 0), 0.085, 0.085, 0.01, PAL['wood_light'], 'M_Wood', seg=7,
                  rot=Matrix.Rotation(R(90), 4, 'Y'), mtx=M @ Matrix.Translation(p + Vector((0.3, 0, 0))))
    b.beam((-D / 2 - 0.35, -1.45, 0.75), (-D / 2 - 0.35, 0.3, 0.75), 0.75, 0.06, PAL['roof_dark'], 'M_Roof', mtx=M)
    bp = Vector((-D / 2 - 0.4, W / 2 - 0.2, 0))
    b.cyl(tuple(M @ bp), 0.34, 0.38, 0.85, PAL['wood'], 'M_Wood', seg=10)
    for zz in (0.2, 0.62):
        b.cyl(tuple(M @ (bp + Vector((0, 0, zz)))), 0.39, 0.39, 0.06, PAL['metal'], seg=10)
    # stepping stones from the door toward the path
    for k in range(4):
        q = M @ Vector((D / 2 + 1.4 + k * 0.62, du - 0.35 * k, 0))
        b.cyl((q.x, q.y, H(q.x, q.y) - 0.07), 0.3, 0.28, 0.12, PAL['stone'], 'M_Stone', seg=7)
    ob = b.build('Cottage', coll, extras={'hotspot': 'about'}, weld=False)
    gl = g.build('Cottage_Glow', coll, extras={'hotspot': 'about', 'glow': 1})
    # ivy creeping up the corners (real-time leaves)
    for k, (ix, iy, iz, r) in enumerate([(-D / 2, -W / 2, 1.2, 0.7), (D / 2, W / 2, 0.9, 0.55), (-D / 2, W / 2, 1.6, 0.6),
                                         (D / 2, -W / 2, 0.7, 0.5)]):
        empty(f'Bush_ivy_{k}', coll, tuple(M @ Vector((ix * 1.03, iy * 1.03, iz))), scale=r)
    cx_cot, cy_cot, _, face_cot = L.COTTAGE
    hd = heading(face_cot)
    side = Vector((-hd.y, hd.x, 0))
    base = Vector((cx_cot, cy_cot, H(cx_cot, cy_cot)))
    view(coll, 'about', tuple(base + hd * 9.8 - side * 4.0 + Vector((0, 0, 4.15))),
         tuple(base + hd * 0.7 - side * 0.3 + Vector((0, 0, 2.7))))
    garden(coll, M)
    clothesline(coll, M)
    return [ob, gl]


def garden(coll, M):
    b = Builder()
    for r in range(3):
        cx, cy = 1.6 + r * 0.85, -3.9
        b.box((cx, cy, 0.08), (0.6, 2.4, 0.26), PAL['dirt_dark'], 'M_Ground', bevel=0.08, mtx=M)
        for k in range(5):
            p = M @ Vector((cx + RNG.uniform(-0.1, 0.1), cy - 0.95 + k * 0.48, 0.28))
            if r == 2 and k % 2 == 0:
                b.ico(tuple(p), 0.17, PAL['roof'], sub=1, scale=(1, 1, 0.75))  # pumpkins
                b.ico(tuple(p + Vector((0, 0, 0.14))), 0.035, PAL['grass_deep'], sub=1)
            else:
                b.ico(tuple(p), 0.14, mix(PAL['grass'], PAL['grass_deep'], RNG.random()), sub=1,
                      scale=(1, 1, 1.2), noise_amt=0.2)
    # little picket fence around the garden
    pts = [(1.1, -2.6), (1.1, -5.4), (4.1, -5.4), (4.1, -2.9)]
    for i in range(len(pts) - 1):
        a, c = Vector(pts[i]), Vector(pts[i + 1])
        n = max(2, int((c - a).length / 0.45))
        for k in range(n + 1):
            p = a + (c - a) * (k / n)
            b.box((p.x, p.y, 0.42), (0.09, 0.09, 0.84), PAL['cream'], 'M_Wood', bevel=0.015, mtx=M)
        mid = (a + c) / 2
        ang = math.atan2(c.y - a.y, c.x - a.x)
        for zz in (0.35, 0.65):
            b.box((mid.x, mid.y, zz), ((c - a).length, 0.05, 0.07), PAL['cream'], 'M_Wood', rot=ang,
                  mtx=M)
    for ob in (b.build('Garden', coll),):
        pass


def clothesline(coll, M):
    b = Builder()
    p0, p1 = Vector((-1.2, -3.3, 0)), Vector((-2.4, -6.4, 0))
    for p in (p0, p1):
        b.box((p.x, p.y, 0.95), (0.1, 0.1, 1.9), PAL['wood_dark'], 'M_Wood', mtx=M)
    pts, rad = [], []
    for k in range(9):
        t = k / 8
        q = p0.lerp(p1, t)
        pts.append(tuple(M @ Vector((q.x, q.y, 1.78 - 0.18 * math.sin(math.pi * t)))))
        rad.append(0.012)
    b.tube(pts, rad, PAL['rope'], seg=4)
    cloth = [PAL['white'], PAL['pink'], PAL['blue'], PAL['cream']]
    for i, t in enumerate((0.2, 0.4, 0.6, 0.8)):
        q = p0.lerp(p1, t)
        z = 1.78 - 0.18 * math.sin(math.pi * t)
        ang = math.atan2(p1.y - p0.y, p1.x - p0.x)
        b.box((q.x, q.y, z - 0.32), (0.5, 0.03, 0.6), cloth[i], 'M_Plaster', rot=ang, mtx=M)
    b.build('Clothesline', coll, extras={'flutter': 1})


# ====================================================================== workshop (Projects)

def workshop(coll):
    x, y, _, face = L.WORKSHOP
    M = frame(x, y, face)
    b, g = Builder(), Builder()
    D, W = 3.0, 4.0
    b.box((0, 0, 0.12), (D + 0.4, W + 0.3, 0.34), PAL['wood_dark'], 'M_Wood', bevel=0.04, mtx=M)
    for i in range(9):  # deck planks
        b.box((-D / 2 + 0.17 + i * 0.36, 0, 0.31), (0.33, W + 0.2, 0.06), PAL['wood_light'], 'M_Wood',
              jit=0.08, mtx=M)
    b.box((-D / 2, 0, 1.6), (0.18, W, 2.6), PAL['wood'], 'M_Wood', bevel=0.02, mtx=M)
    for sy in (-1, 1):
        b.box((-0.25, sy * W / 2, 1.6), (D - 0.5, 0.16, 2.6), PAL['wood'], 'M_Wood', bevel=0.02, mtx=M)
        for k in range(6):  # vertical boards
            b.box((-D / 2 + 0.3 + k * 0.46, sy * (W / 2 + 0.05), 1.6), (0.06, 0.04, 2.55), PAL['wood_dark'],
                  'M_Wood', jit=0.0, mtx=M)
    for sy in (-1, 1):
        b.box((D / 2 - 0.1, sy * (W / 2 - 0.05), 1.55), (0.2, 0.2, 2.5), PAL['wood_dark'], 'M_Wood', mtx=M)
    b.box((D / 2 - 0.1, 0, 2.75), (0.22, W + 0.1, 0.24), PAL['wood_dark'], 'M_Wood', mtx=M)
    # lean-to roof, high at the back
    b.slab((-D / 2 - 0.6, 3.25), (D / 2 + 0.7, 2.75), W + 0.9, 0.18, PAL['roof_teal'], 'M_Roof', mtx=M,
           bevel=0.04)
    # workbench along the back wall
    b.box((-D / 2 + 0.55, 0, 1.0), (0.8, 3.0, 0.12), PAL['wood_light'], 'M_Wood', bevel=0.02, mtx=M)
    for sx in (-1, 1):
        for sy in (-1, 1):
            b.box((-D / 2 + 0.55 + sx * 0.3, sy * 1.35, 0.62), (0.08, 0.08, 0.72), PAL['wood_dark'],
                  'M_Wood', mtx=M)
    # retro computer on the bench (blender/lib/workshop_interior.py); its screen is a live CRT (Slot_workshop)
    replay(lambda d: d.box((-D / 2 + 0.5, 0.55, 1.36), (0.5, 0.6, 0.55), PAL['cream'], 'M_Plaster', bevel=0.05, mtx=M))
    S = computer(b, g, M)
    e = empty('Slot_workshop', coll, tuple(S.translation))   # the screen's centre; x out of it
    e.rotation_euler = S.to_euler()
    b.box((-D / 2 + 0.85, 0.5, 1.08), (0.22, 0.5, 0.04), PAL['cream'], 'M_Plaster', mtx=M)
    # tools: gears, a vice, a mug, scattered parts
    b.cyl((0, 0, 0), 0.22, 0.22, 0.06, PAL['brass'], seg=12, mtx=M @ Matrix.Translation((-D / 2 + 0.5, -0.7, 1.06)))
    b.cyl((0, 0, 0), 0.13, 0.13, 0.06, PAL['metal'], seg=10, mtx=M @ Matrix.Translation((-D / 2 + 0.7, -1.05, 1.06)))
    b.box((-D / 2 + 0.45, -1.25, 1.16), (0.24, 0.16, 0.18), PAL['metal'], bevel=0.02, mtx=M)
    b.cyl((0, 0, 0), 0.06, 0.06, 0.13, PAL['red'], seg=8, mtx=M @ Matrix.Translation((-D / 2 + 0.8, 1.15, 1.06)))
    # Backboard for the hand tools.
    b.box((-D / 2 + 0.11, 0, 1.95), (0.04, 2.2, 0.9), PAL['wood_light'], 'M_Wood', mtx=M)
    # blueprint pinned outside on the side wall facing the plaza
    b.box((0.2, -(W / 2 + 0.12), 1.7), (1.4, 0.04, 1.0), PAL['blue'], 'M_Plaster', jit=0, mtx=M)
    for k in range(4):
        b.box((0.2, -(W / 2 + 0.145), 1.45 + k * 0.17), (1.1 - k * 0.15, 0.01, 0.025), PAL['white'], jit=0, mtx=M)
    # crates + barrel out front
    b.box((D / 2 + 0.6, 1.5, 0.3), (0.6, 0.6, 0.6), PAL['wood_light'], 'M_Wood', bevel=0.04, rot=R(12), mtx=M)
    b.box((D / 2 + 0.55, 1.55, 0.82), (0.45, 0.45, 0.45), PAL['wood'], 'M_Wood', bevel=0.04, rot=R(-8), mtx=M)
    b.cyl((D / 2 + 0.5, -1.7, 0), 0.32, 0.36, 0.85, PAL['wood'], 'M_Wood', seg=12, mtx=M)
    # hanging lantern under the eave
    empty('Lantern_workshop', coll, tuple(M @ Vector((D / 2 + 0.25, -1.0, 2.25))))
    lamp = Vector((D / 2 + 0.25, -1.0, 2.25))
    b.beam(lamp + Vector((0, 0, LANTERN_TOP - 0.02)), lamp + Vector((0, 0, 0.58)),
           0.036, 0.036, TIMBER, mtx=M)
    pane_lantern(b, g, M, lamp, 1.0)
    add_workshop_details(b, M, D, W)
    interior(b, g, M, stool)
    ob = b.build('Workshop', coll, extras={'hotspot': 'projects'})
    gl = g.build('Workshop_Glow', coll, extras={'hotspot': 'projects', 'glow': 1})
    hd = heading(face)
    side = Vector((-hd.y, hd.x, 0))
    base = Vector((x, y, H(x, y)))
    # closer and a little lower than before, so the interior reads with the panel open
    view(coll, 'projects', tuple(base + hd * 7.0 - side * 0.8 + Vector((0, 0, 2.6))),
         tuple(base + hd * 0.1 - side * 0.35 + Vector((0, 0, 1.45))))
    return [ob, gl]


# ====================================================================== windmill

def windmill(coll):
    x, y, _, _ = L.WINDMILL
    face = -50
    M = frame(x, y, face)
    b, g = Builder(), Builder()
    b.cyl((0, 0, -0.3), 1.55, 1.05, 5.8, PAL['plaster'], 'M_Plaster', seg=10, smooth=False, mtx=M)
    b.cyl((0, 0, -0.35), 1.7, 1.6, 0.6, PAL['stone'], 'M_Stone', seg=10, smooth=False, mtx=M)
    b.cyl((0, 0, 5.4), 1.22, 1.22, 0.22, PAL['wood_dark'], 'M_Wood', seg=10, smooth=False, mtx=M)
    b.cyl((0, 0, 5.6), 1.3, 0.08, 1.9, PAL['roof'], 'M_Roof', seg=10, smooth=False, mtx=M)
    b.box((1.38, 0, 0.75), (0.12, 0.8, 1.4), PAL['wood'], 'M_Wood', bevel=0.03, mtx=M)
    g.box((1.18, 0, 3.4), (0.06, 0.42, 0.55), PAL['glow_window'], 'M_Glow', jit=0, mtx=M)
    b.cyl((0, 0, 0), 0.2, 0.2, 0.7, PAL['wood_dark'], 'M_Wood', seg=10, rot=Matrix.Rotation(R(90), 4, 'Y'),
          mtx=M @ Matrix.Translation((1.0, 0, 4.9)))
    add_windmill_details(b, M)
    ob = b.build('Windmill', coll, extras={'hotspot': 'windmill'})
    gl = g.build('Windmill_Glow', coll, extras={'glow': 1})
    # sails: built in a local frame (X = hub axis), object rotated to face; the app spins it about local X
    hub = M @ Vector((1.75, 0, 4.9))
    s = Builder()
    for k in range(4):
        f = Matrix.Rotation(k * math.pi / 2 + R(20), 4, 'X')
        s.box((0, 0, 1.9), (0.1, 0.12, 3.8), PAL['wood_dark'], 'M_Wood', mtx=f)
        s.box((0.03, 0.42, 2.3), (0.04, 0.7, 2.7), PAL['canvas'], 'M_Plaster', mtx=f)
        for j in range(5):
            s.box((0.05, 0.42, 1.1 + j * 0.6), (0.05, 0.74, 0.04), PAL['wood_dark'], 'M_Wood', jit=0, mtx=f)
    s.cyl((0, 0, 0), 0.26, 0.26, 0.24, PAL['wood_dark'], 'M_Wood', seg=10, rot=Matrix.Rotation(R(90), 4, 'Y'))
    add_windmill_sail_details(s)
    sails = s.build('Windmill_Sails', coll, extras={'spin': 0.35, 'hotspot': 'windmill'}, weld=False)
    sails.location = hub
    sails.rotation_euler = (0, 0, R(face))
    return [ob, gl, sails]


# ====================================================================== mailbox (Contact) + pier

def mailbox(coll):
    x, y = L.MAILBOX
    face = 140
    M = frame(x, y, face)
    b = Builder()
    mailbox_details(b, M)
    ob = b.build('Mailbox', coll, extras={'hotspot': 'contact'})
    base = Vector((x, y, H(x, y)))
    hd = heading(face)
    side = Vector((-hd.y, hd.x, 0))
    # Keep the path-side lantern clear even at the low, outer end of the orbit.
    view(coll, 'contact', tuple(base + hd * 2.70 - side * 2.81 + Vector((0, 0, 2.05))),
         tuple(base + Vector((0, 0, 1.22))))
    return [ob]


_TERRAIN_BVH = None


def terrain_bvh():
    """The island's ground and cliff as a BVH, for props that must meet the rock (built once, after the terrain)."""
    global _TERRAIN_BVH
    if _TERRAIN_BVH is None:
        verts, polys = [], []
        for name in ('Ground_Main', 'Cliff_Main'):
            ob = bpy.data.objects[name]
            base = len(verts)
            verts += [ob.matrix_world @ v.co for v in ob.data.vertices]
            polys += [[base + i for i in poly.vertices] for poly in ob.data.polygons]
        _TERRAIN_BVH = BVHTree.FromPolygons(verts, polys)
    return _TERRAIN_BVH


def pier(coll):
    """A timber pier built out from the rim: a stone abutment stepped down the cliff face carries the first
    planks; past the rim the cliff tucks under, so raking struts carry the two outer bents back to footings
    in the rock. The path widens into a landing at its head (terrain.path_mask)."""
    s_props, s_util = RNG.getstate(), U.RNG.getstate()
    rng = random.Random(17)
    x0, y0, hd_deg = L.PIER
    hd = heading(hd_deg)
    side = Vector((-hd.y, hd.x, 0))
    yaw = math.atan2(hd.y, hd.x)
    z = H(x0, y0) + 0.08          # deck centre: planks 0.1 thick, so their tops sit 0.13 above the landing

    def at(s, o, zz):             # pier frame: s along the heading from the base, o across, zz absolute
        return Vector((x0, y0, 0)) + hd * s + side * o + Vector((0, 0, zz))

    b, g = Builder(), Builder()
    length, width = 5.4, 1.7
    n = 14
    for i in range(n):
        p = at(i * length / n, 0, z)
        b.box((p.x, p.y, p.z), (length / n * 0.9, width + RNG.uniform(-0.1, 0.1), 0.1), PAL['wood_light'],
              'M_Wood', rot=yaw + RNG.uniform(-0.03, 0.03), jit=0.1)
    beam_bot = z - 0.23           # underside of the stringers = top of the abutment
    for o in (-0.6, 0.6):         # stringers, bearing on the abutment (their heads stay under the first plank)
        b.beam(at(-0.12, o, z - 0.14), at(5.32, o, z - 0.14), 0.16, 0.18, PAL['wood_dark'])

    # ---- stone abutment: courses stepping back down the cliff face (front edges follow the rock),
    # the back half buried in the bank. (top z, bottom z, front s, half width)
    courses = [(0.0, -0.42, 1.80, 1.05), (-0.42, -0.87, 1.72, 1.0), (-0.87, -1.33, 1.50, 0.92), (-1.33, -1.80, 1.15, 0.8)]
    for ci, (zt, zb, front, hw) in enumerate(courses):
        cuts = [-hw, -0.25, 0.4, hw] if ci % 2 == 0 else [-hw, -0.55, 0.05, 0.62, hw]
        for k in range(len(cuts) - 1):
            o0, o1 = cuts[k] + 0.012, cuts[k + 1] - 0.012
            f = front + rng.uniform(-0.04, 0.03)
            c = mix(PAL['stone'], PAL['stone_dark'], rng.random() * 0.8)
            ctr = at((f - 0.5) / 2, (o0 + o1) / 2, beam_bot + (zt + zb) / 2)
            b.box(tuple(ctr), (f + 0.5, o1 - o0, zt - zb - 0.02), c, 'M_Stone', rot=yaw,
                  bevel=0.035 if ci == 0 else 0.0, jit=0.04)

    # ---- bents: a cap beam under the stringers at the two outer posts
    bents = [3.45, 5.2]
    cap_z = beam_bot - 0.08
    for sb in bents:
        b.beam(at(sb, -1.05, cap_z), at(sb, 1.05, cap_z), 0.16, 0.16, PAL['wood_dark'])

    # ---- raking struts from each bent back down to the cliff, each foot on a stone pad cut into the rock
    tree = terrain_bvh()
    aims = {3.45: (0.75, beam_bot - 2.0), 5.2: (1.0, beam_bot - 3.05)}
    feet = {}
    for sb in bents:
        for o in (-0.72, 0.72):
            top = at(sb - 0.06, o, cap_z - 0.04)
            aim = at(aims[sb][0], o, aims[sb][1])
            d = (aim - top).normalized()
            hit = tree.ray_cast(top, d, (aim - top).length + 1.0)[0]
            foot = (hit if hit is not None else aim) + d * 0.16
            b.beam(top, foot, 0.13, 0.13, PAL['wood_dark'])
            pad = foot - d * 0.16
            b.beam(pad - d * 0.06, pad + d * 0.14, 0.32, 0.32, mix(PAL['stone_dark'], PAL['rock_cool'], 0.4), 'M_Stone', jit=0.03)
            feet[(sb, o)] = (top, foot)
    for sb in bents:              # a tie across each pair of struts, a third of the way down
        (ta, fa), (tb, fb) = feet[(sb, -0.72)], feet[(sb, 0.72)]
        b.beam(ta.lerp(fa, 0.35), tb.lerp(fb, 0.35), 0.1, 0.12, PAL['wood_dark'])

    # ---- rail: newel posts at the head, short posts on the abutment and the bents, a sagging rope between
    rail_o = 0.93
    rail_z = z + 0.68
    posts = [0.0, 1.72, 3.45, 5.2]
    for k, sp in enumerate(posts):
        bottom = beam_bot - 0.05 if sp < 2 else cap_z - 0.12   # into the abutment, or a little below the cap
        for o in (-rail_o, rail_o):
            sz = 0.17 if k == 0 else 0.14
            top_z = rail_z + (0.13 if k == 0 else 0.1)
            b.box(tuple(at(sp, o, (bottom + top_z) / 2)), (sz, sz, top_z - bottom), PAL['wood_dark'], 'M_Wood',
                  rot=yaw, bevel=0.02)
            if k == 0:
                b.box(tuple(at(sp, o, top_z + 0.03)), (sz + 0.06, sz + 0.06, 0.06), PAL['wood'], 'M_Wood', rot=yaw)
    for o in (-rail_o, rail_o):
        pts, rad = [], []
        for k in range(len(posts) - 1):
            for j in range(6 if k < len(posts) - 2 else 7):
                t = j / 6
                sp = posts[k] + (posts[k + 1] - posts[k]) * t
                pts.append(tuple(at(sp, o, rail_z - 0.15 * math.sin(math.pi * t))))
                rad.append(0.025)
        b.tube(pts, rad, PAL['rope'], seg=5)
    # lantern on the end post
    tip = at(5.2, rail_o, z)
    b.box((tip.x, tip.y, tip.z + 0.95), (0.08, 0.08, 0.42), PAL['wood_dark'], 'M_Wood')   # stem set into the post top
    g.ico((tip.x, tip.y, tip.z + 1.3), 0.16, PAL['glow'], 'M_Glow', sub=1, scale=(1, 1, 1.25), jit=0)
    empty('Lantern_pier', coll, (tip.x, tip.y, tip.z + 1.3))
    b.build('Pier', coll)
    g.build('Pier_Glow', coll, extras={'glow': 1})
    # leave both shared random streams exactly where the old pier left them, so nothing built after it changes
    RNG.setstate(s_props)
    U.RNG.setstate(s_util)
    for _ in range(28):
        RNG.random()
    for _ in range(550):
        U.RNG.random()


# ====================================================================== lanterns, plaza, signpost

def _toward_path(x, y):
    """Heading (degrees) from (x, y) to the nearest point on a path, so a lamp's lantern hangs over the path."""
    best, p = None, Vector((x, y))
    for line in L.PATHS:
        for a, c in zip(line, line[1:]):
            a, c = Vector(a), Vector(c)
            t = max(0.0, min(1.0, (p - a).dot(c - a) / max(1e-9, (c - a).length_squared)))
            q = a + (c - a) * t
            if best is None or (q - p).length < (best - p).length:
                best = q
    d = best - p
    return math.degrees(math.atan2(d.y, d.x))


def lanterns(coll):
    b, g = Builder(), Builder()
    posts = []
    rng = random.Random(20)
    # Reserve the removed post's ID and angle draw so the existing scenery stays in place.
    RNG.random()
    for i, (x, y) in enumerate(L.LANTERNS, start=1):
        z = H(x, y)
        ang = RNG.uniform(0, math.tau)
        M0 = frame(x, y, math.degrees(ang), z)
        # the previous post's colour draws, so every prop built after the lamps keeps its colours
        replay(lambda d: (d.box((0, 0, 0.8), (0.12, 0.12, 1.6), PAL['wood_dark'], 'M_Wood', bevel=0.02, mtx=M0),
                          d.box((0.22, 0, 1.58), (0.5, 0.08, 0.08), PAL['wood_dark'], 'M_Wood', mtx=M0),
                          d.box((0, 0, 0.06), (0.3, 0.3, 0.12), PAL['stone'], 'M_Stone', bevel=0.03, mtx=M0),
                          d.cyl((0, 0, 0), 0.1, 0.1, 0.05, PAL['wood_dark'], seg=8)))
        lean = Matrix.Rotation(rng.uniform(-0.025, 0.025), 4, 'X') @ Matrix.Rotation(rng.uniform(-0.025, 0.025), 4, 'Y')
        M = frame(x, y, _toward_path(x, y), z) @ lean
        posts.append(M)
        c = lamp_post(b, g, M, rng, vine=(i == 7))
        empty(f'Lantern_{i}', coll, tuple(M @ c))
    b.build('Lanterns', coll)
    g.build('Lanterns_Glow', coll, extras={'glow': 1})
    return posts

def plaza(coll):
    x, y, r = L.PLAZA
    z = H(x, y)
    b = Builder()
    b.cyl((x, y, z - 0.12), r, r, 0.44, PAL['stone'], 'M_Stone', seg=28, smooth=False)
    b.cyl((x, y, z - 0.14), r + 0.18, r + 0.18, 0.38, PAL['stone_dark'], 'M_Stone', seg=28, smooth=False)
    # the signpost in the middle is its own hoverable object now (blender/lib/signpost.py, built below); the old
    # one's colour draws are replayed so everything built after it keeps its colours
    def old(d):
        d.box((x, y, z + 1.1), (0.16, 0.16, 2.2), PAL['wood_dark'], 'M_Wood', bevel=0.02)
        targets = [(L.COTTAGE[0], L.COTTAGE[1], PAL['plaster']), (L.WORKSHOP[0], L.WORKSHOP[1], PAL['roof_teal']),
                   (L.TREE[0], L.TREE[1], PAL['pink']), (L.MAILBOX[0], L.MAILBOX[1], PAL['red'])]
        for k, (tx, ty, c) in enumerate(targets):
            ang = math.atan2(ty - y, tx - x)
            zz = z + 1.85 - k * 0.27
            d2 = heading(math.degrees(ang))
            d.box((x + d2.x * 0.42, y + d2.y * 0.42, zz), (0.85, 0.05, 0.2), mix(PAL['wood_light'], c, 0.35), 'M_Wood',
                  rot=ang, bevel=0.015)
            tip = Vector((x, y, zz)) + d2 * 0.92
            d.mesh([(0, -0.1, 0), (0, 0.1, 0), (0.16, 0, 0)], [(0, 1, 2)], mix(PAL['wood_light'], c, 0.35), 'M_Wood',
                   mtx=Matrix.Translation(tip) @ Matrix.Rotation(ang, 4, 'Z') @ Matrix.Rotation(R(90), 4, 'X'))
    replay(old)
    b.build('Plaza', coll, extras={'hotspot': 'map', 'platform': 1})
    b = Builder()
    # bench
    hd = heading(-120)
    p = Vector((x - 2.35, y - 2.35, H(x - 2.35, y - 2.35)))
    rot = math.atan2(hd.y, hd.x) + math.pi / 2
    b.box((p.x, p.y, p.z + 0.45), (1.5, 0.45, 0.08), PAL['wood_light'], 'M_Wood', rot=rot, bevel=0.02)
    b.box((p.x - hd.x * 0.22, p.y - hd.y * 0.22, p.z + 0.75), (1.5, 0.06, 0.4), PAL['wood_light'], 'M_Wood',
          rot=rot, bevel=0.02)
    for s in (-0.6, 0.6):
        q = p + Vector((math.cos(rot), math.sin(rot), 0)) * s
        b.box((q.x, q.y, q.z + 0.22), (0.1, 0.4, 0.44), PAL['wood_dark'], 'M_Wood', rot=rot)
        # the backrest used to float over the seat: an upright from the seat up behind it (fixed colour, no draw)
        u = q - hd * 0.22
        b.box((u.x, u.y, u.z + 0.7), (0.08, 0.05, 0.46), PAL['wood_dark'], 'M_Wood', rot=rot, jit=0)
    b.build('Plaza_Bench', coll)
    signpost(coll)


# ====================================================================== the Creative Grove

TRUNK = [  # (x, y, z, radius) local to the tree base; edges connect consecutive within a chain
    [(0, 0, -0.6, 1.15), (0.02, 0.0, 0.05, 1.08), (0.04, 0.0, 0.6, 1.0), (0.05, 0.0, 1.2, 0.95),
     (-0.05, 0.05, 2.6, 0.82), (0.0, 0.0, 3.8, 0.75)],
]
BRANCHES = [  # chains that start at the trunk top
    [(0.0, 0.0, 3.8, 0.7), (1.3, -0.5, 5.0, 0.45), (2.7, -1.0, 6.2, 0.3), (3.6, -1.3, 7.2, 0.18)],   # front-right
    [(0.0, 0.0, 3.8, 0.7), (-1.3, 1.0, 5.2, 0.45), (-2.6, 1.9, 6.8, 0.3), (-3.2, 2.4, 7.9, 0.18)],   # back-left
    [(0.0, 0.0, 3.8, 0.7), (0.9, 1.3, 5.4, 0.42), (1.6, 2.6, 7.0, 0.26), (1.9, 3.2, 8.0, 0.16)],     # back-right
    [(0.0, 0.0, 3.8, 0.7), (-0.6, -1.2, 5.3, 0.42), (-1.2, -2.6, 6.7, 0.27), (-1.5, -3.3, 7.6, 0.16)],  # front-left
    [(0.0, 0.0, 3.8, 0.7), (0.15, 0.1, 6.0, 0.48), (0.0, 0.2, 8.2, 0.28), (-0.1, 0.1, 9.6, 0.16)],    # top
]
ROOTS = [(2.6, -1.4), (-2.4, -1.8), (-1.8, 2.4), (2.0, 2.2), (0.3, -3.0), (-3.0, 0.4)]
CANOPIES = [((3.4, -1.3, 7.9), 2.9), ((-3.0, 2.3, 8.6), 3.1), ((1.8, 3.1, 8.6), 2.8),
            ((-1.5, -3.1, 8.2), 2.8), ((0.0, 0.2, 10.4), 3.4), ((0.2, -0.3, 8.4), 3.0),
            ((1.6, -2.2, 9.6), 2.4), ((-1.9, 0.0, 9.8), 2.6)]


def _catmull_chain(chain, subdiv=3):
    """Subdivide a [(x, y, z, r), ...] chain into smooth (Vector, radius) samples."""
    pts = [Vector(c[:3]) for c in chain]
    rads = [c[3] for c in chain]
    if len(pts) < 2:
        return pts, rads
    out_p, out_r = [], []
    n = len(pts)
    for i in range(n - 1):
        p0 = pts[max(i - 1, 0)]
        p1 = pts[i]
        p2 = pts[i + 1]
        p3 = pts[min(i + 2, n - 1)]
        r0, r1, r2, r3 = rads[max(i - 1, 0)], rads[i], rads[i + 1], rads[min(i + 2, n - 1)]
        steps = subdiv if i < n - 2 else subdiv + 1
        for k in range(steps):
            t = k / subdiv
            t2, t3 = t * t, t * t * t
            p = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
            r = 0.5 * ((2 * r1) + (-r0 + r2) * t + (2 * r0 - 5 * r1 + 4 * r2 - r3) * t2 + (-r0 + 3 * r1 - 3 * r2 + r3) * t3)
            out_p.append(p)
            out_r.append(max(0.05, r))
    return out_p, out_r


def grove(coll):
    tx, ty = L.TREE
    tz = H(tx, ty)
    base = Vector((tx, ty, tz))
    rr = random.Random(9)

    def gz(lx, ly):
        return H(tx + lx, ty + ly) - tz

    # Root angles: 8 organic angles steered clear of the stump (STUDIO_NOOK) and arcade
    avoid = [
        math.atan2(L.STUDIO_NOOK[1] - ty, L.STUDIO_NOOK[0] - tx),
        math.atan2(L.ARCADE[1] - ty, L.ARCADE[0] - tx),
    ]
    n_roots = 8
    root_angles = []
    for k in range(n_roots):
        a = -0.15 + k / n_roots * math.tau + rr.uniform(-0.12, 0.12)
        for av in avoid:
            d = ((a - av + math.pi) % math.tau) - math.pi
            if abs(d) < 0.36:
                a += math.copysign(0.36 - abs(d), d if d != 0 else 1.0)
        root_angles.append(a)

    # --- sculpted buttress trunk (single clean manifold mesh: no skin-modifier twists or root collar seam)
    b = Builder()
    seg = 40
    z_levels = [0.0, 0.14, 0.32, 0.55, 0.85, 1.2, 1.65, 2.15, 2.7, 3.25, 3.55, 3.75]
    rings = []
    for li, z_nom in enumerate(z_levels):
        tz_k = z_nom / z_levels[-1]
        cx = 0.04 * math.sin(tz_k * math.pi)
        cy = 0.04 * (1.0 - math.cos(tz_k * math.pi)) * 0.5
        r_base = 0.98 * (1.0 - tz_k) ** 1.45 + 0.78 * (1.0 - (1.0 - tz_k) ** 1.45)
        flare = max(0.0, 1.0 - z_nom / 1.75) ** 1.7
        ring = []
        for s in range(seg):
            th = math.tau * s / seg
            lobe = 0.0
            for ak in root_angles:
                d = ((th - ak + math.pi) % math.tau) - math.pi
                if abs(d) < math.pi / 2.8:
                    lobe += math.cos(d * 2.8 * 0.5) ** 2
            rad = r_base + 0.30 * flare * lobe
            lx = cx + math.cos(th) * rad
            ly = cy + math.sin(th) * rad
            g_loc = gz(lx, ly)
            if li == 0:
                vz = g_loc - 0.14
            elif li == 1:
                vz = max(g_loc + 0.03, z_nom + g_loc * 0.75)
            elif li == 2:
                vz = max(g_loc + 0.14, z_nom + g_loc * 0.45)
            else:
                vz = z_nom + g_loc * max(0.0, 1.0 - z_nom / 1.4) * 0.3
            ring.append(b.bm.verts.new(base + Vector((lx, ly, vz))))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(seg):
            a, b2 = rings[i][s], rings[i][(s + 1) % seg]
            c, d = rings[i + 1][(s + 1) % seg], rings[i + 1][s]
            b.bm.faces.new((a, b2, c, d))
    bot_c = b.bm.verts.new(base + Vector((0, 0, gz(0, 0) - 0.18)))
    top_c = b.bm.verts.new(base + Vector((0, 0, z_levels[-1] + 0.02)))
    for s in range(seg):
        b.bm.faces.new((bot_c, rings[0][(s + 1) % seg], rings[0][s]))
        b.bm.faces.new((top_c, rings[-1][s], rings[-1][(s + 1) % seg]))

    # --- branches + crooked sub-branches (smooth tubes: guaranteed outward normals, zero black faces)
    for ch in BRANCHES:
        ext_ch = [(0.0, 0.0, 3.55, 0.56), (0.0, 0.0, 3.74, 0.68)] + ch[1:]
        bpts, brads = _catmull_chain(ext_ch, subdiv=4)
        b.tube([base + p for p in bpts], brads, PAL['bark'], 'M_Bark', seg=10, jit=0.02)
        for k, idx_anchor in enumerate((1, 2)):
            p = Vector(ch[idx_anchor][:3])
            d = (Vector(ch[2][:3]) - Vector(ch[1][:3])).normalized()
            side = d.cross(Vector((0, 0, 1))).normalized() * (1 if k % 2 else -1)
            q0 = p + side * 0.05
            q1 = p + side * 0.85 + Vector((0, 0, 0.7)) + d * 0.3
            q2 = q1 + side * 0.65 + Vector((0, 0, 0.6))
            spts, srads = _catmull_chain([(q0.x, q0.y, q0.z, ch[idx_anchor][3] * 0.62), (*q1, 0.2), (*q2, 0.1)], subdiv=3)
            b.tube([base + sp for sp in spts], srads, PAL['bark'], 'M_Bark', seg=7, jit=0.02)

    # --- surface-hugging buttress roots flowing cleanly out of each trunk lobe
    for k, a in enumerate(root_angles):
        reach = rr.uniform(2.5, 3.2)
        r0 = rr.uniform(0.32, 0.38)
        side = Vector((-math.sin(a), math.cos(a), 0))
        dirv = Vector((math.cos(a), math.sin(a), 0))
        pts = [
            Vector((dirv.x * 0.50, dirv.y * 0.50, gz(dirv.x * 0.50, dirv.y * 0.50) + 0.50)),
            Vector((dirv.x * 0.86, dirv.y * 0.86, gz(dirv.x * 0.86, dirv.y * 0.86) + 0.38)),
        ]
        rad = [r0 * 0.9, r0]
        steps = 8
        for j in range(1, steps + 1):
            t = j / steps
            dist = 0.86 + (reach - 0.52) * (t ** 1.08)
            wig = math.sin(t * 4.5 + k * 1.7) * 0.18 * t
            lx = dirv.x * dist + side.x * wig
            ly = dirv.y * dist + side.y * wig
            rj = r0 * (1.0 - t) ** 1.25 + 0.035
            lift = 0.18 * (1.0 - t) ** 2.2
            tip_dip = -0.10 if j == steps else (-0.02 if j == steps - 1 else 0.0)
            z = gz(lx, ly) + rj * 0.60 + lift + tip_dip
            pts.append(Vector((lx, ly, z)))
            rad.append(rj)
        b.tube([base + p for p in pts], rad, PAL['bark'], 'M_Bark', seg=8, jit=0.02)
        if k % 2 == 0:
            p0 = pts[3]
            sgn = 1 if k % 4 == 0 else -1
            q, qr = [p0.copy()], [rad[3] * 0.62]
            for j, t in enumerate((0.4, 0.8, 1.15)):
                v = p0.xy + (dirv.xy * 0.55 + side.xy * sgn * 0.75) * t
                r2 = 0.14 * (1 - j / 3) + 0.03
                q.append(Vector((v.x, v.y, gz(v.x, v.y) + r2 * 0.60 - (0.08 if j == 2 else 0.0))))
                qr.append(r2)
            b.tube([base + p for p in q], qr, PAL['bark'], 'M_Bark', seg=7, jit=0.02)

    faces = list(b.bm.faces)
    b.paint(faces, PAL['bark'], 'M_Bark', jit=0, smooth=True)
    for _ in faces:   # the per-face colour jitter these parts used to get: keeps the shared random stream in step
        RNG.uniform(-0.05, 0.05)
    b = _grown_wood(b, coll, tz)
    root_details(b, base, H)
    trunk = b.build('Tree', coll, extras={'hotspot': 'creative'})
    for i, (c, r) in enumerate(CANOPIES):
        p = base + Vector(c)
        empty(f'Canopy_grove_{i}', coll, tuple(p), scale=r)
        proxy_sphere(coll, tuple(p), r * 0.82)
    # anchors: where the real-time limbs leave the baked trunk (end of each branch chain)
    # the tip anchors carry the branch's direction (in the site's axes: x, z, -y), so limbs carry on out of the tip
    for i, ch in enumerate(BRANCHES):
        tip = (Vector(ch[-1][:3]) - Vector(ch[-2][:3])).normalized()
        empty(f'Anchor_grove_{i}', coll, tuple(base + Vector(ch[-2][:3])), scale=ch[-2][3])
        empty(f'Anchor_grove_{i}b', coll, tuple(base + Vector(ch[-1][:3])), scale=ch[-1][3],
              extras={'dir': [round(tip.x, 4), round(tip.z, 4), round(-tip.y, 4)]})

    add_crown(coll, base, CANOPIES)
    charms(coll, base)
    hd = heading(-45)
    side = Vector((-hd.y, hd.x, 0))
    view(coll, 'creative', tuple(base + hd * 13.5 + side * 1.0 + Vector((0, 0, 4.2))),
         tuple(base + hd * 1.4 + Vector((0, 0, 3.6))))
    return [trunk]


def _grown_wood(src, coll, tz, voxel=0.035, close=0.35, target=7400):
    """Fuse the trunk, branches and roots (overlapping tubes) into one continuous surface and return it in a
    fresh Builder, painted as bark. The parts become one signed-distance field; a closing (grow by `close`, shrink
    back) fills every crease where two parts meet, so branches swell out of the trunk with a collar and roots flow
    out of the base; then it's decimated to `target` triangles (about 1.3x the old tubes, with the root details).
    0.35 m was the pick from 0.22 / 0.35 / 0.5: 0.22 left the crotches pinched, 0.5 webbed the crown like a fan."""
    band = max(3, int(math.ceil(close / voxel)) + 3)
    tmp = src.build('Tree_wood', coll)
    ng = bpy.data.node_groups.new('TreeUnion', 'GeometryNodeTree')
    ng.interface.new_socket('Geometry', in_out='INPUT', socket_type='NodeSocketGeometry')
    ng.interface.new_socket('Geometry', in_out='OUTPUT', socket_type='NodeSocketGeometry')
    N, lk = ng.nodes, ng.links
    gi, go = N.new('NodeGroupInput'), N.new('NodeGroupOutput')
    sdf = N.new('GeometryNodeMeshToSDFGrid')
    sdf.inputs['Voxel Size'].default_value = voxel
    sdf.inputs['Band Width'].default_value = band
    lk.new(gi.outputs[0], sdf.inputs['Mesh'])
    g = sdf.outputs[0]
    for dist in ((close, -close) if close else ()):
        o = N.new('GeometryNodeSDFGridOffset')
        o.inputs['Distance'].default_value = dist
        lk.new(g, o.inputs['Grid'])
        g = o.outputs[0]
    tm = N.new('GeometryNodeGridToMesh')
    tm.inputs['Threshold'].default_value = 0.0
    lk.new(g, tm.inputs['Grid'])
    lk.new(tm.outputs[0], go.inputs[0])
    mod = tmp.modifiers.new('Union', 'NODES')
    mod.node_group = ng
    dg = bpy.context.evaluated_depsgraph_get()
    dense = sum(len(p.vertices) - 2 for p in tmp.evaluated_get(dg).data.polygons)
    dec = tmp.modifiers.new('Budget', 'DECIMATE')
    dec.ratio = min(1.0, target / max(1, dense))
    dg = bpy.context.evaluated_depsgraph_get()
    ev = tmp.evaluated_get(dg)
    me = ev.to_mesh()
    out = Builder()
    vs = [out.bm.verts.new(v.co) for v in me.vertices]
    for poly in me.polygons:
        try:
            out.bm.faces.new([vs[i] for i in poly.vertices])
        except ValueError:   # decimation can fold a thin tip into a doubled face: keep one
            pass
    ev.to_mesh_clear()
    old = tmp.data
    bpy.data.objects.remove(tmp)
    bpy.data.meshes.remove(old)
    bpy.data.node_groups.remove(ng)
    print(f'[tree] wood: {dense} tris from the field -> {len(out.bm.faces)} faces')
    # bark: darker at the base, lighter up the trunk, moss where it meets the ground
    rng = random.Random(19)
    mi = out.slot('M_Bark')
    for f in out.bm.faces:
        f.material_index = mi
        f.smooth = True
        fc = f.calc_center_median()
        c = mix(PAL['bark_dark'], PAL['bark'], max(0.0, min(1.0, (fc.z - tz + 0.4) / 3.0)))
        c = mix(c, PAL['moss'], 0.28 * max(0.0, 1.0 - (fc.z - H(fc.x, fc.y)) / 0.55))
        k = 1.0 + rng.uniform(-0.05, 0.05)
        for lp in f.loops:
            lp[out.col] = (c[0] * k, c[1] * k, c[2] * k, 1.0)
    return out


def _branch_point(chain_idx, t):
    """Point along a branch chain (t in 0..1) in tree-local coords."""
    ch = BRANCHES[chain_idx]
    segs = len(ch) - 1
    f = t * segs
    i = min(int(f), segs - 1)
    a, c = Vector(ch[i][:3]), Vector(ch[i + 1][:3])
    return a.lerp(c, f - i)


def swing(coll, base):
    """The swing on the back-right limb, with Selene's nest (blender/lib/swing.py)."""
    def old(d):   # the old swing's colour draws, replayed so every prop built after it keeps its colours
        left, right = base + _branch_point(0, 0.55), base + _branch_point(0, 0.69)
        seat = (left + right) / 2 - Vector((0, 0, 3.6))
        span = right - left
        for anchor in (left, right):
            d.tube([tuple(anchor), (anchor.x, anchor.y, seat.z)], [0.018, 0.018], PAL['rope'], seg=4)
        d.box(tuple(seat), (0.8, 0.32, 0.06), PAL['wood_light'], 'M_Wood', rot=math.atan2(span.y, span.x), bevel=0.015)
    replay(old)
    return grove_swing(coll, [base + _branch_point(c, t) for c, t in SWING_ANCHORS])


def film_lantern(coll, base):
    # The outer limb gives the reel its own silhouette to the left of the photos.
    top = base + _branch_point(3, 0.80)
    low = top - Vector((0, 0, 2.30))
    b, g = Builder(), Builder()
    b.tube([tuple(top), tuple(low + Vector((0, 0, 0.32)))], [0.015, 0.015], PAL['rope'], seg=4)
    g.cyl(tuple(low - Vector((0, 0, 0.3))), 0.26, 0.26, 0.6, PAL['glow'], 'M_Glow', seg=6, jit=0, smooth=False)
    b.cyl(tuple(low + Vector((0, 0, 0.28))), 0.3, 0.3, 0.056, PAL['wood_dark'], 'M_Wood', seg=6, smooth=False)
    b.cyl(tuple(low - Vector((0, 0, 0.34))), 0.3, 0.3, 0.06, PAL['wood_dark'], 'M_Wood', seg=6, smooth=False)
    reel = Matrix.Translation(low + Vector((0.0, -0.34, -0.02))) @ Matrix.Rotation(R(90), 4, 'X')
    b.cyl((0, 0, -0.03), 0.24, 0.24, 0.06, PAL['black'], seg=18, mtx=reel)
    for k in range(3):
        a = k * math.tau / 3
        b.cyl((math.cos(a) * 0.12, math.sin(a) * 0.12, 0.02), 0.055, 0.055, 0.03, PAL['metal'], seg=8, mtx=reel)
    b.cyl((0, 0, 0.02), 0.04, 0.04, 0.04, PAL['brass'], seg=8, mtx=reel)
    film_details(b, low, reel)
    pivot = empty('Film_Pivot', coll, tuple(top), extras={'hotspot': 'video', 'sway': 0.06})
    facing = Matrix.Rotation(R(56), 4, 'Z')
    for part in (b.build('Charm_Film', coll, origin=tuple(top)),
                 g.build('Charm_Film_Glow', coll, origin=tuple(top), extras={'glow': 1})):
        part.data.transform(facing)
        part.parent = pivot
        part.location = (0, 0, 0)
    empty('Lantern_film', coll, tuple(low))
    look = low + Vector((0, 0, 0.23))
    view(coll, 'video', tuple(look + heading(-62) * 3.6 + Vector((0, 0, 0.05))), tuple(look))


def charms(coll, base):
    # --- photography: polaroids pegged on a string between the two front branches
    b = Builder()
    pg = Builder()
    pa = base + _branch_point(0, 0.42) + Vector((0, 0, -0.35))
    pb = base + _branch_point(3, 0.45) + Vector((0, 0, -0.35))
    pts, rad = [], []
    for k in range(17):
        t = k / 16
        q = pa.lerp(pb, t) - Vector((0, 0, 0.75 * math.sin(math.pi * t)))
        pts.append(tuple(q))
        rad.append(0.018)
    b.tube(pts, rad, PAL['rope'], seg=6)
    drop = Vector((0, 0, 0.35))
    garland_tie(b, pa + drop, pa)
    garland_tie(b, pb + drop, pb)
    span = pa - pb
    ang = math.atan2(span.y, span.x)
    out_dir = (Matrix.Rotation(ang, 4, 'Z').to_3x3() @ Vector((0, -1, 0))).normalized()
    wire_pts = []
    for k in range(17):
        t = k / 16
        q = pa.lerp(pb, t) - Vector((0, 0, 0.75 * math.sin(math.pi * t)))
        wire_pts.append(tuple(q + out_dir * 0.055 + Vector((0, 0, 0.085))))
    b.tube(wire_pts, [0.007] * len(wire_pts), PAL['black'], seg=4, jit=0)
    bulb_colors = (srgb('#ffc888'), srgb('#ffe0a8'), srgb('#ffd29a'))
    for bi, t in enumerate((0.10, 0.26, 0.42, 0.58, 0.74, 0.90)):
        top_pt = pa.lerp(pb, t) - Vector((0, 0, 0.75 * math.sin(math.pi * t))) + out_dir * 0.055 + Vector((0, 0, 0.085))
        cap_pt = top_pt - Vector((0, 0, 0.018))
        bulb_pt = cap_pt - Vector((0, 0, 0.028))
        b.tube([tuple(top_pt), tuple(cap_pt)], [0.005, 0.005], PAL['black'], seg=4, jit=0)
        b.cyl(tuple(cap_pt), 0.014, 0.014, 0.018, PAL['brass'], seg=6, jit=0)
        pg.ico(bulb_pt, 0.036, bulb_colors[bi % len(bulb_colors)], 'M_Glow', sub=1, jit=0)
    for i, t in enumerate((0.18, 0.34, 0.5, 0.66, 0.82)):
        q = pa.lerp(pb, t) - Vector((0, 0, 0.75 * math.sin(math.pi * t)))
        tilt = RNG.uniform(-0.12, 0.12)
        F = Matrix.Translation(q) @ Matrix.Rotation(ang, 4, 'Z') @ Matrix.Rotation(tilt, 4, 'Y')
        b.box((0, 0, -0.27), (0.42, 0.025, 0.5), PAL['white'], 'M_Plaster', mtx=F, jit=0.02)
        b.box((0, -0.016, -0.23), (0.32, 0.01, 0.32), PAL['rock_dark'], jit=0, mtx=F)     # square photo backing
        b.box((0, 0, 0.0), (0.05, 0.06, 0.12), PAL['wood_light'], 'M_Wood', mtx=F)          # clothes peg
        photo_details(b, F, i)
        # where the app puts the photo texture (faces the camera side: -Y local)
        e = empty(f'Slot_photo_{i}', coll, tuple(F @ Vector((0, -0.024, -0.23))))
        e.rotation_euler = (F.to_euler())
    b.build('Charm_Photos', coll, extras={'hotspot': 'photography'})
    pg.build('Charm_Photos_Glow', coll, extras={'hotspot': 'photography', 'glow': 1})

    film_lantern(coll, base)

    # --- studio: a stump table (plain scenery) with a music box, an open journal and an ink pot; a guitar and a viola beside it
    x, y = L.STUDIO_NOOK
    z = H(x, y)
    M = frame(x, y, -45, z)
    b = Builder()
    b.cyl((0, 0, -0.2), 0.55, 0.48, 0.95, PAL['bark'], 'M_Wood', seg=12, mtx=M)
    b.cyl((0, 0, 0.75), 0.5, 0.5, 0.02, PAL['wood_light'], 'M_Wood', seg=16, mtx=M)
    # the old music box's colour draws, replayed so every prop built after it keeps its colours
    replay(lambda d: (d.box((0.05, -0.18, 0.88), (0.28, 0.36, 0.22), PAL['wood'], 'M_Wood', bevel=0.02, mtx=M),
                      d.slab((-0.14, 0.99), (-0.3, 1.2), 0.36, 0.03, PAL['wood_dark'], 'M_Wood',
                             mtx=M @ Matrix.Translation((0.05, -0.18, 0))),
                      d.cyl((0, 0, 0), 0.02, 0.02, 0.14, PAL['brass'], seg=6, rot=Matrix.Rotation(R(90), 4, 'X'),
                            mtx=M @ Matrix.Translation((0.05, 0.0, 0.88)))))
    # the ink pot and quill, moved behind the box where the guitar's head doesn't hide them
    b.cyl((-0.33, -0.15, 0.77), 0.05, 0.04, 0.09, PAL['black'], seg=8, mtx=M)
    b.cyl((-0.33, -0.15, 0.86), 0.006, 0.006, 0.22, PAL['white'], seg=4, mtx=M)
    b.build('Studio_Stump', coll, weld=False)
    # the music box is its own object so hovering and clicking in the studio close-up only cover the box
    mb, mg = Builder(), Builder()
    music_box(mb, mg, M, coll)   # blender/lib/music_corner.py: open lid, comb, a turning pin cylinder and crank
    mb.build('Charm_MusicBox', coll, extras={'hotspot': 'studio'}, weld=False)
    mg.build('Charm_MusicBox_Glow', coll, extras={'hotspot': 'studio', 'glow': 1})
    # the open journal is its own object, so it can be clicked on its own (task 44: it opens the diary)
    jb = Builder()
    studio_details(jb, M)
    jb.build('Charm_Journal', coll, extras={'hotspot': 'writing', 'group': 'studio'})
    # a little wind chime mounted on a tree-fixed timber post with hanging warm lights (clickable from afar, not in `studio`)
    cb, cg = Builder(), Builder()
    ang_post = math.radians(32)
    dir_out = Vector((math.cos(ang_post), math.sin(ang_post), 0))
    side_post = Vector((-dir_out.y, dir_out.x, 0))
    mount_z = base.z + 3.25
    surf = Vector((base.x, base.y, mount_z)) + dir_out * 1.0
    tree_ob = bpy.data.objects.get('Tree')
    if tree_ob:
        ok, hit_loc, _, _ = tree_ob.ray_cast(Vector((base.x, base.y, mount_z)) + dir_out * 3.0, -dir_out, distance=4.0)
        if ok:
            surf = hit_loc
    P = Matrix((
        (dir_out.x, side_post.x, 0, surf.x),
        (dir_out.y, side_post.y, 0, surf.y),
        (0, 0, 1, surf.z),
        (0, 0, 0, 1),
    ))
    # Horizontal timber arm rooted inside the trunk, bark collar flange, knee brace, and brass bolts
    cb.beam((-0.34, 0, 0), (0.84, 0, 0), 0.11, 0.09, PAL['wood'], 'M_Wood', mtx=P, bevel=0.015)
    cb.box((-0.05, 0, 0), (0.14, 0.15, 0.20), PAL['wood_dark'], 'M_Wood', bevel=0.012, jit=0, mtx=P)
    cb.beam((-0.34, 0, -0.52), (0.44, 0, -0.02), 0.085, 0.075, PAL['wood_dark'], 'M_Wood', mtx=P, bevel=0.01)
    cb.ico(P @ Vector((0.86, 0, 0)), 0.042, PAL['wood_dark'], 'M_Wood', sub=1, jit=0)
    for bx in (0.10, 0.43):
        for bs in (-0.056, 0.056):
            cb.ico(P @ Vector((bx, bs, 0)), 0.014, PAL['brass'], sub=1, jit=0)

    # Hanging wind chime clear of the trunk beneath P @ (0.52, 0, -0.05)
    chime_top = P @ Vector((0.52, 0, -0.05))
    cb.cyl(tuple(chime_top), 0.024, 0.024, 0.026, PAL['brass'], seg=8, jit=0)
    cb.tube([tuple(chime_top), tuple(chime_top - Vector((0, 0, 0.18)))], [0.01, 0.01], PAL['rope'], seg=4)
    cb.cyl(tuple(chime_top - Vector((0, 0, 0.20))), 0.165, 0.165, 0.032, PAL['wood_dark'], 'M_Wood', seg=12)
    cb.cyl(tuple(chime_top - Vector((0, 0, 0.182))), 0.172, 0.172, 0.010, PAL['brass'], seg=12, jit=0)
    for k in range(5):
        a = k * math.tau / 5
        p = chime_top + Vector((math.cos(a) * 0.12, math.sin(a) * 0.12, -0.52 - 0.075 * k))
        length = 0.28 + 0.048 * k
        cb.cyl(tuple(p), 0.02, 0.02, length, PAL['brass'], seg=8)
        cb.tube([p + Vector((0, 0, length - 0.024)),
                 Vector((p.x, p.y, chime_top.z - 0.18))], [0.007, 0.007], PAL['rope'], seg=5, jit=0)
    # Central clapper cord & wooden striker
    cb.tube([tuple(chime_top - Vector((0, 0, 0.20))), tuple(chime_top - Vector((0, 0, 0.52)))], [0.006, 0.006], PAL['rope'], seg=4, jit=0)
    cb.cyl(tuple(chime_top - Vector((0, 0, 0.53))), 0.045, 0.045, 0.02, PAL['wood'], 'M_Wood', seg=8, jit=0)

    # Warm lights hanging off both the post tip and the chime disc
    tip_hook = P @ Vector((0.79, 0, -0.04))
    tip_bulb = tip_hook - Vector((0, 0, 0.14))
    cb.tube([tuple(tip_hook), tuple(tip_bulb + Vector((0, 0, 0.04)))], [0.005, 0.005], PAL['black'], seg=4, jit=0)
    cb.cyl(tuple(tip_bulb + Vector((0, 0, 0.042))), 0.018, 0.022, 0.022, PAL['brass'], seg=6, jit=0)
    cg.ico(tip_bulb, 0.045, srgb('#ffc980'), 'M_Glow', sub=1, jit=0)
    # Center warm glow tucked just under the chime disc illuminating the brass tubes
    cg.ico(chime_top - Vector((0, 0, 0.26)), 0.038, srgb('#ffd99a'), 'M_Glow', sub=1, jit=0)
    # Three staggered mini drop lights off the chime outer rim
    for j, (gap_idx, drop_len) in enumerate(((0, 0.13), (2, 0.23), (4, 0.17))):
        la = (gap_idx + 0.5) * math.tau / 5
        rim = chime_top + Vector((math.cos(la) * 0.155, math.sin(la) * 0.155, -0.21))
        lb = rim - Vector((0, 0, drop_len))
        cb.tube([tuple(rim), tuple(lb + Vector((0, 0, 0.024)))], [0.004, 0.004], PAL['black'], seg=4, jit=0)
        cb.cyl(tuple(lb + Vector((0, 0, 0.026))), 0.012, 0.012, 0.015, PAL['brass'], seg=6, jit=0)
        cg.ico(lb, 0.029, srgb('#ffd188' if j % 2 == 0 else '#ffe2a6'), 'M_Glow', sub=1, jit=0)
    cb.build('Charm_Chime', coll, extras={'hotspot': 'studio', 'outside_only': 'studio'}, weld=False)
    cg.build('Charm_Chime_Glow', coll, extras={'hotspot': 'studio', 'glow': 1, 'outside_only': 'studio'})
    guitar(coll, M)
    viola(coll, M, lambda lx, ly: H(*(M @ Vector((lx, ly, 0))).xy) - M.translation.z)

    # --- games: a little arcade cabinet among the roots (blender/lib/arcade.py)
    x, y = L.ARCADE
    M = frame(x, y, -30)

    def old_cabinet(b):   # the previous cabinet's colour draws, replayed so every prop built after it keeps its colours
        g = Builder()
        body = PAL['blue']
        b.box((0, 0, 0.85), (0.75, 0.82, 1.7), body, bevel=0.03, mtx=M)
        for sy in (-1, 1):
            b.box((0.0, sy * 0.43, 0.85), (0.8, 0.05, 1.74), PAL['pink'], bevel=0.015, mtx=M)
        b.slab((0.36, 0.95), (0.55, 1.0), 0.72, 0.18, PAL['black'], mtx=M)                          # control deck
        b.cyl((0.46, -0.15, 1.12), 0.025, 0.025, 0.12, PAL['black'], seg=6, mtx=M)
        for k in range(3):
            b.cyl((0.5, 0.05 + k * 0.1, 1.1), 0.03, 0.03, 0.04, [PAL['brass'], PAL['teal'], PAL['pink']][k], seg=8, mtx=M)
        g.box((0.39, 0, 1.38), (0.02, 0.58, 0.46), PAL['screen'], 'M_Glow', jit=0, mtx=M)          # screen
        g.box((0.3, 0, 1.6 + 0.02), (0.18, 0.72, 0.14), PAL['pink'], 'M_Glow', jit=0, mtx=M)       # marquee
        b.box((0.1, 0, 1.73), (0.75, 0.84, 0.06), PAL['blue'], mtx=M)
        arcade_details(b, M)
        g.bm.free()
    replay(old_cabinet)
    b, g = Builder(), Builder()
    S = cabinet(b, g, M)
    stool(b, M, lambda lx, ly: H(*(M @ Vector((lx, ly, 0))).xy) - M.translation.z)
    e = empty('Slot_arcade', coll, tuple(S.translation))   # the screen's centre; x out of it
    e.rotation_euler = S.to_euler()
    b.build('Charm_Arcade', coll, extras={'hotspot': 'games'})
    g.build('Charm_Arcade_Glow', coll, extras={'hotspot': 'games', 'glow': 1})

    swing(coll, base)

    # camera views for the four charms
    hd = heading(-45)
    side = Vector((-hd.y, hd.x, 0))
    photos_mid = pa.lerp(pb, 0.5) - Vector((0, 0, 0.9))
    view(coll, 'photography', tuple(photos_mid + hd * 4.6 + Vector((0, 0, 0.5))), tuple(photos_mid))
    nook = Vector((L.STUDIO_NOOK[0], L.STUDIO_NOOK[1], H(*L.STUDIO_NOOK) + 0.9))
    # from round the path side, clear of the lamp post in front of the stump, so the guitar and viola show too
    # framed with room above and below: the island bobs +-0.22 m under the parked camera
    view(coll, 'studio', tuple(nook + hd * 1.25 + side * 2.4 + Vector((0, 0, 1.3))),
         tuple(nook + hd * 0.12 + side * 0.05 + Vector((0, 0, -0.28))))
    arc = Vector((L.ARCADE[0], L.ARCADE[1], H(*L.ARCADE) + 1.2))
    view(coll, 'games', tuple(arc + heading(-30) * 3.6 + Vector((0, 0, 0.6))), tuple(arc))


# ====================================================================== small trees, bushes, rocks

TREE_N = [0]


def small_tree(b, coll, x, y, s, z=None, tag='tree'):
    z = H(x, y) if z is None else z
    TREE_N[0] += 1
    tid = f't{TREE_N[0]}'
    lean = Vector((RNG.uniform(-0.3, 0.3), RNG.uniform(-0.3, 0.3), 0))
    pts = [(x, y, z - 0.3), (x + lean.x * 0.3, y + lean.y * 0.3, z + 1.2 * s), (x + lean.x, y + lean.y, z + 2.6 * s)]
    b.tube(pts, [0.32 * s, 0.24 * s, 0.14 * s], PAL['bark'], 'M_Wood', seg=7)
    side = Vector((RNG.uniform(-1, 1), RNG.uniform(-1, 1), 0)).normalized()
    twig = Vector(pts[1]) + side * 0.9 * s + Vector((0, 0, 0.9 * s))
    b.tube([pts[1], tuple(twig)], [0.12 * s, 0.06 * s], PAL['bark'], 'M_Wood', seg=6)
    empty(f'Anchor_{tid}_0', coll, pts[2], scale=0.14 * s)
    empty(f'Anchor_{tid}_1', coll, tuple(twig), scale=0.06 * s)
    c = Vector((x + lean.x, y + lean.y, z + 3.3 * s))
    blobs = [(c, 1.7 * s), (c + Vector((0.8, 0.3, -0.5)) * s, 1.25 * s), (c + Vector((-0.7, -0.4, -0.4)) * s, 1.3 * s),
             (c + Vector((0.1, 0.2, 0.9)) * s, 1.2 * s)]
    for i, (p, r) in enumerate(blobs):
        empty(f'Canopy_{tid}_{i}', coll, tuple(p), scale=r)
        proxy_sphere(coll, tuple(p), r * 0.8)


def bushes(coll):
    for i, (x, y, s) in enumerate(L.BUSHES):
        z = H(x, y)
        for k in range(3):
            off = Vector((RNG.uniform(-0.7, 0.7), RNG.uniform(-0.7, 0.7), 0)) * s
            r = s * RNG.uniform(0.7, 1.0)
            p = (x + off.x, y + off.y, z + r * 0.55)
            empty(f'Bush_{i}_{k}', coll, p, scale=r)
            proxy_sphere(coll, p, r * 0.75)


def rock(b, x, y, z, s, rng=RNG, moss=True):
    p = Vector((x, y, z))
    faces = b.ico(tuple(p), s, PAL['rock'], 'M_Rock', sub=1, scale=(1.0, rng.uniform(0.75, 1.1), rng.uniform(0.55, 0.9)),
                  noise_amt=0.22, jit=0.08)
    for f in faces:
        up = f.normal.z if f.normal.length > 0 else 0
        for lp in f.loops:
            c = mix(PAL['rock_warm'], PAL['rock_cool'], rng.random() * 0.5)
            if moss and lp.vert.co.z > p.z + s * 0.25:
                c = mix(c, PAL['moss'], 0.7)
            lp[b.col] = c


def rocks(coll):
    b = Builder()
    _scatter_rocks(b)
    b.build('Rocks', coll)


def _scatter_rocks(b):
    rng = random.Random(9)
    spots, out = 0, []
    while spots < 22:
        a = rng.uniform(0, math.tau)
        r = rng.uniform(5.0, 13.8)
        x, y = math.cos(a) * r, math.sin(a) * r
        if T.path_mask(x, y) > 0.05 or any(math.hypot(x - sx, y - sy) < sr + 0.8 for sx, sy, sr in T.SITES):
            continue
        if math.hypot(x - L.POND[0], y - L.POND[1]) < L.POND[2] + 0.6 or math.hypot(x - L.TREE[0], y - L.TREE[1]) < 3.2:
            continue
        s = rng.uniform(0.25, 0.7) if spots > 3 else rng.uniform(0.9, 1.4)
        rock(b, x, y, H(x, y) + s * 0.15, s, rng)
        out.append((x, y, s))
        spots += 1
    # stepping stones from the path to the pond and around the bank
    for k, (x, y) in enumerate([(-1.0, -6.3), (-0.4, -7.0), (0.7, -7.7), (-4.2, -8.9), (-3.9, -10.0)]):
        b.cyl((x, y, H(x, y) - 0.06), 0.32, 0.3, 0.13, PAL['stone'], 'M_Stone', seg=8, smooth=False)
    # a big standing rock on the back-left hill
    x, y = -10.6, 7.0
    rock(b, x, y, H(x, y) + 0.8, 1.9, rng)
    rock(b, x + 1.5, y - 1.2, H(x + 1.5, y - 1.2) + 0.3, 0.9, rng)
    return out


def edge_decor(coll):
    b, g = Builder(), Builder()
    for i, (x, y, kind) in enumerate(L.EDGE_DECOR):
        hz = H(x, y)
        if kind == 'lantern':  # a stone lantern
            b.box((x, y, hz + 0.2), (0.7, 0.7, 0.4), PAL['stone'], 'M_Stone', bevel=0.05)
            b.cyl((x, y, hz + 0.4), 0.16, 0.16, 0.8, PAL['stone'], 'M_Stone', seg=8, smooth=False)
            b.box((x, y, hz + 1.3), (0.65, 0.65, 0.2), PAL['stone'], 'M_Stone', bevel=0.05)
            g.box((x, y, hz + 1.62), (0.42, 0.42, 0.42), PAL['glow'], 'M_Glow', jit=0)
            b.cyl((x, y, hz + 1.84), 0.62, 0.05, 0.42, PAL['stone_dark'], 'M_Stone', seg=4, smooth=False)
            empty(f'Lantern_edge{i}', coll, (x, y, hz + 1.62))
            rock(b, x + 1.2, y - 0.6, H(x + 1.2, y - 0.6) + 0.1, 0.5)
        elif kind in ('tree', 'tree_small'):
            small_tree(b, coll, x + 0.3, y, 1.2 if kind == 'tree' else 0.8)
            rock(b, x - 1.1, y + 0.8, H(x - 1.1, y + 0.8) + 0.1, 0.45)
        elif kind == 'bench':
            b.box((x, y, hz + 0.45), (1.2, 0.4, 0.07), PAL['wood_light'], 'M_Wood', rot=R(-45), bevel=0.02)
            for s in (-0.45, 0.45):
                b.box((x + s * 0.7, y + s * 0.7, hz + 0.22), (0.1, 0.36, 0.44), PAL['wood_dark'], 'M_Wood', rot=R(-45))
            for k in range(2):
                p = (x - 0.6 + k * 1.3, y + 0.7 - k * 0.2, hz + 0.35)
                empty(f'Bush_edge{i}_{k}', coll, p, scale=0.5)
        else:
            rock(b, x, y, hz + 0.2, 0.8)
            rock(b, x + 0.7, y + 0.5, H(x + 0.7, y + 0.5) + 0.1, 0.4)
    b.build('Edge_Decor', coll)
    g.build('Edge_Decor_Glow', coll, extras={'glow': 1})


def extras(coll, posts):
    b, g = Builder(), Builder()
    rng = random.Random(21)
    build_fairy_lights(b, g, posts, H)
    # windmill yard: hay bales + wheelbarrow + a sack pile
    for (x, y, rot) in ((5.6, 9.0, 20), (6.2, 10.2, -15), (5.9, 9.6, 80)):
        z = H(x, y)
        b.cyl((0, 0, 0), 0.5, 0.5, 0.9, PAL['brass'], seg=10, rot=Matrix.Rotation(R(90), 4, 'X'),
              mtx=frame(x, y, rot, z + 0.42) @ Matrix.Translation((0, 0.45, 0)))
    x, y = 6.0, 9.6
    b.cyl((0, 0, 0), 0.5, 0.5, 0.9, PAL['brass'], seg=10, rot=Matrix.Rotation(R(90), 4, 'X'),
          mtx=frame(x, y, 45, H(x, y) + 1.3) @ Matrix.Translation((0, 0.45, 0)))
    x, y = 1.2, 9.0
    M = frame(x, y, 200)
    b.box((0, 0, 0.55), (1.0, 0.7, 0.32), PAL['wood'], 'M_Wood', bevel=0.03, mtx=M)
    b.cyl((0, 0, 0), 0.24, 0.24, 0.08, PAL['wood_dark'], 'M_Wood', seg=10, rot=Matrix.Rotation(R(90), 4, 'X'),
          mtx=M @ Matrix.Translation((0.55, 0.04, 0.26)))
    for s2 in (-1, 1):
        b.beam((0.4, s2 * 0.3, 0.38), (-1.0, s2 * 0.34, 0.62), 0.06, 0.06, PAL['wood_dark'], mtx=M)
        b.beam((-0.25, s2 * 0.28, 0.0), (-0.25, s2 * 0.28, 0.4), 0.06, 0.06, PAL['wood_dark'], mtx=M)
    for k in range(4):
        b.ico(tuple(M @ Vector((rng.uniform(-0.3, 0.3), rng.uniform(-0.2, 0.2), 0.78))), 0.14,
              [PAL['red'], PAL['brass'], PAL['roof']][k % 3], sub=1)
    # beehives by the garden
    for k, (x, y) in enumerate(((-12.6, -5.2), (-12.0, -6.3))):
        z = H(x, y)
        M = frame(x, y, 30 + k * 20, z)
        b.box((0, 0, 0.25), (0.6, 0.6, 0.5), PAL['wood_dark'], 'M_Wood', mtx=M)
        for j in range(3):
            b.box((0, 0, 0.62 + j * 0.24), (0.56, 0.56, 0.22), mix(PAL['cream'], PAL['brass'], 0.3 * (j % 2)), 'M_Wood',
                  bevel=0.02, mtx=M)
        b.cyl((0, 0, 1.3), 0.5, 0.02, 0.28, PAL['roof_teal'], 'M_Roof', seg=4, mtx=M @ Matrix.Rotation(R(45), 4, 'Z'))
    # the old picnic on the back-left hill: its colour draws, replayed so every prop built after it keeps its
    # colours. An outdoor chess table stands there now (blender/lib/chess.py).
    x, y = -7.4, 9.2
    z = H(x, y)
    M = frame(x, y, -30, z + 0.03)

    def picnic(d):
        for i in range(4):
            for j in range(4):
                c = PAL['red'] if (i + j) % 2 else PAL['cream']
                d.box((-0.75 + i * 0.5, -0.75 + j * 0.5, 0.0), (0.5, 0.5, 0.03), c, jit=0.02, mtx=M)
        d.box((0.3, 0.2, 0.18), (0.5, 0.34, 0.3), PAL['wood_light'], 'M_Wood', bevel=0.03, mtx=M)
        d.beam((0.06, 0.2, 0.33), (0.54, 0.2, 0.33), 0.04, 0.12, PAL['wood_dark'], mtx=M)
        d.cyl((-0.4, -0.3, 0.02), 0.08, 0.08, 0.2, PAL['teal'], seg=8, mtx=M)
        for k in range(3):
            d.ico(tuple(M @ Vector((-0.1 + k * 0.15, -0.45, 0.08))), 0.07, [PAL['red'], PAL['brass'], PAL['pink']][k], sub=1)
    replay(picnic)
    chess_table(coll, frame(*L.CHESS, CHESS_HEADING), lambda sid, cam, look: view(coll, sid, cam, look))
    # low dry-stone walls following the rim on the front-right
    for a0, a1 in ((-38, -8), (12, 36)):
        n = 18
        for k in range(n):
            a = math.radians(a0 + (a1 - a0) * k / n)
            r = T.edge_r(a) - 1.1
            x, y = math.cos(a) * r, math.sin(a) * r
            z = H(x, y)
            for lvl in range(2):
                b.box((x, y, z + 0.14 + lvl * 0.24), (0.55, 0.42, 0.26), mix(PAL['stone'], PAL['stone_dark'], rng.random()),
                      'M_Stone', rot=a + math.pi / 2 + rng.uniform(-0.15, 0.15), bevel=0.06, jit=0.05)
    # mushrooms among the roots and by the rocks
    for k in range(16):
        a = rng.uniform(0, math.tau)
        r = rng.uniform(1.6, 3.6)
        x, y = L.TREE[0] + math.cos(a) * r, L.TREE[1] + math.sin(a) * r
        if math.hypot(x - L.ARCADE[0], y - L.ARCADE[1]) < 1.0 or math.hypot(x - L.STUDIO_NOOK[0], y - L.STUDIO_NOOK[1]) < 1.0:
            continue
        z = H(x, y)
        s2 = rng.uniform(0.6, 1.3)
        b.cyl((x, y, z - 0.05), 0.04 * s2, 0.035 * s2, 0.22 * s2, PAL['cream'], seg=6)
        b.cyl((x, y, z + 0.15 * s2), 0.13 * s2, 0.02, 0.1 * s2, PAL['red'] if k % 3 else PAL['brass'], seg=7)
    # pond: a little plank dock and stepping stones across the stream
    px, py, pr = L.POND
    M = frame(px + pr * 0.6, py + pr * 0.55, -40, T.pond_level() + 0.12)
    for k in range(6):
        b.box((k * 0.3, 0, 0), (0.27, 0.9, 0.06), PAL['wood_light'], 'M_Wood', jit=0.08, mtx=M)
    for k in (0, 1.5):
        for s2 in (-1, 1):
            b.box((k, s2 * 0.4, -0.3), (0.1, 0.1, 0.7), PAL['wood_dark'], 'M_Wood', mtx=M)
    x, y = px - pr - 0.9, py + 0.6
    M = frame(x, y, 0)
    # Preserve the removed garden bench's colour draws for the following scenery.
    def old_garden_bench(d):
        d.box((0, 0, 0.42), (0.42, 1.3, 0.07), PAL['wood_light'], 'M_Wood', bevel=0.02, mtx=M)
        for s2 in (-0.5, 0.5):
            d.box((0, s2, 0.2), (0.38, 0.08, 0.4), PAL['wood_dark'], 'M_Wood', mtx=M)
    replay(old_garden_bench)
    for (x, y) in ((-2.95, -12.9), (-2.1, -13.1), (-2.55, -12.4)):
        b.cyl((x, y, H(x, y) - 0.05), 0.24, 0.22, 0.2, PAL['stone'], 'M_Stone', seg=7)
    # a sawhorse + plank by the workshop
    x, y = 10.6, 1.9
    M = frame(x, y, 70)
    for s2 in (-0.5, 0.5):
        for t2 in (-1, 1):
            b.beam((s2, t2 * 0.25, 0.0), (s2, 0.0, 0.7), 0.06, 0.06, PAL['wood_dark'], mtx=M)
    b.beam((-0.65, 0, 0.72), (0.65, 0, 0.72), 0.08, 0.08, PAL['wood'], mtx=M)
    b.box((0.1, 0.05, 0.8), (1.9, 0.3, 0.05), PAL['wood_light'], 'M_Wood', rot=R(5), mtx=M)
    # little flower beds edged with stones along the main path
    for (x, y) in ((6.2, -7.4), (2.6, -5.0), (-4.2, -0.4), (5.0, 3.8)):
        z = H(x, y)
        for k in range(9):
            a = k / 9 * math.tau
            b.ico((x + math.cos(a) * 0.62, y + math.sin(a) * 0.48, z + 0.02), 0.13, PAL['stone'], 'M_Stone', sub=1,
                  scale=(1, 1, 0.6), noise_amt=0.15)
        b.cyl((x, y, z - 0.1), 0.55, 0.55, 0.16, PAL['dirt_dark'], 'M_Ground', seg=10)
        empty(f'Flowerbed_{len([o for o in coll.objects if o.name.startswith("Flowerbed_")])}', coll, (x, y, z + 0.06), scale=0.55)
    b.build('Extras', coll)
    g.build('Extras_Glow', coll, extras={'glow': 1})

# ====================================================================== the island's underside

def _face_at(tree, th, z, reach=L.ISLAND_R + 14):
    """Where a horizontal ray toward the axis at angle th and height z first meets the island: (point, normal)."""
    d = Vector((math.cos(th), math.sin(th), 0))
    hit = tree.ray_cast(d * reach + Vector((0, 0, z)), -d, reach + 4)
    return (hit[0], hit[1]) if hit[0] is not None else (None, None)


def cliff_details(coll):
    """Outcrops breaking the cliff's silhouette, stalactites under the tapered bottom, and roots draping from the
    turf down the rock face. Built last, with their own random stream, so nothing else moves."""
    rng = random.Random(23)
    tree = terrain_bvh()
    avoid = [math.atan2(math.sin(R(L.PIER[2])), math.cos(R(L.PIER[2]))), math.atan2(-15.4, -2.75)]  # pier, waterfall

    def clear(th, w):
        return all(abs((th - a + math.pi) % math.tau - math.pi) > w for a in avoid)

    top = min(T.height(T.edge_r(a) * math.cos(a), T.edge_r(a) * math.sin(a)) for a in [k * math.tau / 36 for k in range(36)])
    bottom = top - L.ISLAND_DEPTH
    # ---- outcrops: chunky rocks set into the face
    b = Builder()
    for k in range(14):
        th = (k + rng.uniform(-0.3, 0.3)) * math.tau / 14
        if not clear(th, R(10)):
            continue
        z = top - rng.uniform(1.3, 6.0)
        p, n = _face_at(tree, th, z)
        if p is None:
            continue
        s = rng.uniform(0.7, 1.3)
        c = p + Vector((n.x, n.y, 0)).normalized() * s * 0.35
        rock(b, c.x, c.y, c.z, s, rng=rng, moss=True)
    # ---- stalactites hanging under the lower half
    for k in range(9):
        th = rng.uniform(0, math.tau)
        z = bottom + rng.uniform(3.5, 8.5)
        p, n = _face_at(tree, th, z)
        if p is None:
            continue
        ln, r = rng.uniform(1.0, 2.4), rng.uniform(0.28, 0.5)
        base = p - Vector((n.x, n.y, 0)).normalized() * r * 0.6
        b.cyl((base.x, base.y, z - ln), 0.03, r, ln + 0.25, mix(PAL['rock_dark'], PAL['rock_cool'], rng.random()), 'M_Rock', seg=6,
              jit=0.06)
    b.build('Cliff_Outcrops', coll)
    # ---- roots draping from the turf down over the rock
    b = Builder()
    n_roots = 64
    for k in range(n_roots):
        th = (k + rng.uniform(-0.4, 0.4)) * math.tau / n_roots
        if not clear(th, R(9)):
            continue
        er = T.edge_r(th)
        d = Vector((math.cos(th), math.sin(th), 0))
        h0 = T.height(er * d.x, er * d.y)
        start = d * (er + 0.18) + Vector((0, 0, h0 - 0.38))      # inside the turf's overhang
        pts, rad = [tuple(start)], [0.035]
        length = rng.uniform(0.5, 1.4)
        drift = rng.uniform(-0.3, 0.3) / er          # wanders sideways by up to 0.3 m as it hangs
        steps = 6
        for j in range(1, steps + 1):
            t = j / steps
            z = h0 - 0.75 - length * t
            th_j = th + drift * t
            # hang free under the turf's overhang, never closer than 7 cm to the rock (checked half a step
            # above and below too, so no segment cuts through a bulging facet)
            rf = 0.0
            for dz in (-length / steps / 2, 0.0, length / steps / 2):
                p, _ = _face_at(tree, th_j, z + dz)
                if p is not None:
                    rf = max(rf, Vector((p.x, p.y)).length)
            if rf == 0.0:
                break
            r = max(er + 0.12 - 0.12 * t, rf + 0.07)
            pts.append((math.cos(th_j) * r, math.sin(th_j) * r, z))
            rad.append(0.032 * (1 - t) + 0.007)
        if len(pts) < 3:
            continue
        b.tube(pts, rad, mix(PAL['bark_dark'], PAL['bark'], rng.random() * 0.6), 'M_Wood', seg=4, jit=0.04)
    b.build('Cliff_Roots', coll)


def add_colliders(coll):
    """Exported walk-mode collider empties (task 43a): pure empties, zero bake impact."""
    for ob in [o for o in list(coll.objects) if o.name.startswith('Col_')]:
        bpy.data.objects.remove(ob, do_unlink=True)

    def col_box(name, loc, size, rot_z=0.0, shape='box'):
        o = empty(f'Col_{name}', coll, loc, extras={'shape': shape, 'size': list(size)})
        o.rotation_euler = (0.0, 0.0, rot_z)
        return o

    def col_cyl(name, loc, r, h):
        return empty(f'Col_{name}', coll, loc, extras={'shape': 'cyl', 'radius': float(r), 'height': float(h)})

    # Cottage + fence garden + beehives
    cx, cy, _, cdeg = L.COTTAGE
    Mc = frame(cx, cy, cdeg, dz=-0.12)
    c_body = Mc @ Vector((-0.18, 0.0, 0.0))
    col_box('cottage', tuple(c_body), (4.2, 4.9, 5.2), R(cdeg))
    c_gard = Mc @ Vector((2.6, -4.0, 0.0))
    col_box('garden', tuple(c_gard), (3.15, 2.95, 1.4), R(cdeg))
    for k, (bx, by) in enumerate(((-12.6, -5.2), (-12.0, -6.3))):
        col_cyl(f'hive_{k}', (bx, by, H(bx, by)), 0.55, 1.7)

    # Workshop + sawhorse
    wx, wy, _, wdeg = L.WORKSHOP
    Mw = frame(wx, wy, wdeg)
    w_body = Mw @ Vector((-0.15, 0.0, 0.0))
    col_box('workshop', tuple(w_body), (3.25, 4.35, 3.6), R(wdeg))
    col_box('sawhorse', (10.6, 1.9, H(10.6, 1.9)), (1.85, 0.7, 1.0), R(70))

    # Windmill + hay + wheelbarrow
    wmx, wmy, _, _ = L.WINDMILL
    col_cyl('windmill', (wmx, wmy, H(wmx, wmy) - 0.2), 1.75, 6.6)
    col_cyl('hay', (5.9, 9.6, H(5.9, 9.6)), 1.25, 2.0)
    col_cyl('wheelbarrow', (1.2, 9.0, H(1.2, 9.0)), 0.72, 1.2)

    # Mailbox, signpost, Wishing Tree trunk, studio nook, arcade, chess
    col_cyl('mailbox', (L.MAILBOX[0], L.MAILBOX[1], H(*L.MAILBOX)), 0.55, 1.8)
    pxz, pyz, _ = L.PLAZA
    col_cyl('signpost', (pxz, pyz, H(pxz, pyz)), 0.45, 3.8)
    hd_b = heading(-120)
    col_box('plaza_bench', (pxz - 2.35, pyz - 2.35, H(pxz - 2.35, pyz - 2.35)), (1.58, 0.68, 1.0), math.atan2(hd_b.y, hd_b.x) + math.pi / 2)
    col_cyl('wishing_tree', (L.TREE[0], L.TREE[1], H(*L.TREE)), 1.12, 5.5)
    col_cyl('studio', (L.STUDIO_NOOK[0], L.STUDIO_NOOK[1], H(*L.STUDIO_NOOK)), 0.68, 1.4)
    col_cyl('arcade', (L.ARCADE[0], L.ARCADE[1], H(*L.ARCADE)), 0.75, 2.2)
    col_box('chess', (L.CHESS[0], L.CHESS[1], H(*L.CHESS)), (2.05, 1.15, 1.4), R(CHESS_HEADING))

    # Pier rails (leave the deck open to walk on) + continuous deck floor (prevents hairline raycast gaps between planks)
    px0, py0, pdeg = L.PIER
    hd_p = heading(pdeg)
    sd_p = Vector((-hd_p.y, hd_p.x, 0))
    pz = H(px0, py0)
    col_box('pier_floor', tuple(Vector((px0, py0, 0)) + hd_p * 2.5 + Vector((0, 0, pz + 0.05))), (5.5, 1.75, 0.16), R(pdeg), shape='floor')
    for k, o in enumerate((-0.98, 0.98)):
        c = Vector((px0, py0, 0)) + hd_p * 2.6 + sd_p * o + Vector((0, 0, pz - 0.1))
        col_box(f'pier_rail_{k}', tuple(c), (5.4, 0.26, 1.5), R(pdeg))

    # Pond basin (leave fishing dock reachable) + pond dock floor
    px, py, pr = L.POND
    plvl = T.pond_level()
    col_cyl('pond', (px - 0.28, py - 0.28, plvl - 0.5), 1.95, 1.4)
    Md = frame(px + pr * 0.6, py + pr * 0.55, -40, plvl + 0.12)
    col_box('dock_floor', tuple(Md @ Vector((0.75, 0.0, -0.05))), (1.85, 1.0, 0.16), R(-40), shape='floor')

    # Small trees, edge decor, lanterns, large rocks
    for i, (tx, ty, ts) in enumerate(L.SMALL_TREES):
        col_cyl(f'tree_{i}', (tx, ty, H(tx, ty)), 0.42 * ts, 3.4)
    for i, (lx, ly) in enumerate(L.LANTERNS):
        col_cyl(f'lantern_{i}', (lx, ly, H(lx, ly)), 0.28, 2.5)
    for i, (ex, ey, kind) in enumerate(L.EDGE_DECOR):
        hz = H(ex, ey)
        if kind == 'lantern':
            col_cyl(f'ed_l_{i}', (ex, ey, hz), 0.48, 2.2)
            col_cyl(f'ed_lr_{i}', (ex + 1.2, ey - 0.6, H(ex + 1.2, ey - 0.6)), 0.46, 1.0)
        elif kind in ('tree', 'tree_small'):
            col_cyl(f'ed_t_{i}', (ex + 0.3, ey, H(ex + 0.3, ey)), 0.46, 3.2)
            col_cyl(f'ed_tr_{i}', (ex - 1.1, ey + 0.8, H(ex - 1.1, ey + 0.8)), 0.42, 0.9)
        elif kind == 'bench':
            col_box(f'ed_b_{i}', (ex, ey, hz), (1.28, 0.48, 0.8), R(-45))
        else:
            col_cyl(f'ed_r_{i}', (ex, ey, hz), 0.72, 1.2)
            col_cyl(f'ed_r2_{i}', (ex + 0.7, ey + 0.5, H(ex + 0.7, ey + 0.5)), 0.38, 0.8)

    col_cyl('rock_big0', (-10.6, 7.0, H(-10.6, 7.0)), 1.5, 2.4)
    col_cyl('rock_big1', (-9.1, 5.8, H(-9.1, 5.8)), 0.8, 1.4)
    st_props, st_util = RNG.getstate(), U.RNG.getstate()
    for spots, (rx, ry, s) in enumerate(_scatter_rocks(Builder())):
        if s >= 0.48:
            col_cyl(f'rock_{spots}', (rx, ry, H(rx, ry)), s * 0.72, s * 1.4)
    RNG.setstate(st_props); U.RNG.setstate(st_util)


def build_all(coll, proxy_coll):
    global PROXY_C
    PROXY_C = proxy_coll
    cottage(coll)
    workshop(coll)
    windmill(coll)
    mailbox(coll)
    pier(coll)
    posts = lanterns(coll)
    plaza(coll)
    grove(coll)
    b = Builder()
    for (x, y, s) in L.SMALL_TREES:
        small_tree(b, coll, x, y, s)
    b.build('Trees', coll)
    bushes(coll)
    rocks(coll)
    extras(coll, posts)
    edge_decor(coll)
    cliff_details(coll)
    add_colliders(coll)
    # overview + spirit spawn
    empty('View_overview', coll, (31.0, -31.0, 19.0))
    empty('Look_overview', coll, (0.0, 0.0, 1.0))
    sx, sy = L.TREE[0] + 2.2, L.TREE[1] - 2.6
    empty('Spirit', coll, (sx, sy, H(sx, sy)))
