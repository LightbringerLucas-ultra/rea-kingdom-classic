"""Read the Classic level's scenery and parallax layout from a local Unity installation."""
import argparse
import hashlib
import json
from pathlib import Path
from PIL import Image
import numpy as np
import UnityPy
from UnityPy.export.SpriteHelper import get_image

parser = argparse.ArgumentParser()
parser.add_argument("data", type=Path, help="Path to Kingdom_Data")
parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parents[1] / "assets")
args = parser.parse_args()
reference = {
    "level1": "55fb2a34daad4809cd594f334214cb15672d624de2b5e7f6eddd04d5c8aef275",
    "resources.assets": "5a12caff539e156ee28a97040c0935e63f00e8d22b48f22a0910bce1934e0c31",
    "resources.assets.resS": "38b2f3edbab92a488bbb6f33821f92e6c19907ca7739c2ae8a518fb762c2010e",
    "sharedassets0.assets": "56e674f30533439298311a24f789e02ca95c7583d112710a789659193fbec286",
    "sharedassets0.assets.resS": "bdda9a002d81e947d8f957008a2a2d5f19f8629e11818c17cdb5bc291099498e",
}
for name, digest in reference.items():
    with (args.data / name).open("rb") as stream:
        if hashlib.file_digest(stream, "sha256").hexdigest() != digest:
            parser.error(f"{name} does not match Classic build 1062187")
env = UnityPy.load(*(str(p) for p in [args.data / "level1", args.data / "level2", *args.data.glob("*.assets")]))
textures = {}
for reader in env.objects:
    if reader.type.name == "Texture2D":
        tex = reader.read()
        textures.setdefault(tex.m_Name, tex)

layers = ["BackdropFarLayer", "BackdropNearLayer", "BackgroundFarLayer", "BackgroundNearLayer",
          "GameLayer", "ForegroundFarLayer", "ForegroundNearLayer"]
ratios = [1/7, .25, .5, .75, 1, 1, 1.1]
images, indices, frames = [], {}, []
placements = [[] for layer in layers]
cliffs = {side:[[] for layer in layers] for side in ("CliffLeft","CliffRight")}
def add_sprite(sprite,tint,cliff=False):
    name=sprite.m_Name
    key = (name, tint)
    if key not in indices:
        rd = sprite.m_RD
        packed = rd.texture.deref_parse_as_object()
        tex = packed
        if rd.settingsRaw & 1:
            tex = textures.get(name) or textures.get(name.rsplit("_", 1)[0])
        rect = sprite.m_Rect
        width, height = round(rect.width), round(rect.height)
        if tex:
            left, top = round(rect.x), tex.m_Height-round(rect.y+rect.height)
            source = tex.image.convert("RGBA").crop((left, top, left+width, top+height))
        elif cliff and rd.settingsRaw == 65:
            off=rd.textureRectOffset
            left,bottom=round(rd.textureRect.x-off.x),round(rd.textureRect.y-off.y)
            tex=get_image(sprite,rd.texture,rd.alphaTexture)
            pixels=np.array(tex.crop((left,bottom,left+width,bottom+height)).convert("RGBA"))
            # Unity 5.3 packs unrelated sprites into the transparent corners.
            # Keep only pixel centres covered by this sprite's original mesh.
            yy,xx=np.ogrid[:height,:width]
            px,py=xx+.5,yy+.5
            pivot=(width/2+sprite.m_Offset.x,height/2+sprite.m_Offset.y)
            vertices=[(v.pos.x*sprite.m_PixelsToUnits+pivot[0],v.pos.y*sprite.m_PixelsToUnits+pivot[1]) for v in rd.vertices]
            mask=np.zeros((height,width),dtype=bool)
            def edge(a,b):
                return (b[0]-a[0])*(py-a[1])-(b[1]-a[1])*(px-a[0])
            for i in range(0,len(rd.indices),3):
                a,b,c=(vertices[rd.indices[i+j]] for j in range(3))
                ab,bc,ca=edge(a,b),edge(b,c),edge(c,a)
                mask |= ((ab>=0)&(bc>=0)&(ca>=0)) | ((ab<=0)&(bc<=0)&(ca<=0))
            pixels[~mask]=0
            source=Image.fromarray(pixels).transpose(Image.Transpose.FLIP_TOP_BOTTOM)
        elif name.startswith("tiles_") and ((rd.settingsRaw >> 2) & 15) == 0:
            # The five ground strips are horizontal quads in an unrotated atlas.
            r, off = rd.textureRect, rd.textureRectOffset
            left, top = round(r.x), packed.m_Height-round(r.y+r.height)
            cut = packed.image.crop((left, top, left+round(r.width), top+round(r.height)))
            source = Image.new("RGBA", (width, height))
            source.paste(cut, (round(off.x), height-round(off.y)-cut.height))
        else:
            return None
        if tint != (255,255,255,255):
            source = source.point([round(i*m/255) for m in tint for i in range(256)])
        offset = sprite.m_Offset
        pivot_x = width/2+offset.x
        pivot_y = height/2-offset.y
        indices[key] = len(frames)
        frames.append([name, 0, 0, width, height, pivot_x, pivot_y, sprite.m_PixelsToUnits])
        images.append(source)
    return indices[key]

for reader in env.objects:
    if reader.assets_file.name not in ("level1","level2") or reader.type.name != "SpriteRenderer":
        continue
    renderer = reader.read()
    if not renderer.m_Sprite.path_id or not renderer.m_Enabled:
        continue
    node = renderer.m_GameObject.deref_parse_as_object().m_Component[0][-1].deref_parse_as_object()
    x = y = z = 0.0
    sx = sy = 1.0
    hierarchy = []
    cliff = None
    while node:
        go = node.m_GameObject.deref_parse_as_object()
        if not go.m_IsActive:
            hierarchy = []
            break
        hierarchy.append(go.m_Name)
        if reader.assets_file.name=="level1" and go.m_Name in cliffs:
            cliff=go.m_Name
            break
        x = node.m_LocalPosition.x + x * node.m_LocalScale.x
        y = node.m_LocalPosition.y + y * node.m_LocalScale.y
        z += node.m_LocalPosition.z
        sx *= node.m_LocalScale.x
        sy *= node.m_LocalScale.y
        node = node.m_Father.deref_parse_as_object() if node.m_Father.path_id else None
    layer = next((k for k in layers if k in hierarchy), None)
    if not layer:
        continue
    sprite = renderer.m_Sprite.deref_parse_as_object()
    name = sprite.m_Name
    if reader.assets_file.name=="level1":
        if cliff is None or not name.startswith("cliff_"):
            continue
    else:
        if layer == "ForegroundNearLayer" or (layer == "GameLayer" and not name.startswith("tiles_")):
            continue
        if name.startswith(("cliff", "treasure", "statue", "light_")):
            continue
    color = renderer.m_Color
    tint = tuple(round(255*v) for v in (color.r, color.g, color.b, color.a))
    index=add_sprite(sprite,tint,cliff)
    if index is None:
        continue
    category = layers.index(layer)
    target=cliffs[cliff] if cliff else placements
    target[category].append([index, round(x,4), round(y,4), round(z,4),
                                 round(sx*(-1 if renderer.m_FlipX else 1),4),
                                 round(sy*(-1 if renderer.m_FlipY else 1),4)])

projectiles={}
for reader in env.objects:
    if reader.assets_file.name=="resources.assets" and reader.type.name=="Sprite" and reader.peek_name() in ("arrow","boulder_0","boulder_1"):
        sprite=reader.read()
        projectiles[sprite.m_Name]=add_sprite(sprite,(255,255,255,255))
assert len(projectiles)==3 and None not in projectiles.values()
assert all(sum(map(len,entries))==5 for entries in cliffs.values())

width = 2048
x = y = row_height = 0
for i, frame in sorted(enumerate(frames), key=lambda item:-item[1][4]):
    w, h = images[i].size
    if x+w > width:
        x, y, row_height = 0, y+row_height, 0
    frame[1:3] = [x, y]
    x += w
    row_height = max(row_height, h)
atlas = Image.new("RGBA", (width, y+row_height))
for frame, bitmap in zip(frames, images):
    atlas.paste(bitmap, (frame[1], frame[2]))
for group in [placements,*cliffs.values()]:
    for layer in group:
        layer.sort(key=lambda p:-p[3])
args.out.mkdir(parents=True, exist_ok=True)
atlas.save(args.out / "landscape.png", optimize=True)
manifest = dict(layers=layers, ratios=ratios, frames=frames, placements=placements,cliffs=cliffs,projectiles=projectiles)
(args.out / "landscape-data.js").write_text("globalThis.classicLandscape="+json.dumps(manifest,separators=(",",":"))+";\n", encoding="utf8")
print(len(frames), "sprite/tint combinations,", [len(layer) for layer in placements], "placed objects")
