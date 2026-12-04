"""glTF export for the web app + metadata JSON."""
import json
import os

import bpy

from . import layout as L

# Where the web app's island files live. Vite fingerprints everything under src/assets, so a re-bake
# gets new file names and returning visitors never keep a stale island from their cache.
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSET_DIR = os.path.join(ROOT, 'src', 'assets', 'island')


def to_three(v):
    """Blender Z-up -> three.js Y-up."""
    return [round(v[0], 4), round(v[2], 4), round(-v[1], 4)]


def export(glb_path, meta_path, bake_info):
    keep = []
    for o in bpy.data.objects:
        coll = o.users_collection[0].name if o.users_collection else ''
        if o.type == 'MESH' and coll in ('Island', 'Water'):
            # only the ground needs its vertex colours (albedo + grass density) at runtime
            if not o.name.startswith('Ground_') and 'Col' in o.data.color_attributes:
                o.data.color_attributes.remove(o.data.color_attributes['Col'])
            if o.name.startswith('Ground_') and 'Col' in o.data.color_attributes:
                # the exporter only writes COLOR_0 from the *active* colour attribute once modifiers are applied
                o.data.color_attributes.active_color = o.data.color_attributes['Col']
                o.data.color_attributes.render_color_index = o.data.color_attributes.active_color_index
            keep.append(o)
        elif o.type == 'EMPTY' and coll == 'Island':
            keep.append(o)
    for o in bpy.data.objects:
        o.select_set(o in keep)
    kw = dict(filepath=glb_path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True,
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

    meta = {
        'generated': True,
        'sunDir': to_three(L.SUN_DIR),
        'moonDir': to_three(L.MOON_DIR),
        'islandRadius': L.ISLAND_R,
        'bake': bake_info,
    }
    with open(meta_path, 'w') as f:
        json.dump(meta, f, indent=2)
    return os.path.getsize(glb_path)
