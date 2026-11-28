from pathlib import Path
from collections import defaultdict
import hashlib
import json
import argparse
import gzip

parser=argparse.ArgumentParser(description='Reconstruct the observations from two native sessions and two menu reloads.')
parser.add_argument('--input',type=Path,default=Path(__file__).resolve().parent)
parser.add_argument('--verify',type=Path,help='compare with this fixture without writing it')
args=parser.parse_args()
home=args.input
def raw(p):
    if p.is_file():return p.read_bytes()
    return gzip.decompress(p.with_suffix('.log.gz').read_bytes())
sha=lambda p:hashlib.sha256(raw(p)).hexdigest()
rows=lambda p:[r.split('|') for r in raw(p).decode('utf-8-sig').splitlines()]
def uid(label):
    return int(label.split('@')[1]) if label!='-' else None
def labels(v):
    return [uid(x) for x in v.split(',')] if v else []
def sample(x):
    return ['d' if x[2].startswith('Deer') else 'r',uid(x[2]),*map(float,x[3:9])]
def current(x):
    return [[uid(t),float(t.rsplit('@',1)[1])] for t in x.split(',')] if x else []

path=home/'observed/replay-observations.log'
data=rows(path); training={'sha256':sha(path),'refreshes':[]}
scans=[r for r in data if r[0]=='scanner']; prev=None; nearby=defaultdict(list)
for r in data:
    if r[0]=='body':nearby[int(r[1])].append(sample(r))
for r in scans:
    f=int(r[1])
    if prev!=r[3] and f%3==0 and float(r[2])==float(r[3]):
        training['refreshes'].append([f,float(r[5]),float(r[6]),labels(r[7]),nearby[f]])
    prev=r[3]
training['sampleCount']=len(scans)
path=home/'holdout/replay-observations.log';data=rows(path)
assert any(r[:2]==['finished','4000'] for r in data)
q=[r for r in data if r[0]=='query'];assert len({r[5] for r in q})==1
hold={'sha256':sha(path),'queries':[],'refreshes':{},'nearby':{},'instant':{}}
b=next(r for r in q if r[2]=='born')
hold['birth']=[int(b[1]),float(b[3]),float(b[4]),labels(b[8])]
near=defaultdict(list)
centres={}
for r in data:
    if r[0]=='candidate':
        f=int(r[1])
        # Second overlap query covers 12 units on both sides. Bounding edges and
        # facing are measured independently of the archer's returned candidates.
        near[f].append(['d' if r[3].startswith('Deer') else 'r',uid(r[3]),*map(float,r[4:12])])
    elif r[0]=='body':
        hold['nearby'].setdefault(int(r[1]),[]).append(sample(r))
    elif r[0]=='scanner' and int(r[1])%3==0:
        hold['nearby'].setdefault(int(r[1]),[])
    elif r[0]=='nearby':
        centres[int(r[1])]=[[uid(parts[0]),float(parts[1])] for parts in (a.split(':') for a in r[2].split(',') if a) if float(parts[2])>0]
for r in q:
    f=int(r[1])
    if r[2]=='filled':hold['refreshes'][f]=[labels(r[8]),near[f]]
    elif r[2]=='closest':hold['queries'].append([f,float(r[3]),float(r[4]),float(r[6]),current(r[8]),uid(r[9])])
queried={q[0] for q in hold['queries']}
hold['nearby']={k:v for k,v in hold['nearby'].items() if k in queried}
for frame,_,_,x,_,_ in hold['queries']:
    if frame in hold['nearby']:
        hold['instant'][frame]=[[a[1],a[2]] for a in hold['nearby'][frame]]
    elif abs(x)<12 and frame in centres:
        hold['instant'][frame]=centres[frame]
loaded=[]
for label in ('reload','reload2'):
    p=home/label/'reload-observations.log'
    d=rows(p)
    a=[[r[1],int(r[4]),int(r[5]),float(r[3]),float(r[6]),r[7],r[8]] for r in d if r[0]=='restored']
    assert a and sum(r[0]=='ApplyData' for r in a)==4
    loaded.append({'sha256':sha(p),'events':a,'decisions':[[r[1],r[2]=='True',r[3]=='True'] for r in d if r[0]=='choice']})
assert loaded[-1]['decisions']==[['Stand',True,True],['GrabCoin',True,True],['Flee',False,False],['Hunt',True,True]]
out={'build':1062187,'training':training,'holdout':hold,'menu':loaded}
serialized=json.dumps(out,separators=(',',':'))+'\n'
if args.verify:
    assert args.verify.read_text('utf8')==serialized, args.verify
else:
    (home/'study/tests/original-wildlife-scanner.json').write_text(serialized,'utf8')
print(training['sampleCount'],len(training['refreshes']),len(hold['queries']),len(hold['refreshes']))
