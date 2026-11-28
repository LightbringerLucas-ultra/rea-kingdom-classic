"""Replay the ledger and verify native rift, entrance and cursor callbacks in a portable excerpt."""
from pathlib import Path
import gzip
import hashlib
import json
import sys


base=Path(__file__).resolve().parent
label=sys.argv[1]
case=json.loads((base/(label+'.json')).read_text('utf8'))
raw=gzip.decompress((base/(label+'-events.txt.gz')).read_bytes())
assert hashlib.sha256(raw).hexdigest()==case['eventsSHA256']
rows=[s.split('|') for s in raw.decode().splitlines()]
tag=lambda t:[r for r in rows if r[0]==t]
events=tag('native')
assert case['nativeEvents']==events and case['load']==tag('load')[0]
if 'walletChanges' in case: assert case['walletChanges']==tag('wallet')
assert case['finished']==tag('finished')[-1] and case['controlChanges']==len(tag('key'))
assert case['sourceSaveUnchanged'] and case['nativeExit']==0
initial=case['source']['sourceRift']
rift=next(r for r in events if r[2]=='Pay' and r[3].startswith('TeleporterRift(') and abs(float(r[4])-initial)<.01)
def completed_fee(target, accepted, expected):
    observations=[r for r in tag('wallet') if r[4]==target and 0<=int(accepted)-int(r[1])<=70]
    cancelled=max((i for i,r in enumerate(observations) if r[5]=='None'),default=-1)
    paid=[r for r in observations[cancelled+1:] if r[5] in ('Transaction','Completed') and int(r[2])-int(r[3])==1]
    assert len(paid)==expected and paid[-1][5]=='Completed'
    return paid
cost=completed_fee(rift[3],rift[1],5)
assert len(cost)==5 and all(int(r[2])-int(r[3])==1 for r in cost) and cost[-1][5]=='Completed'
gate=next(r for r in events if r[2]=='Pay' and r[3].startswith('Teleporter('))
charge=[r for r in tag('wallet') if r[4]==gate[3] and r[5]=='Completed' and int(r[2])-int(r[3])==1 and 0<=int(gate[1])-int(r[1])<=12]
assert len(charge)==1
cursor=next(r for r in events if r[2]=='Initialize')
finish=next(r for r in events if r[2]=='FadeOutAndDestroy')
assert int(rift[1])<int(gate[1])==int(cursor[1])<int(finish[1])
assert not any(r[2]=='AbortTeleport' and int(r[1])<=int(finish[1]) for r in events)
assert any(r[4]=='True' for r in tag('aim') if int(r[1])<=int(finish[1]))
assert abs(float(gate[4])-initial)<.01 and abs(float(cursor[4])-initial)<.01
assert abs(float(finish[5].split('=')[1])-float(finish[4]))<.01
assert abs(float(finish[4])-initial)>2
created=[r for r in events if r[2]=='CreatedByTeleporter']
if created:
    assert int(created[0][1])==int(finish[1]) and abs(float(created[0][4])-float(finish[4]))<.01
links=[r for r in events if r[2]=='Link']
trips=[r for r in events if r[2]=='TeleportPlayer']
if links:
    assert len(created)==1
    pair=next(r for r in events if r[2]=='Pay' and r[3]==created[0][3])
    completed_fee(pair[3],pair[1],5)
    assert int(links[0][1])==int(pair[1])
for trip in trips:
    assert links and int(trip[1])>int(links[0][1])
    departure=next(r for r in events if r[2]=='Pay' and r[1]==trip[1] and r[3]!=trip[3])
    before=float(trip[5].split('=')[1]); target=float(trip[4])
    assert abs(before-float(departure[4]))<1 and abs(before-target)>2
    assert any(r[4]==departure[3] and r[5]=='Completed' and int(r[2])-int(r[3])==1 and 0<=int(trip[1])-int(r[1])<=12 for r in tag('wallet'))
    assert any(r[2] in ('linked','evade-linked') and 0<=int(r[1])-int(trip[1])<=3 and abs(float(r[4][2:])-target)<0.1 for r in tag('world'))
if len(trips)>=2:
    assert trips[0][3]!=trips[1][3]
print('Original native callbacks verified:',label,'rift',initial,'payment',len(cost),'entrance',len(charge),
      'landing',finish[4],'exit rifts',len(created),'links',len(links),'linked trips',len(trips))
