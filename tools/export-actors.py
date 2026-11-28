"""Read the locally installed Classic actors and their serialized animation bindings."""
import argparse,bisect,csv,hashlib,json,struct
from collections import Counter
from pathlib import Path
from PIL import Image
import UnityPy

cli=argparse.ArgumentParser(description='按动画绑定生成 Classic 1062187 本机角色图集')
cli.add_argument('--data',type=Path,required=True,help='已校验的原版 Kingdom_Data 目录')
cli.add_argument('--out',type=Path,required=True,help='学习版 assets 目录')
cli.add_argument('--evidence',type=Path,help='可选精灵对象索引 JSON')
opts=cli.parse_args();base=opts.data;out=opts.out;out.mkdir(exist_ok=True,parents=True)
hashes={'resources.assets':'5a12caff539e156ee28a97040c0935e63f00e8d22b48f22a0910bce1934e0c31',
 'resources.assets.resS':'38b2f3edbab92a488bbb6f33821f92e6c19907ca7739c2ae8a518fb762c2010e',
 'sharedassets0.assets.resS':'bdda9a002d81e947d8f957008a2a2d5f19f8629e11818c17cdb5bc291099498e',
 'sharedassets0.assets':'56e674f30533439298311a24f789e02ca95c7583d112710a789659193fbec286',
 'sharedassets2.assets':'65912e5bc77d28905e7c808a054f17b34f4c579f20a1cbde42d7b53d9a764d3a',
 'sharedassets2.assets.resS':'a4411ed820aff5ac24204f111dec2725d6caa7870e163e518eac4dd0f5c0463a'}
for name,digest in hashes.items():
 with (base/name).open('rb') as fh:
  if hashlib.file_digest(fh,'sha256').hexdigest()!=digest:raise ValueError('非原版数据：'+name)
env=UnityPy.load(*[str(p) for p in [*base.glob('*.assets'),base/'globalgamemanagers']])
objects={(o.assets_file.name,o.path_id):o for o in env.objects}
stems={'archer','beggar','boss','bunny','deer','farmer','knight','merchant','mule','ogre','peasant','squid','troll','worker'}
curves={};frames=[];images=[];keys={};names=[];textures={};catalog=[]
def sprite(o):
 key=o.assets_file.name,o.path_id
 if key in keys:return keys[key]
 s=o.parse_as_object();d=o.read_typetree(check_read=False)
 tex=s.m_RD.texture.deref();tk=(tex.assets_file.name,tex.path_id)
 if tk not in textures:textures[tk]=tex.parse_as_object().image.convert('RGBA')
 atlas=textures[tk];r=d['m_Rect'];x,y,w,h=[round(r[n])for n in ('x','y','width','height')]
 rd=d['m_RD']
 if rd['settingsRaw']&1:
  if rd['settingsRaw']!=65:raise ValueError('Unexpected packing transform '+s.m_Name)
  off=d['m_Offset'];px=w/2+off['x'];py=h/2+off['y'];u=rd['uvTransform']
  x=round(u['y']-px);y=round(u['w']-py)
 full=atlas.crop((x,atlas.height-y-h,x+w,atlas.height-y))
 if rd['settingsRaw']&1:
  # The 5.3 build uses legacy triangle lists. Remove adjacent tightly packed
  # objects that share the same rectangle, testing pixel centers in sprite space.
  verts=[(v['pos']['x']*d['m_PixelsToUnits']+px,h-py-v['pos']['y']*d['m_PixelsToUnits']) for v in rd['vertices']]
  ix=rd['indices'];triangles=[tuple(verts[k] for k in ix[i:i+3])for i in range(0,len(ix),3)]
  def inside(tx,ty,triangle):
   signs=[(b[0]-a[0])*(ty-a[1])-(b[1]-a[1])*(tx-a[0]) for a,b in zip(triangle,triangle[1:]+triangle[:1])]
   return min(signs)>=-1e-5 or max(signs)<=1e-5
  pix=full.load()
  for iy in range(h):
   for j in range(w):
    if pix[j,iy][3] and not any(inside(j+.5,iy+.5,tri) for tri in triangles):pix[j,iy]=(0,0,0,0)
 bb=full.getchannel('A').getbbox() or (0,0,1,1)
 image=full.crop(bb)
 offset=d['m_Offset'];anchorX=w/2+offset['x']-bb[0];anchorY=h/2-offset['y']-bb[1]
 i=len(frames);keys[key]=i;names.append((key,s.m_Name))
 frames.append([0,0,image.width,image.height,round(anchorX,3),round(anchorY,3),round(d['m_PixelsToUnits'],3)])
 images.append(image);return i
def resolve(o,ptr):
 filename=o.assets_file.name if ptr['m_FileID']==0 else o.assets_file.externals[ptr['m_FileID']-1].name
 return objects.get((filename,ptr['m_PathID']))
def asfloat(k):return struct.unpack('<f',struct.pack('<I',k))[0]
def bindings(d):
 stream=d['m_MuscleClip']['m_Clip']['data'];raw=stream['m_StreamedClip']['data'];idx=0;tracks={}
 while idx<len(raw):
  time=asfloat(raw[idx]);count=raw[idx+1];idx+=2
  for _ in range(count):
   k=raw[idx];coeff=tuple(asfloat(c)for c in raw[idx+1:idx+5]);idx+=5
   tracks.setdefault(k,[]).append((time,coeff))
 for k,data in tracks.items():tracks[k]=([t for t,_ in data],[c for _,c in data])
 dense=stream['m_DenseClip'];start=stream['m_StreamedClip']['curveCount'];constStart=start+dense['m_CurveCount'];constant=stream['m_ConstantClip']['data']
 def at(k,t):
  if k<start:
   times,coeffs=tracks[k];i=max(0,bisect.bisect_right(times,t+1e-6)-1);a,b,c,v=coeffs[i]
   delta=max(0,t-times[i]) if times[i]>-1e10 else 0
   return ((a*delta+b)*delta+c)*delta+v
  if k<constStart:
   row=max(0,min(dense['m_FrameCount']-1,round((t-dense['m_BeginTime'])*dense['m_SampleRate'])))
   return dense['m_SampleArray'][row*dense['m_CurveCount']+k-start]
  return constant[k-constStart]
 return at
def strip(frames):
 return [[i,v] for i,v in enumerate(frames) if i==0 or v!=frames[i-1]]
def build_clip(o,d):
 mus=d['m_MuscleClip']; binding=d['m_ClipBindingConstant'];rate=d['m_SampleRate']
 ticks=max(1,round((mus['m_StopTime']-mus['m_StartTime'])*rate));total=0;spriteTrack=None;anchors={};armTrack=None
 for b in binding['genericBindings']:
  if b['isPPtrCurve'] and b['classID']==212 and b['path']==0:spriteTrack=total
  if b['isPPtrCurve'] and b['classID']==212 and b['path']==2685614196:armTrack=total
  if b['classID']==4 and b['attribute']==1 and b['path'] in (2444792544,842536051,130111906):
   anchors[{2444792544:'crown',842536051:'torch',130111906:'head'}[b['path']]]=total
  total+=(4 if b['attribute']==2 else 3) if b['classID']==4 and b['attribute'] in (1,2,3,4) else 1
 if spriteTrack is None:return
 at=bindings(d)
 keys=[];arms=[]; attachment={k:[] for k in anchors}
 for i in range(ticks):
  t=mus['m_StartTime']+i/rate
  # Sprite bindings are discrete indices. Their stored tangent coefficients are zero.
  ref=binding['pptrCurveMapping'][round(at(spriteTrack,t))]
  obj=resolve(o,ref)
  keys.append(-1 if obj is None else sprite(obj))
  if armTrack is not None:
   ref=binding['pptrCurveMapping'][round(at(armTrack,t))];part=resolve(o,ref)
   arms.append(-1 if part is None else sprite(part))
  for k,ch in anchors.items():attachment[k].append([round(at(ch,t),5),round(at(ch+1,t),5)])
 curves[d['m_Name']]={'hz':round(rate,4),'length':ticks,'loop':bool(mus['m_LoopTime']),'keys':strip(keys)}
 if attachment:curves[d['m_Name']]['joints']={k:strip(v) for k,v in attachment.items()}
 if arms:curves[d['m_Name']]['arm']=strip(arms)
 catalog.append([o.assets_file.name,d['m_Name'],o.path_id,rate,round(mus['m_StopTime']-mus['m_StartTime'],6),
                 ticks,len(set(keys)-{-1}),len(strip(keys)),'是' if mus['m_LoopTime'] else '否'])
for o in env.objects:
 if o.type.name!='AnimationClip' or o.assets_file.name not in ('resources.assets','sharedassets0.assets','sharedassets2.assets'):continue
 d=o.read_typetree(check_read=False);n=d['m_Name']
 if n=='fire_small_burn' or n.split('_',1)[0] in stems or n.startswith(('player_king_','player_horse_','player_queen_')):build_clip(o,d)
extra={}
for o in env.objects:
 if o.type.name!='Sprite':continue
 s=o.parse_as_object();n=s.m_Name
 if o.assets_file.name=='resources.assets' and n.startswith('troll_masks_'):extra[n]=sprite(o)
 if o.assets_file.name=='sharedassets0.assets' and o.path_id in (87,105,122):extra[{87:'torch',105:'crown',122:'queenCrown'}[o.path_id]]=sprite(o)
width=512;x=y=row_h=0
for i in sorted(range(len(images)),key=lambda i:(-images[i].height,-images[i].width,i)):
 im=images[i]
 if x+im.width+1>width:x=0;y+=row_h+1;row_h=0
 frames[i][:2]=[x,y];x+=im.width+1;row_h=max(row_h,im.height)
atlas=Image.new('RGBA',(width,y+row_h));masks=Image.new('RGBA',(width,atlas.height*2))
recolored={v for k,c in curves.items() if k.split('_')[0] in {'archer','beggar','farmer','knight','peasant','player','worker'}
           for _,v in c['keys'] if v>=0}
has_mask={}
for i,(region,im) in enumerate(zip(frames,images)):
 pos=tuple(region[:2]);buf=im.copy();raw=im.load();visible=buf.load()
 if i in recolored:
  layers=[Image.new('RGBA',im.size) for _ in range(2)]
  pigments=[layer.load() for layer in layers];flags=0
  for py in range(im.height):
   for px in range(im.width):
    r,g,b,a=raw[px,py]
    if a<128:visible[px,py]=(0,0,0,0);continue
    visible[px,py]=(r,g,b,255)
    if a>=224:continue
    dye=0 if a>=192 else 1;flags |= 1<<dye
    pigments[dye][px,py]=(r,r,r,255)
  if flags:
   has_mask[i]=flags
   for j,layer in enumerate(layers):masks.paste(layer,(pos[0],pos[1]+atlas.height*j))
 atlas.paste(buf,pos)
atlas.save(out/'actors.png',optimize=True)
masks.save(out/'actor-dyes.png',optimize=True)
meta={'units':40,'frames':frames,'clips':curves,'extra':extra,'masked':has_mask,'height':atlas.height}
(out/'actor-frames.js').write_text('// Original installation, Build 1062187. Timings are clip frame ticks.\n'+
 'globalThis.CLASSIC_ACTOR_FRAMES='+json.dumps(meta,separators=(',',':'))+';\n','utf8')
with (out/'角色动画索引.csv').open('w',encoding='utf-8-sig',newline='') as fh:
 writer=csv.writer(fh);writer.writerow(['原Unity资源文件','动画片段','原对象编号','采样帧率','时长(秒)','时间轴帧数','不同精灵数','换帧键数','原片段循环'])
 writer.writerows(sorted(catalog,key=lambda row:row[1]))
if opts.evidence:opts.evidence.write_text(json.dumps({'hashes':hashes,'sprites':names,'clips':{k:[v['hz'],v['length'],len(v['keys'])] for k,v in curves.items()}},ensure_ascii=False),'utf8')
print(len(frames),'sprites,',len(curves),'clips,',sum(len(c['keys'])for c in curves.values()),'keys,',atlas.size,'atlas;',extra)
print(Counter(k.split('_')[0]for k in curves))
