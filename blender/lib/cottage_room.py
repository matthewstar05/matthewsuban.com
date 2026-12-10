"""The cottage's interior (task 51): one L-shaped open house, seen from above its open front like a dollhouse.

Room space: Blender units, Z up, the floor at z = 0. Two back walls meet at the back corner (the origin): wall L along
+X (y = 0), wall R along +Y (x = 0); the house lies in x, y > 0 and its front and ends are open, as is the roof. Each
wing is D deep. Seen from the overview (from +X +Y, above), the studio is the wing on the left, the apothecary the
wing on the right, and the living room fills the corner between them:

  the living room   x < XS and y < YA    the corner fire, the sofa, books, the study desk, the kitchen and the door
  the studio        x > XS               the lifting setup, a mirror, a banner
  the apothecary    y > YA               the fragrance cabinet, a perfumer's table, herbs and the gramophone

No walls stand between them: a timber frame marks each threshold (cottage_shell), and clicking it walks you through.

Collections: 'Room' (baked, exported), 'Windows' (the glass: the sky shows through it at runtime, exported unbaked),
'Proxies' (bake only: a ceiling, so daylight comes in from the open sides and the windows, not straight down).
Empties carry what the runtime hangs things on: Fire, Purr, CatSpot, Chimney, Layout (the plan, for the runtime's
room lookup), View_<room> / Look_<room> (whole house: View_room), Focus_<id> / FocusLook_<id> for each thing you can
click, and Light_* (bake-only lamps; `watts` in their extras). Meshes named Passage_* carry a `passage` extra: the two
rooms the frame joins.

Every wooden face also records its grain direction (the 'Grain' attribute) for the cottage's wood material
(build_cottage.py), so boards, beams and posts bake with grain running along their length.
"""
import math

from mathutils import Vector

from .cottage_base import CB, D, E, L, PLATE, WALL_L, WALL_R, XS, YA, roof_z, srgb
from .cottage_living import build_living, string_lights
from .cottage_shell import DOOR, WIN_SEAT, build_shell
from .cottage_wings import build_wings

ROOMS = {'living': Vector((2.7, 2.7, 1.0)), 'studio': Vector(((XS + L) / 2, D * 0.42, 1.0)),
         'apothecary': Vector((D * 0.42, (YA + L) / 2, 1.0))}

# Where each close-up camera stands, from the thing it looks at: (offset, extra height). build_room and
# cottage_export_only.py (which moves the cameras in the baked blend without a re-bake) both read this table.
FOCUS_BACK = {
    'fire': (Vector((2.45, 1.75, 0.35)), 0.25),
    # task 55: pulled back across the rug to take in the shelf, the reading chair, the cat's bed and the fire
    'books': (Vector((3.2, 3.85, 1.48)), 0.25),
    'window': (Vector((-0.5, 2.4, 0.15)), 0.25),
    # task 55: the study desk whole, with its chair and the window over it
    'desk': (Vector((-0.45, 3.3, 0.68)), 0.25),
    'cat': (Vector((1.05, 0.75, 0.32)), 0.25),
    'door': (Vector((2.6, 0.85, 0.45)), 0.25),
    'kitchen': (Vector((2.35, 0.75, 0.55)), 0.25),
    'records': (Vector((1.55, 1.05, 0.42)), 0.25),
    'fragrances': (Vector((3.35, 0.0, 0.12)), 0.02),
    # task 54: from the studio's open end, looking back into the house (it used to look out of the open end)
    'lifting': (Vector((2.0, 3.3, 1.08)), 0.04),
}


def focus_pos(fid, look):
    """The close-up camera for `fid`, standing back from `look` (a Vector) by its FOCUS_BACK entry."""
    back, up = FOCUS_BACK[fid]
    return look + back + Vector((0, 0, up))


def ceiling(proxy_coll):
    """A bake-only lid over the L at the roof band's underside, from just inside the band to past the open edges."""
    b = CB()
    step = 0.4
    lip = 0.14
    cells = []
    for i in range(int(math.ceil((L + 0.6 - lip) / step))):
        for j in range(int(math.ceil((L + 0.6 - lip) / step))):
            x0, y0 = lip + i * step, lip + j * step
            if x0 >= D + 0.6 and y0 >= D + 0.6:
                continue
            cells.append((x0, y0))

    def z(x, y):
        return roof_z(min(max(x, y), L + 0.6)) + 0.12
    for x0, y0 in cells:
        x1, y1 = x0 + step, y0 + step
        b.mesh([(x0, y0, z(x0, y0)), (x1, y0, z(x1, y0)), (x1, y1, z(x1, y1)), (x0, y1, z(x0, y1))], [(3, 2, 1, 0)],
               srgb('#efe4d2'), jit=0)
    ob = b.build('Proxy_Ceiling', proxy_coll)
    ob.visible_camera = False
    return ob


def build_room(coll, proxy_coll, win_coll):
    build_shell(coll, win_coll)
    liv = build_living(coll)
    wings = build_wings(coll)
    string_lights(coll, [(WALL_L, 2.92, 4.56), (WALL_L, 4.68, 6.32), (WALL_R, 10.24, 11.44)])
    ceiling(proxy_coll)
    E('Layout', coll, (0, 0, 0), extras={'xs': XS, 'ya': YA, 'depth': D, 'length': L})

    # the whole house from above its open front, looking into the back corner, with room over the roof for the
    # chimney's smoke
    look = Vector((3.7, 3.7, 1.5))
    E('Look_room', coll, tuple(look))
    E('View_room', coll, tuple(look + Vector((1.0, 1.0, 0.95)).normalized() * 24.4))
    # each room from its open side, a little above
    for name, d, dist in (('living', (1.0, 0.92, 0.82), 9.6), ('studio', (0.42, 1.0, 0.74), 8.6),
                          ('apothecary', (1.0, 0.42, 0.74), 8.6)):
        look = ROOMS[name]
        E(f'Look_{name}', coll, tuple(look))
        E(f'View_{name}', coll, tuple(look + Vector(d).normalized() * dist))

    def focus(fid, look):
        E(f'Focus_{fid}', coll, tuple(focus_pos(fid, look)))
        E(f'FocusLook_{fid}', coll, tuple(look))
    fire_c, fire_n = liv['fire']
    focus('fire', fire_c + Vector((0, 0, 0.7)))
    # the bookshelf's close-up looks into the corner between the shelf, the chair, the cat's bed and the fire
    focus('books', Vector((1.5, 0.9, 0.72)))
    focus('window', Vector((WIN_SEAT['u'], 0.3, 1.2)))
    seat = liv['chair'] @ Vector((0, 0, 0))
    E('Focus_chair', coll, (seat.x + 1.15, seat.y + 1.85, 1.65))
    E('FocusLook_chair', coll, tuple((seat + fire_c) / 2 + Vector((0, 0, 0.55))))
    focus('desk', liv['desk'])
    focus('cat', liv['cat'])
    focus('door', Vector((0.0, DOOR['u'], 1.1)))
    focus('kitchen', liv['kitchen'])
    focus('records', wings['records'])
    focus('fragrances', wings['fragrances'] + Vector((0, 0, 0.15)))
    focus('lifting', wings['lifting'])
