"""Move some of the cottage's camera empties and re-export room.glb from the saved, baked cottage.blend (task 54).

  npm run cottage:export -- --empties Focus_lifting
  (blender -b --factory-startup blender/cottage.blend -P blender/cottage_export_only.py -- --empties Focus_lifting)

The cameras don't touch the bake, so a view can change without a 15-minute re-bake: the saved blend is the last full
bake, UVs and all, and its light maps still fit. Each named empty is put where lib/cottage_room.py now puts it (read
from the same table, FOCUS_BACK, never copied). Then room.glb is exported with build_cottage's exporter and the same
meshopt step, and checked against the old export: every node other than the named empties must match it exactly
(name, transform, extras, and a hash of every mesh's vertex data), or the script fails and leaves room.glb as it was.

Supported names: Focus_<id> for each id in FOCUS_BACK (it stands back from the blend's own FocusLook_<id>).
"""
import argparse
import hashlib
import json
import os
import shutil
import struct
import subprocess
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import build_cottage as B  # noqa: E402  (importing doesn't build: main() only runs as a script)
import lib.cottage_room as C  # noqa: E402


def args():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument('--empties', required=True, help='comma-separated names, e.g. Focus_lifting')
    return p.parse_args(argv)


def read_glb(path):
    """The glTF JSON and binary chunk of a .glb."""
    with open(path, 'rb') as f:
        data = f.read()
    magic, _, _ = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67, f'{path} is not a GLB'
    off, doc, binary = 12, None, b''
    while off < len(data):
        length, kind = struct.unpack_from('<II', data, off)
        chunk = data[off + 8:off + 8 + length]
        if kind == 0x4E4F534A:
            doc = json.loads(chunk)
        elif kind == 0x004E4942:
            binary = chunk
        off += 8 + length
    return doc, binary


def signature(path):
    """Per node: transform, extras and a hash of its mesh's accessor bytes (an uncompressed export)."""
    doc, binary = read_glb(path)
    views = doc.get('bufferViews', [])

    def accessor_bytes(i):
        acc = doc['accessors'][i]
        bv = views[acc['bufferView']]
        start = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
        return binary[start:bv.get('byteOffset', 0) + bv['byteLength']]

    def mesh_hash(mi):
        h = hashlib.sha1()
        for prim in doc['meshes'][mi]['primitives']:
            for name in sorted(prim['attributes']):
                h.update(name.encode())
                h.update(accessor_bytes(prim['attributes'][name]))
            if 'indices' in prim:
                h.update(accessor_bytes(prim['indices']))
        return h.hexdigest()

    out = {}
    for node in doc['nodes']:
        out[node['name']] = {
            'translation': [round(v, 5) for v in node.get('translation', [0, 0, 0])],
            'rotation': [round(v, 5) for v in node.get('rotation', [0, 0, 0, 1])],
            'scale': [round(v, 5) for v in node.get('scale', [1, 1, 1])],
            'extras': node.get('extras'),
            'mesh': mesh_hash(node['mesh']) if 'mesh' in node else None,
        }
    return out


def main():
    a = args()
    names = [n.strip() for n in a.empties.split(',') if n.strip()]
    moved = {}
    for name in names:
        ob = bpy.data.objects.get(name)
        assert ob is not None and ob.type == 'EMPTY', f'{name}: no such empty in cottage.blend'
        assert name.startswith('Focus_') and name[6:] in C.FOCUS_BACK, \
            f'{name}: only Focus_<id> empties with a FOCUS_BACK entry can move without a rebuild'
        look = bpy.data.objects[f'FocusLook_{name[6:]}'].location.copy()
        before = ob.location.copy()
        ob.location = C.focus_pos(name[6:], look)
        moved[name] = (tuple(round(v, 3) for v in before), tuple(round(v, 3) for v in ob.location))
        print(f'[export] {name}: {moved[name][0]} -> {moved[name][1]}')

    raw = os.path.join(B.OUT, 'cottage_raw.glb')
    old_raw = os.path.join(B.OUT, 'cottage_raw_before.glb')
    assert os.path.exists(raw), 'no earlier raw export to compare against: run the full build once'
    shutil.copyfile(raw, old_raw)
    B.export(raw)

    # everything but the moved empties must be exactly as the last export had it
    old, new = signature(old_raw), signature(raw)
    problems = []
    for n in sorted(set(old) | set(new)):
        if n in moved:
            continue
        if n not in old or n not in new:
            problems.append(f'{n}: only in the {"new" if n in new else "old"} export')
        elif old[n] != new[n]:
            diff = [k for k in old[n] if old[n][k] != new[n][k]]
            problems.append(f'{n}: {", ".join(diff)} changed')
    if problems:
        shutil.copyfile(old_raw, raw)
        raise SystemExit('[export] refusing to write room.glb; the export differs beyond the named empties:\n  ' +
                         '\n  '.join(problems[:40]))
    print(f'[export] {len(old)} nodes compared: only {", ".join(moved)} changed')

    glb = os.path.join(B.ASSETS, 'room.glb')
    subprocess.run(['npx', 'gltf-transform', 'meshopt', raw, glb, '--level', 'high', '--quantize-position', '16',
                    '--quantize-texcoord', '14', '--quantize-normal', '8'], check=True, cwd=B.ROOT)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, 'cottage.blend'))
    print(f'[export] {glb}: {os.path.getsize(glb) / 1e6:.2f} MB')


main()
