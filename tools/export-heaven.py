"""Extract the Classic level's sky sprite pivots, contours and lighting masks."""
from pathlib import Path
import argparse,hashlib,json
from PIL import Image
import UnityPy

parser=argparse.ArgumentParser()
parser.add_argument('data',type=Path,help='Original build 1062187 Kingdom_Data')
parser.add_argument('--out',type=Path,default=Path(__file__).resolve().parents[1]/'assets')
args=parser.parse_args()
digests={'sharedassets2.assets':'65912e5bc77d28905e7c808a054f17b34f4c579f20a1cbde42d7b53d9a764d3a',
         'sharedassets2.assets.resS':'a4411ed820aff5ac24204f111dec2725d6caa7870e163e518eac4dd0f5c0463a',
         'sharedassets0.assets.resS':'bdda9a002d81e947d8f957008a2a2d5f19f8629e11818c17cdb5bc291099498e',
         'resources.assets.resS':'38b2f3edbab92a488bbb6f33821f92e6c19907ca7739c2ae8a518fb762c2010e'}
for name,digest in digests.items():
    with (args.data/name).open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=digest:raise ValueError('原版资源校验失败 '+name)
env=UnityPy.load(*[str(p) for p in args.data.glob('*.assets')])
pieces=[];textures={}
for o in env.objects:
    if o.type.name!='Sprite' or o.assets_file.name!='sharedassets2.assets':continue
    s=o.parse_as_object();name=s.m_Name
    if name not in ('sun','moon','sun_glow') and not name.startswith(('clouds_','fog_','mist_')):continue
    if s.m_RD.settingsRaw!=65:raise ValueError('Unexpected sprite packing '+name)
    tex=s.m_RD.texture.deref()
    key=tex.assets_file.name,tex.path_id
    if key not in textures:textures[key]=tex.parse_as_object().image.convert('RGBA')
    texture=textures[key]
    w=round(s.m_Rect.width);h=round(s.m_Rect.height)
    px=w/2+s.m_Offset.x;py=h/2+s.m_Offset.y
    x=round(s.m_RD.uvTransform.y-px);y=texture.height-round(s.m_RD.uvTransform.w-py)-h
    crop=texture.crop((x,y,x+w,y+h));rd=o.read_typetree(check_read=False)['m_RD']
    points=[(v['pos']['x']*s.m_PixelsToUnits+px,h-py-v['pos']['y']*s.m_PixelsToUnits) for v in rd['vertices']]
    indices=rd['indices']
    triangles=[tuple(points[j] for j in indices[i:i+3]) for i in range(0,len(indices),3)]
    def contains(x,y,triangle):
        signs=[(b[0]-a[0])*(y-a[1])-(b[1]-a[1])*(x-a[0]) for a,b in zip(triangle,triangle[1:]+triangle[:1])]
        return min(signs)>=-0.00001 or max(signs)<=0.00001
    pixels=crop.load()
    for iy in range(h):
        for ix in range(w):
            if pixels[ix,iy][3] and not any(contains(ix+.5,iy+.5,tri) for tri in triangles):pixels[ix,iy]=(0,0,0,0)
            if name.startswith('clouds_') and not name.startswith('clouds_highlight'):
                r,g,b,a=pixels[ix,iy]
                # The native ShadowReceiver discards alpha below .01, then
                # applies (.5 + .5*alpha) at surviving cloud pixels.
                pixels[ix,iy]=(r,g,b,round((255+a)*.5)) if a>=3 else (0,0,0,0)
    inner=crop.getchannel('A').getbbox()
    pieces.append((name,crop.crop(inner),px-inner[0],h-py-inner[1]))
pieces.sort(key=lambda p:-p[1].height)
atlas=Image.new('RGBA',(512,sum(im.height+1 for _,im,*_ in pieces)));meta={};x=y=tall=0
for name,im,px,py in pieces:
    if x+im.width>512:x=0;y+=tall+1;tall=0
    atlas.paste(im,(x,y))
    meta[name]=[x,y,im.width,im.height,px,py]
    x+=im.width+1;tall=max(tall,im.height)
args.out.mkdir(exist_ok=True,parents=True)
atlas.crop((0,0,512,y+tall)).save(args.out/'heaven.png',optimize=True)
(args.out/'heaven-data.js').write_text('globalThis.classicHeaven='+json.dumps(meta,separators=(',',':'))+';\n','utf8')
print(len(meta),'sky sprites')
