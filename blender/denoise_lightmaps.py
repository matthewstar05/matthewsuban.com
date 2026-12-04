"""Denoise the baked PNGs in blender/out and re-encode the WebPs, without rebaking.
  blender -b --factory-startup -P blender/denoise_lightmaps.py"""
import os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from lib.denoise import denoise_png
root = os.path.dirname(here)
for kind in ('day', 'night'):
    png = os.path.join(here, 'out', f'lightmap_{kind}.png')
    denoise_png(png)
    webp = os.path.join(root, 'public', 'textures', f'lightmap_{kind}.webp')
    subprocess.run(['cwebp', '-quiet', '-q', '88', '-m', '6', png, '-o', webp], check=True)
    print(f'[denoise] {kind}: {os.path.getsize(webp) / 1e6:.2f} MB')
