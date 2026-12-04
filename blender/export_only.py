"""Re-export the GLB + meta from the saved island.blend without rebaking.
  blender -b blender/island.blend -P blender/export_only.py && npm run optimize"""
import os, sys
here = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, here)
from lib import export as X
root = os.path.dirname(here)
X.export(os.path.join(here, 'out', 'island_raw.glb'), os.path.join(root, 'public', 'models', 'island-meta.json'),
         {'res': 4096, 'samples': 128})
print('[export] done')
