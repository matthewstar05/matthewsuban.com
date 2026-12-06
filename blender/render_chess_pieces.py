"""Render the chess game's piece sprites (task 41): the island's own low-poly pieces from blender/lib/chess.py.

  blender -b --factory-startup -P blender/render_chess_pieces.py      (npm run chess-pieces)

One transparent sheet, 6 x 2 cells (K Q R B N P; white on top, black below), each piece seen from the front and a
little above, as if you were sitting at the board. Written to blender/out/chess_pieces.png and, as WebP, to
src/assets/chess/pieces.webp, which src/chess/chess.css cuts into squares.
"""
import math
import os
import subprocess
import sys

import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from lib import util as U                 # noqa: E402
from lib.chess import piece               # noqa: E402

OUT_PNG = os.path.join(HERE, 'out', 'chess_pieces.png')
OUT_WEBP = os.path.join(HERE, '..', 'src', 'assets', 'chess', 'pieces.webp')
KINDS = 'KQRBNP'
CELL = 0.104        # metres per cell: the king is 9 cm tall
PX = 200            # pixels per cell
ELEV = 16.0         # the camera looks down this many degrees
GROW = {'K': 0.96, 'Q': 1.0, 'R': 1.12, 'B': 1.08, 'N': 1.14, 'P': 1.3}


def reset():
    for ob in list(bpy.data.objects):
        bpy.data.objects.remove(ob, do_unlink=True)
    for coll in (bpy.data.meshes, bpy.data.materials, bpy.data.lights, bpy.data.cameras):
        for d in list(coll):
            coll.remove(d)


def main():
    reset()
    U.make_materials()
    coll = U.collection('Pieces')
    up = math.cos(math.radians(ELEV))
    for row, white in enumerate((True, False)):
        for col, kind in enumerate(KINDS):
            b = U.Builder()
            # each piece stands a little low in its cell, so the tallest (the king) clears the top
            at = Vector(((col + 0.5) * CELL, 0, -(row + 0.95) * CELL / up))
            # knights face left, as in diagrams, turned a little towards you; the king shows his cross's arms
            turn = Matrix.Rotation(math.radians(90), 4, 'Z') if kind == 'K' else Matrix.Identity(4)
            piece(b, kind, white, Matrix.Translation(at) @ turn, facing=188.0)
            # on a screen the small pieces need to be bigger than on a real board to read: pawns most of all
            ob = b.build(f'{"w" if white else "b"}{kind}', coll, origin=tuple(at))
            ob.scale = (GROW[kind],) * 3

    sc = bpy.context.scene
    cam = bpy.data.cameras.new('Cam')
    cam.type = 'ORTHO'
    cam.ortho_scale = 6 * CELL
    ob = bpy.data.objects.new('Cam', cam)
    sc.collection.objects.link(ob)
    # looking along +y and a little down; the frame's centre is the sheet's centre
    look = Vector((0, math.cos(math.radians(ELEV)), -math.sin(math.radians(ELEV))))
    centre = Vector((3 * CELL, 0, -CELL / up))
    ob.location = centre - look * 2.0
    ob.rotation_euler = look.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = ob

    # a warm key from the front left, a cool sky fill, a rim from behind
    world = bpy.data.worlds.get('World') or bpy.data.worlds.new('World')
    sc.world = world
    bg = next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs['Color'].default_value = U.srgb('#c9d8ea')
    bg.inputs['Strength'].default_value = 0.55
    for name, energy, color, rot in (('Key', 2.2, (1.0, 0.92, 0.8), (55, 0, -35)),
                                     ('Rim', 1.4, (0.85, 0.9, 1.0), (-60, 0, 160))):
        sun = bpy.data.lights.new(name, 'SUN')
        sun.energy, sun.color, sun.angle = energy, color, math.radians(8)
        lob = bpy.data.objects.new(name, sun)
        sc.collection.objects.link(lob)
        lob.rotation_euler = [math.radians(a) for a in rot]

    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 96
    sc.cycles.use_denoising = True
    sc.render.film_transparent = True
    sc.render.resolution_x, sc.render.resolution_y = 6 * PX, 2 * PX
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    try:
        sc.view_settings.view_transform = 'Standard'   # true colours: AgX greys the ivory
    except TypeError:
        pass
    sc.render.filepath = OUT_PNG
    os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)
    bpy.ops.render.render(write_still=True)
    os.makedirs(os.path.dirname(OUT_WEBP), exist_ok=True)
    subprocess.run(['cwebp', '-quiet', '-q', '88', '-alpha_q', '100', '-exact', OUT_PNG, '-o', OUT_WEBP], check=True)
    print(f'[chess] {OUT_WEBP}: {os.path.getsize(OUT_WEBP) // 1024} KB')


main()
