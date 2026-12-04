"""bmesh modelling helpers, colours and materials for the island generator."""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

RNG = random.Random(11)


# ---------------------------------------------------------------- colour

def srgb(hexstr, a=1.0):
    """'#rrggbb' (sRGB) -> linear RGBA tuple (Blender colour attributes are linear)."""
    h = hexstr.lstrip('#')
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]
    return (lin[0], lin[1], lin[2], a)


def jitter(col, amt=0.06, rng=RNG):
    k = 1.0 + rng.uniform(-amt, amt)
    return (col[0] * k, col[1] * k, col[2] * k, col[3])


def mix(a, b, t):
    return tuple(a[i] + (b[i] - a[i]) * t for i in range(4))


PAL = {
    # soft pastel, low-poly: colour does the talking, not texture
    'grass': srgb('#86b86a'), 'grass_light': srgb('#b4d47e'), 'grass_deep': srgb('#5f9a5c'),
    'dirt': srgb('#d9b98f'), 'dirt_dark': srgb('#c09a74'), 'pondbed': srgb('#6fa8a0'),
    'rock': srgb('#c2b2a6'), 'rock_warm': srgb('#d4bda8'), 'rock_dark': srgb('#9a8e98'),
    'rock_cool': srgb('#a9a3b8'), 'moss': srgb('#8fb070'),
    'plaster': srgb('#fbf1de'), 'plaster_shade': srgb('#f1e2c6'),
    'roof': srgb('#e88a6a'), 'roof_dark': srgb('#d07258'), 'roof_teal': srgb('#79b8b0'),
    'wood': srgb('#c49470'), 'wood_dark': srgb('#9a7058'), 'wood_light': srgb('#e0b88e'),
    'stone': srgb('#d8d0c4'), 'stone_dark': srgb('#b8ada2'),
    'bark': srgb('#a57e64'), 'bark_dark': srgb('#82644f'),
    'paper': srgb('#fff7e6'), 'glow': srgb('#ffcf8a'), 'glow_window': srgb('#ffd894'),
    'red': srgb('#e46f62'), 'blue': srgb('#7fa6d9'), 'cream': srgb('#fff5e4'),
    'metal': srgb('#8f97a3'), 'brass': srgb('#e0b860'), 'black': srgb('#4a4654'),
    'white': srgb('#fffaf0'), 'screen': srgb('#a8ecff'), 'pink': srgb('#f6b8c6'),
    'canvas': srgb('#f7ecd4'), 'rope': srgb('#dcc49a'), 'teal': srgb('#86c2bb'),
}


# ---------------------------------------------------------------- bmesh building

class Builder:
    """Accumulates geometry with per-face colour + material slot, then becomes an object."""

    def __init__(self):
        self.bm = bmesh.new()
        self.col = self.bm.loops.layers.float_color.new('Col')
        self.slots = []
        self.fixed = set()     # decal faces: their winding is kept as given (see decal())

    def slot(self, mat_name):
        if mat_name not in self.slots:
            self.slots.append(mat_name)
        return self.slots.index(mat_name)

    def paint(self, faces, color, mat='M_Plain', jit=0.05, smooth=False):
        mi = self.slot(mat)
        for f in faces:
            c = jitter(color, jit) if jit else color
            f.material_index = mi
            f.smooth = smooth
            for lp in f.loops:
                lp[self.col] = c
        return faces

    # --- primitives (all return the new faces) ---
    def box(self, center, size, color, mat='M_Plain', rot=0.0, bevel=0.0, jit=0.05, mtx=None):
        before = set(self.bm.faces)
        res = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = res['verts']
        m = Matrix.Translation(center) @ Matrix.Rotation(rot, 4, 'Z') @ Matrix.Diagonal((*size, 1.0))
        if mtx is not None:
            m = mtx @ m
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        faces = list({f for v in verts for f in v.link_faces})
        if bevel > 0:
            edges = list({e for v in verts for e in v.link_edges})
            bmesh.ops.bevel(self.bm, geom=edges + verts, offset=bevel, segments=2,
                            affect='EDGES', profile=0.5, clamp_overlap=True)
            faces = [f for f in self.bm.faces if f not in before]
        return self.paint(faces, color, mat, jit)

    def cyl(self, center, r1, r2, h, color, mat='M_Plain', seg=8, rot=None, cap=True, jit=0.05,
            smooth=False, mtx=None):
        res = bmesh.ops.create_cone(self.bm, cap_ends=cap, cap_tris=False, segments=seg,
                                    radius1=r1, radius2=r2, depth=h)
        verts = res['verts']
        m = Matrix.Translation(Vector(center) + Vector((0, 0, h / 2)))
        if rot is not None:
            m = Matrix.Translation(center) @ rot @ Matrix.Translation((0, 0, h / 2))
        if mtx is not None:
            m = mtx @ m
        bmesh.ops.transform(self.bm, matrix=m, verts=verts)
        faces = list({f for v in verts for f in v.link_faces})
        for f in faces:
            # caps flat, sides smooth
            f.smooth = smooth and abs(f.normal.z) < 0.9
        mi = self.slot(mat)
        for f in faces:
            f.material_index = mi
            c = jitter(color, jit) if jit else color
            for lp in f.loops:
                lp[self.col] = c
        return faces

    def ico(self, center, radius, color, mat='M_Plain', sub=1, scale=(1, 1, 1), noise_amt=0.0,
            jit=0.05, smooth=False, rng=RNG):
        res = bmesh.ops.create_icosphere(self.bm, subdivisions=sub, radius=radius)
        verts = res['verts']
        for v in verts:
            if noise_amt:
                v.co *= 1.0 + rng.uniform(-noise_amt, noise_amt)
            v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(center)
        faces = list({f for v in verts for f in v.link_faces})
        return self.paint(faces, color, mat, jit, smooth)

    def tube(self, pts, radii, color, mat='M_Plain', seg=8, jit=0.03, cap=True):
        """Tapered tube along a polyline (parallel-transport frames)."""
        pts = [Vector(p) for p in pts]
        rings = []
        prev_n = None
        for i, p in enumerate(pts):
            t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
            if prev_n is None:
                a = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
                n = t.cross(a).normalized()
            else:
                n = (prev_n - t * prev_n.dot(t)).normalized()
            prev_n = n
            b = t.cross(n)
            ring = []
            for s in range(seg):
                ang = 2 * math.pi * s / seg
                ring.append(self.bm.verts.new(p + (n * math.cos(ang) + b * math.sin(ang)) * radii[i]))
            rings.append(ring)
        faces = []
        for i in range(len(rings) - 1):
            for s in range(seg):
                a, b2 = rings[i][s], rings[i][(s + 1) % seg]
                c, d = rings[i + 1][(s + 1) % seg], rings[i + 1][s]
                faces.append(self.bm.faces.new((a, b2, c, d)))
        if cap:
            faces.append(self.bm.faces.new(list(reversed(rings[0]))))
            faces.append(self.bm.faces.new(rings[-1]))
        return self.paint(faces, color, mat, jit, smooth=False)

    def mesh(self, verts, faces, color, mat='M_Plain', mtx=None, jit=0.05, smooth=False):
        """Arbitrary polygons from local verts (optionally transformed by mtx)."""
        vs = [self.bm.verts.new((mtx @ Vector(v)) if mtx is not None else v) for v in verts]
        fs = [self.bm.faces.new([vs[i] for i in f]) for f in faces]
        return self.paint(fs, color, mat, jit, smooth)

    def decal(self, verts, faces, color, mat='M_Plain', mtx=None):
        """Flat one-sided faces lying on a surface (painted lettering): wound so they face outward. build() keeps
        that winding, where it would otherwise guess, and could guess wrong, for open pieces."""
        fs = self.mesh(verts, faces, color, mat, mtx, jit=0)
        self.fixed.update(fs)
        return fs

    def slab(self, p0, p1, width, thick, color, mat='M_Plain', mtx=None, y=0.0, bevel=0.0, jit=0.05):
        """A plank/roof slab whose underside runs from p0 to p1 (local XZ), spanning +-width/2 in Y."""
        dx, dz = p1[0] - p0[0], p1[1] - p0[1]
        ln = math.hypot(dx, dz)
        a = math.atan2(dz, dx)
        mid = Vector(((p0[0] + p1[0]) / 2, y, (p0[1] + p1[1]) / 2))
        f = Matrix.Translation(mid) @ Matrix.Rotation(-a, 4, 'Y')
        if mtx is not None:
            f = mtx @ f
        return self.box((0, 0, thick / 2), (ln, width, thick), color, mat, bevel=bevel, jit=jit, mtx=f)

    def beam(self, p0, p1, w, h, color, mat='M_Wood', mtx=None, up=(0, 0, 1), jit=0.05, bevel=0.0):
        """A box running from p0 to p1 (local), w wide and h tall across it."""
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        ln = d.length
        x = d.normalized()
        upv = Vector(up)
        if abs(x.dot(upv)) > 0.95:
            upv = Vector((1, 0, 0)) if abs(x.x) < 0.9 else Vector((0, 1, 0))
        y = upv.cross(x).normalized()
        z = x.cross(y)
        rot = Matrix((x, y, z)).transposed().to_4x4()
        f = Matrix.Translation((p0 + p1) / 2) @ rot
        if mtx is not None:
            f = mtx @ f
        return self.box((0, 0, 0), (ln, w, h), color, mat, jit=jit, mtx=f, bevel=bevel)

    def extrude(self, outline, depth, color, mat='M_Plain', frame=None, jit=0.04):
        """Extrude a 2D outline (u, v) by `depth` along local +w. frame maps (u, v, w) to world."""
        f = frame if frame is not None else Matrix.Identity(4)
        front = [self.bm.verts.new(f @ Vector((u, v, depth))) for u, v in outline]
        back = [self.bm.verts.new(f @ Vector((u, v, 0.0))) for u, v in outline]
        n = len(outline)
        faces = [self.bm.faces.new(front), self.bm.faces.new(list(reversed(back)))]
        for i in range(n):
            j = (i + 1) % n
            faces.append(self.bm.faces.new((back[i], back[j], front[j], front[i])))
        return self.paint(faces, color, mat, jit)

    def ring(self, r_out, r_in, depth, color, mat='M_Plain', seg=20, frame=None, jit=0.03):
        f = frame if frame is not None else Matrix.Identity(4)
        rings = []
        for w in (0.0, depth):
            for r in (r_out, r_in):
                rings.append([self.bm.verts.new(f @ Vector((math.cos(t) * r, math.sin(t) * r, w)))
                              for t in (2 * math.pi * k / seg for k in range(seg))])
        bo, bi, fo, fi = rings
        faces = []
        for k in range(seg):
            j = (k + 1) % seg
            faces.append(self.bm.faces.new((fo[k], fo[j], fi[j], fi[k])))   # front
            faces.append(self.bm.faces.new((bi[k], bi[j], bo[j], bo[k])))   # back
            faces.append(self.bm.faces.new((bo[k], bo[j], fo[j], fo[k])))   # outer
            faces.append(self.bm.faces.new((fi[k], fi[j], bi[j], bi[k])))   # inner
        return self.paint(faces, color, mat, jit)

    @classmethod
    def from_mesh(cls, me):
        b = cls.__new__(cls)
        b.bm = bmesh.new()
        b.bm.from_mesh(me)
        b.col = b.bm.loops.layers.float_color.new('Col')
        b.slots = []
        return b

    def quad_strip(self, verts_xyz, color, mat='M_Plain', jit=0.0):
        vs = [self.bm.verts.new(v) for v in verts_xyz]
        f = self.bm.faces.new(vs)
        return self.paint([f], color, mat, jit)

    def build(self, name, coll, origin=None, extras=None, weld=True):
        if weld:
            bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts, dist=1e-5)
        bmesh.ops.recalc_face_normals(self.bm, faces=[f for f in self.bm.faces if f not in self.fixed]
                                      if self.fixed else self.bm.faces)
        _orient_closed_parts(self.bm)
        me = bpy.data.meshes.new(name)
        self.bm.to_mesh(me)
        self.bm.free()
        for mname in self.slots:
            me.materials.append(bpy.data.materials[mname])
        ob = bpy.data.objects.new(name, me)
        coll.objects.link(ob)
        if origin is not None:
            o = Vector(origin)
            me.transform(Matrix.Translation(-o))
            ob.location = o
        for k, v in (extras or {}).items():
            ob[k] = v
        return ob


def empty(name, coll, loc, scale=1.0, extras=None, parent=None):
    ob = bpy.data.objects.new(name, None)
    ob.empty_display_type = 'SPHERE'
    ob.empty_display_size = 0.3
    ob.location = loc
    ob.scale = (scale, scale, scale)
    coll.objects.link(ob)
    if parent is not None:
        ob.parent = parent
    for k, v in (extras or {}).items():
        ob[k] = v
    return ob


def collection(name):
    c = bpy.data.collections.get(name) or bpy.data.collections.new(name)
    if c.name not in bpy.context.scene.collection.children:
        bpy.context.scene.collection.children.link(c)
    return c


# ---------------------------------------------------------------- materials

def _orient_closed_parts(bm):
    """recalc_face_normals guesses per connected part and sometimes turns small closed parts (spikes, rocks)
    inside-out, which bakes them black. For every *closed* part, trust the signed volume instead."""
    seen = set()
    for f0 in bm.faces:
        if f0 in seen:
            continue
        comp, stack = [], [f0]
        seen.add(f0)
        closed = True
        while stack:
            f = stack.pop()
            comp.append(f)
            for e in f.edges:
                if len(e.link_faces) != 2:
                    closed = False
                for g in e.link_faces:
                    if g not in seen:
                        seen.add(g)
                        stack.append(g)
        if not closed:
            continue
        vol = 0.0
        origin = comp[0].verts[0].co
        for f in comp:
            vs = [v.co - origin for v in f.verts]
            for i in range(1, len(vs) - 1):
                vol += vs[0].dot(vs[i].cross(vs[i + 1]))
        if vol < 0:
            bmesh.ops.reverse_faces(bm, faces=comp)


def _base(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 1.0
    bsdf.inputs['Specular IOR Level'].default_value = 0.0
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    attr = nt.nodes.new('ShaderNodeVertexColor')
    attr.layer_name = 'Col'
    return m, nt, bsdf, attr


def _mul(nt, a, b):
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1.0
    ins = {i.identifier: i for i in mx.inputs}
    outs = {o.identifier: o for o in mx.outputs}
    nt.links.new(a, ins['A_Color'])
    nt.links.new(b, ins['B_Color'])
    return outs['Result_Color']


def _ramp(nt, src, lo, hi):
    """Map a 0..1 factor to a grey multiplier between lo and hi."""
    mr = nt.nodes.new('ShaderNodeMapRange')
    mr.inputs['To Min'].default_value = lo
    mr.inputs['To Max'].default_value = hi
    nt.links.new(src, mr.inputs['Value'])
    return mr.outputs['Result']


def _coords(nt, kind='Object'):
    tc = nt.nodes.new('ShaderNodeTexCoord')
    return tc.outputs[kind]


def make_materials():
    """Minimal low-poly materials: flat per-face vertex colour. Lighting comes from the bake."""
    mats = {}
    for name in ('M_Plain', 'M_Rock', 'M_Wood', 'M_Roof', 'M_Plaster', 'M_Stone'):
        m, nt, bsdf, attr = _base(name)
        nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
        mats[name] = m

    # Baked pigment accents. World-sized object coordinates keep the details
    # a consistent size across the tree and the clay pieces.
    for name, axis, scale, low, high in (
        ('M_Bark', (6.8, 6.8, 0.93), 2.1, 0.63, 1.23),
        ('M_CottageClay', (1.0, 1.0, 1.0), 16.0, 0.85, 1.09),
        ('M_CottagePlaster', (1.0, 1.0, 1.0), 6.0, 0.89, 1.04),
    ):
        m, nt, bsdf, attr = _base(name)
        grain = nt.nodes.new('ShaderNodeTexNoise')
        grain.inputs['Scale'].default_value = scale
        grain.inputs['Detail'].default_value = 2.6
        grain.inputs['Roughness'].default_value = 0.62
        stretch = nt.nodes.new('ShaderNodeVectorMath')
        stretch.operation = 'MULTIPLY'
        stretch.inputs[1].default_value = axis
        nt.links.new(_coords(nt), stretch.inputs[0])
        nt.links.new(stretch.outputs['Vector'], grain.inputs['Vector'])
        color = _mul(nt, attr.outputs['Color'], _ramp(nt, grain.outputs['Fac'], low, high))
        nt.links.new(color, bsdf.inputs['Base Color'])
        mats[name] = m

    # ground: one soft, large-scale colour wash so big meadows don't read as a single flat tone
    m, nt, bsdf, attr = _base('M_Ground')
    n1 = nt.nodes.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 0.06
    n1.inputs['Detail'].default_value = 1.0
    nt.links.new(_coords(nt, 'Object'), n1.inputs['Vector'])
    c = _mul(nt, attr.outputs['Color'], _ramp(nt, n1.outputs['Fac'], 0.92, 1.08))
    nt.links.new(c, bsdf.inputs['Base Color'])
    mats['M_Ground'] = m

    # glow: emissive (lantern paper, windows, screens). Strength is set per bake.
    m, nt, bsdf, attr = _base('M_Glow')
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(attr.outputs['Color'], bsdf.inputs['Emission Color'])
    v = nt.nodes.new('ShaderNodeValue'); v.name = 'GlowStrength'; v.label = 'GlowStrength'
    v.outputs[0].default_value = 0.4
    nt.links.new(v.outputs[0], bsdf.inputs['Emission Strength'])
    mats['M_Glow'] = m

    # shadow-only proxy for real-time canopies (casts shadow + AO during the bake, never exported)
    m, nt, bsdf, attr = _base('M_Proxy')
    bsdf.inputs['Base Color'].default_value = srgb('#7fae6a')
    # dappled: about half the canopy lets light through, so the shade under trees is broken up like real leaves
    out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
    tco = nt.nodes.new('ShaderNodeTexCoord')
    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 1.6
    noise.inputs['Detail'].default_value = 3.0
    nt.links.new(tco.outputs['Object'], noise.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.interpolation = 'CONSTANT'
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp.color_ramp.elements[1].position = 0.47
    ramp.color_ramp.elements[1].color = (1, 1, 1, 1)
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
    tr = nt.nodes.new('ShaderNodeBsdfTransparent')
    mix_s = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(ramp.outputs['Color'], mix_s.inputs[0])
    nt.links.new(tr.outputs[0], mix_s.inputs[1])
    nt.links.new(bsdf.outputs['BSDF'], mix_s.inputs[2])
    nt.links.new(mix_s.outputs[0], out.inputs['Surface'])
    mats['M_Proxy'] = m
    return mats


def set_glow(strength):
    m = bpy.data.materials['M_Glow']
    for n in m.node_tree.nodes:
        if n.type == 'VALUE':
            n.outputs[0].default_value = strength
