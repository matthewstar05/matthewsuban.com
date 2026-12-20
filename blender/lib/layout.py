"""Where everything sits on the island (Blender coords: Z up, metres).

The overview camera looks from (+X, -Y) toward the origin, so:
  screen-right ~ (+1, +1)   screen-left ~ (-1, -1)
  near (front)  ~ (+1, -1)  far (back)   ~ (-1, +1)
"""
import math

ISLAND_R = 15.0          # average top radius
ISLAND_DEPTH = 19.0      # how far the rocky underside hangs below the lip
SEED = 7

# Sun / moon directions (pointing FROM the scene TOWARD the light).
# Golden-hour sun from front-right, fairly low, so the faces the camera sees are lit.
SUN_AZ, SUN_EL = math.radians(-20), math.radians(32)
MOON_AZ, MOON_EL = math.radians(150), math.radians(48)


def dir_from(az, el):
    return (math.cos(el) * math.cos(az), math.cos(el) * math.sin(az), math.sin(el))


SUN_DIR = dir_from(SUN_AZ, SUN_EL)
MOON_DIR = dir_from(MOON_AZ, MOON_EL)

# Sites: (x, y, footprint radius, facing angle in degrees: where the front door looks)
TREE = (-4.0, 4.0)
COTTAGE = (-8.6, -3.2, 3.4, 12)
WORKSHOP = (8.6, 4.4, 3.2, 245)
WINDMILL = (3.2, 10.8, 2.0, 250)
MAILBOX = (8.4, -7.4)
PIER = (10.2, -10.2, -45)           # base point on the rim and outward heading (deg)
PIER_LANDING = (-1.4, 0.35, 1.25)   # the path widens into a landing at the pier head: from/to (m along the heading), half-width
PLAZA = (1.2, -1.2, 2.6)
POND = (-1.8, -8.4, 2.5)
STUDIO_NOOK = (-1.6, 2.0)           # stump table with music box + journal, in front of the tree
CHESS = (-7.1, 9.45)                # outdoor chess table on the back-left hill, where the picnic was
ARCADE = (-6.4, 0.8)

# Paths as polylines of (x, y); width in metres.
PATH_W = 1.35
PATHS = [
    [(11.2, -11.2), (9.4, -9.0), (7.2, -6.6), (4.6, -4.0), (1.2, -1.2)],     # pier -> plaza
    [(1.2, -1.2), (-2.0, -1.9), (-4.6, -2.6), (-6.4, -2.9)],                # plaza -> cottage door
    [(1.2, -1.2), (3.6, 0.6), (5.6, 2.2), (6.8, 3.0)],                      # plaza -> workshop
    [(1.2, -1.2), (0.2, 0.8), (-1.0, 2.2), (-2.2, 3.0)],                    # plaza -> tree
    [(3.6, 0.6), (3.8, 3.6), (3.4, 7.0), (3.2, 8.8)],                       # -> windmill
    [(-2.0, -1.9), (-1.9, -4.4), (-1.8, -5.6)],                             # -> pond
]

LANTERNS = [(6.2, -4.4), (2.9, -3.0), (-3.0, -3.3), (5.0, 1.0),
            (-0.6, 1.0), (4.6, 6.0), (-5.4, -4.2)]

# Former satellite decorations, now furnished around the main island.
EDGE_DECOR = [
    (-5.6, -10.0, 'lantern'),
    (-11.45, 0.9, 'tree'),
    (-7.8, 7.5, 'rocks'),
    (0.8, 7.5, 'bench'),
    (3.1, -10.3, 'rocks'),
    (8.5, 8.4, 'tree_small'),
]

# Round trees elsewhere on the island (trunk baked, canopy is real-time foliage).
SMALL_TREES = [(-11.0, 4.6, 1.0), (-9.6, 8.6, 0.9), (11.6, -1.0, 0.85), (6.8, 11.4, 1.0),
               (-12.0, -7.6, 0.8), (0.6, 13.2, 0.95), (12.4, 6.6, 0.8)]

# Bush clusters: (x, y, scale)
BUSHES = [(-10.9, -5.9, 0.8), (-11.2, -1.0, 0.9), (-6.75, -0.1, 0.6), (6.4, 7.6, 0.8),   # [2]: beside the arcade, not in front
          (11.2, 2.4, 0.7), (-3.6, -10.6, 0.7), (0.6, -10.8, 0.6), (-8.4, 10.4, 0.8),
          (9.0, -3.2, 0.6), (2.0, 4.6, 0.55), (-13.0, 2.0, 0.7), (6.6, -11.6, 0.6)]

# Wishing tree: overlapping puffs fill shoulder notches and seams while keeping
# the polaroids, film lantern, chime post and swing clear. Tree-local metres.
WISHING_FILL = [
    ((2.5, -2.4, 8.05), 1.65),     # [8] front-right lower shoulder (above polaroids)
    ((-2.5, -2.1, 8.15), 1.58),    # [9] front-left lower shoulder
    ((3.8, 1.2, 8.55), 1.78),      # [10] right side notch behind swing
    ((-3.7, 0.1, 8.55), 1.72),     # [11] left side notch
    ((0.7, -3.1, 8.55), 1.55),     # [12] front-center seam high above polaroids
    ((3.8, -0.3, 9.75), 1.62),     # [13] upper right shoulder
    ((-3.3, -1.8, 9.85), 1.58),    # [14] upper left shoulder
    ((1.9, 1.9, 10.65), 1.65),     # [15] upper back-right dome filler
]

# Canopy index (0..7 = CANOPIES, 8+ = WISHING_FILL), angle (deg), trailing length (m), blossom accent.
WISHING_VINES = [
    (0, -34, 1.85, True), (0, -8, 1.22, False), (0, 20, 2.08, True),
    (3, -148, 1.65, False), (3, -168, 2.22, True), (9, -140, 1.28, False),
    (11, -172, 1.80, False), (1, 148, 2.05, True), (1, 182, 1.38, False),
    (10, 14, 1.92, True), (10, -14, 1.35, False),
    (2, 18, 1.30, False), (2, 108, 1.55, False), (12, -62, 0.92, True),
]

# (puff_a, deg_a, puff_b, deg_b, sag, out_bow): both ends tuck inside the leaf puffs.
WISHING_STRINGS = [
    (12, -98, 8, -28, 0.44, 0.78),
    (0, -48, 10, 8, 0.48, 0.88),
    (13, -46, 13, 28, 0.36, 0.90),
    (9, -125, 11, 170, 0.46, 1.04),
    (14, -175, 14, -95, 0.34, 0.72),
    (1, 110, 1, 188, 0.44, 0.84),
    (2, -14, 2, 42, 0.36, 0.72),
    (2, 84, 2, 136, 0.38, 0.74),
]
