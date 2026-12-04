"""Denoise a baked lightmap PNG with Blender's compositor (Intel OIDN) in an empty helper scene."""
import os
import bpy


def denoise_png(src, dst=None):
    dst = dst or src
    img = bpy.data.images.load(src, check_existing=False)
    w, h = img.size
    sc = bpy.data.scenes.new('DenoiseTmp')
    try:
        sc.render.engine = 'BLENDER_WORKBENCH'
        sc.render.resolution_x, sc.render.resolution_y = w, h
        sc.render.resolution_percentage = 100
        sc.render.image_settings.file_format = 'PNG'
        sc.render.image_settings.color_depth = '8'
        sc.render.image_settings.color_mode = 'RGB'
        sc.view_settings.view_transform = 'Standard'
        sc.view_settings.look = 'None'
        sc.display_settings.display_device = 'sRGB'
        img.colorspace_settings.name = 'sRGB'
        tree = bpy.data.node_groups.new('DenoiseComp', 'CompositorNodeTree')
        tree.interface.new_socket('Image', in_out='OUTPUT', socket_type='NodeSocketColor')
        n_img = tree.nodes.new('CompositorNodeImage')
        n_img.image = img
        dn = tree.nodes.new('CompositorNodeDenoise')
        for k in ('HDR', 'hdr'):
            if k in dn.inputs:
                dn.inputs[k].default_value = False
        if hasattr(dn, 'use_hdr'):
            dn.use_hdr = False
        out = tree.nodes.new('NodeGroupOutput')
        tree.links.new(n_img.outputs['Image'], dn.inputs['Image'])
        tree.links.new(dn.outputs['Image'], out.inputs[0])
        sc.compositing_node_group = tree
        sc.render.use_compositing = True
        sc.render.filepath = dst
        with bpy.context.temp_override(scene=sc):
            bpy.ops.render.render(write_still=True, scene=sc.name)
    finally:
        bpy.data.scenes.remove(sc)
        bpy.data.images.remove(img)
    return dst
