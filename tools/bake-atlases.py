"""Rebuild the graphics used when index.html is opened directly from disk."""
from pathlib import Path
import base64
import json

assets = Path(__file__).resolve().parents[1] / 'assets'
names = ('classic-scenery', 'actors', 'actor-dyes', 'landscape', 'grass', 'heaven', 'opening-title', 'opening-dust', 'fire-particles', 'forest-leaves', 'horse-breath')
encoded = {
    'assets/' + name + '.png': base64.b64encode((assets / (name + '.png')).read_bytes()).decode('ascii')
    for name in names
}
source = """// Generated from the editable PNGs by tools/bake-atlases.py.
// Local images must share the page's origin for the water shader to sample the field.
(() => {
  const embedded = %s;
  globalThis.classicAtlasURL = function(file) {
    if (location.protocol === 'file:' && embedded[file])
      return 'data:image/png;base64,' + embedded[file] + '#/' + file;
    return new URL(file, document.currentScript.src).href;
  };
})();
""" % json.dumps(encoded, separators=(',', ':'))
(assets / 'offline-atlases.js').write_text(source, encoding='utf-8')
