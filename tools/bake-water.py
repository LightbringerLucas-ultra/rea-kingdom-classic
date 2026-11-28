"""Bake the two editable displacement maps. Requires Pillow for PNG decoding."""
import base64
import json
from pathlib import Path
from PIL import Image

assets = Path(__file__).resolve().parents[1] / 'assets'
maps = {}
for name in ('water_coarse', 'water_fine'):
    with Image.open(assets / (name + '.png')) as texture:
        rgb = texture.convert('RGB')
        if rgb.size != (128, 64):
            raise ValueError(f'{name} requires a 128 x 64 texture.')
        maps[name] = [rgb.width, rgb.height, base64.b64encode(rgb.tobytes()).decode('ascii')]
data = json.dumps(maps, separators=(',', ':'))
(assets / 'water.js').write_text('globalThis.classicWaterMaps=' + data + ';\n', encoding='utf-8')
