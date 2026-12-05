"""Denoise the baked PNGs in blender/out and re-encode the WebPs, without rebaking.
  blender -b --factory-startup -P blender/denoise_lightmaps.py"""
import os, subprocess, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from lib.denoise import denoise_png
from lib.export import ASSET_DIR
for kind in ('day', 'night'):
    png = os.path.join(here, 'out', f'lightmap_{kind}.png')
    denoise_png(png)
    webp = os.path.join(ASSET_DIR, f'lightmap_{kind}.webp')
    subprocess.run(['cwebp', '-quiet', '-q', '88', '-m', '6', png, '-o', webp], check=True)
    small = webp.replace('.webp', '_2k.webp')   # the low tier's (build_island.py)
    subprocess.run(['cwebp', '-quiet', '-q', '88', '-m', '6', '-resize', '2048', '2048', png, '-o', small], check=True)
    print(f'[denoise] {kind}: {os.path.getsize(webp) / 1e6:.2f} MB, 2048²: {os.path.getsize(small) / 1e6:.2f} MB')
