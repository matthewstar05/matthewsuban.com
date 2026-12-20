"""Wishing-tree dressing, authored in Blender metres and exported as foliage anchors."""
import json
import math
import random

from mathutils import Vector

from . import layout as L
from .export import to_three
from .util import empty


def _rim(angle):
    angle = math.radians(angle)
    return Vector((math.cos(angle), math.sin(angle), 0))


def _puff_anchor(base, canopy, angle, radial_frac, z_frac):
    center, r = canopy
    out = _rim(angle)
    p = base + Vector(center) + out * (radial_frac * r)
    p.z -= z_frac * r
    return p, out


def crown_paths(base, canopies, fill_specs=None, vine_specs=None, string_specs=None):
    """Return the actual stem and wire polylines. Leaves and bulbs attach at sampled vertices."""
    all_canopies = list(canopies) + list(L.WISHING_FILL if fill_specs is None else fill_specs)
    vine_specs = L.WISHING_VINES if vine_specs is None else vine_specs
    string_specs = L.WISHING_STRINGS if string_specs is None else string_specs
    rng = random.Random(117)
    vines, strings = [], []

    for puff, angle, length, flowers in vine_specs:
        start, out = _puff_anchor(base, all_canopies[puff], angle, 0.72, 0.24)
        side = Vector((-out.y, out.x, 0))
        drift = rng.uniform(-0.18, 0.18)
        flare = rng.uniform(0.18, 0.34)
        wave_phase = rng.uniform(0, math.tau)
        n = max(6, math.ceil(length / 0.155))
        points = []
        for i in range(n + 1):
            t = i / n
            # Spill gently over the outer edge of the puff, then hang down under gravity.
            reach = flare * math.sin(min(1.0, t * 1.65) * (math.pi * 0.5))
            sway_out = 0.06 * math.sin(t * 4.4 + wave_phase) * t
            sway_side = drift * t + 0.09 * math.sin(t * 5.2 + wave_phase) * math.sqrt(t)
            p = start + out * (reach + sway_out) + side * sway_side
            p.z -= length * (t ** 1.04)
            points.append(p)
        leaves = []
        for i in range(2, n + 1):
            leaf = dict(
                at=i,
                side=1 if i % 2 else -1,
                size=round(rng.uniform(0.15, 0.24) * (1 - 0.34 * (i / n) ** 1.8), 3),
            )
            if flowers and i in (n - 2, max(3, n - 5)):
                leaf['flower'] = True
            leaves.append(leaf)
        vines.append(dict(points=points, leaves=leaves))

    for puff_a, deg_a, puff_b, deg_b, sag, out_bow in string_specs:
        # Both endpoints tuck well inside the leaf puffs so no wire ends poke into empty sky.
        a, out_a = _puff_anchor(base, all_canopies[puff_a], deg_a, 0.66, 0.18)
        b, out_b = _puff_anchor(base, all_canopies[puff_b], deg_b, 0.66, 0.18)
        n = 16
        points = []
        for i in range(n + 1):
            t = i / n
            belly = math.sin(math.pi * t)
            p = a.lerp(b, t)
            # Bow gently outward along the blended puff normal to hug the outer leaves.
            out = (out_a.lerp(out_b, t)).normalized()
            if out.length_squared < 1e-4:
                out = Vector((p.x - base.x, p.y - base.y, 0)).normalized()
            p += out * (out_bow * belly)
            p.z -= sag * belly
            points.append(p)
        strings.append(dict(points=points, bulbs=list(range(2, n - 1, 2))))

    return dict(vines=vines, strings=strings)


def add_crown(coll, base, canopies):
    for i, (center, radius) in enumerate(L.WISHING_FILL):
        empty(f'Canopy_grove_fill_{i}', coll, tuple(base + Vector(center)), scale=radius,
              extras={'grove_fill': True})
    paths = crown_paths(base, canopies)
    for parts in paths.values():
        for part in parts:
            part['points'] = [to_three(p) for p in part['points']]
    empty('Wishing_Crown', coll, (0, 0, 0), extras={'crown': json.dumps(paths, separators=(',', ':'))})
