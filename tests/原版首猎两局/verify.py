"""Verify both saved event streams using only Python's standard library."""
from collections import Counter
from pathlib import Path
import gzip
import hashlib
import json


base = Path(__file__).resolve().parent
data = json.loads((base / 'new-hunts.json').read_text('utf8'))
controls_sha = '538ec89ba65a9920f5ea54f6c5d79e776f523bb631bf8563989605da156f8ae2'


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def actor(target):
    return target.rsplit('@', 1)[0]


def verify(label, case):
    raw = gzip.decompress((base / (label + '-events.txt.gz')).read_bytes())
    assert digest(raw) == case['excerptSHA256']
    lines = [r.split('|') for r in raw.decode().splitlines()]

    def events(tag):
        return [r for r in lines if r[0] == tag]

    assert [(r[1], int(r[-1])) for r in events('seed')] == [
        ('Level.Generate:entry', 731615947), ('first-normal-Game-frame:before-input', 8283861)]
    keys = [list(map(int, r[1:])) for r in events('keys')]
    assert len(keys) == case['keys'] == 338 and keys[-1][0] == 3544
    assert digest(json.dumps(keys, separators=(',', ':')).encode()) == data['keySHA256'] == controls_sha
    assert [r[1] for r in events('finished')] == ['4000']

    warrens = {r[3]: (int(r[1]), r[2], float(r[4])) for r in events('warren')}
    assert warrens == {w['id']: (w['frame'], w['grass'], w['x']) for w in case['warrens']}
    assert len(events('birth')) == len(case['births'])
    ordinal = Counter()
    for b in events('birth'):
        rabbit, nest = b[3:5]
        ordinal[nest] += 1
        born = case['births'][rabbit]
        assert (int(b[1]), nest, ordinal[nest]) == (born['frame'], born['nest'], born['ordinal'])
        assert float(b[6]) == float(b[5]) == warrens[nest][2] == born['birthX'] == born['nestX']
        goal = next((r for r in events('hop-goal') if r[2] == rabbit), None)
        motion = next((r for r in events('rabbit') if r[2] == rabbit and abs(float(r[4])) > .01), None)
        assert born['firstGoal'] == ([int(goal[1]), float(goal[4])] if goal else None)
        assert born['firstMotion'] == ([int(motion[1]), float(motion[3]), float(motion[4])] if motion else None)

    cash = events('cash')
    first_wallet = next(r for r in cash if r[2] == 'wallet' and r[3].startswith('Archer('))
    archer = case['firstArcher']
    assert archer == first_wallet[3]
    assert [int(first_wallet[i]) for i in (1, 4, 5)] == case['firstArcherWallet']
    ledger, receipts = {}, []
    for r in cash:
        if r[2] == 'drop':
            ledger[r[3]] = r
        elif r[2] == 'pickup':
            drop = ledger.pop(r[3], None)
            if drop and drop[4].startswith(('Bunny(', 'Deer(')):
                assert r[5] == drop[4]
                receipts.append(dict(animal=r[5], coin=r[3], drop=int(drop[1]), recipient=r[4], pickup=int(r[1])))
    assert receipts == case['wildlifeReceiptsBeforeOrAt']
    first = next(record for record in receipts if record['recipient'] == archer)
    assert first == case['firstHuntCoin']
    stop = first['pickup']
    assert any(int(r[1]) == stop and r[2:4] == ['wallet', archer] and r[4:6] == ['1', '2'] for r in cash)

    hunts = events('hunt')
    follow = next(r for r in hunts if int(r[1]) >= first['drop'] and actor(r[11]) == first['coin'])
    assert follow[4] == 'GrabCoin' and int(follow[1]) == case['firstFollow']
    first_lock = next(r for r in hunts if r[9] != '-')
    assert (int(first_lock[1]), actor(first_lock[9]), first_lock[8]) == (
        case['firstTarget']['frame'], case['firstTarget']['id'], case['firstTarget']['patrol'])
    deer = next(r for r in hunts if r[9].startswith('Deer('))
    assert int(deer[1]) > stop and [int(deer[1]), actor(deer[9])] == case['firstDeerTarget']
    actual = [r for r in events('fire') if r[2] == archer]
    first_deer_arrow = next(r for r in actual if r[8].startswith('Deer('))
    assert [int(first_deer_arrow[1]), first_deer_arrow[8]] == case['firstDeerArrow']
    volley = [r for r in actual if int(r[1]) <= stop]
    assert len(volley) == len(case['attempts'])
    steps = [r for r in events('bow-step') if r[3] == archer]
    for shot, recorded in zip(volley, case['attempts']):
        frame, arrow, target = int(shot[1]), shot[5], shot[8]
        draw = next(r for r in reversed(steps) if r[2] == 'prepare' and int(r[1]) <= frame)
        assert (arrow, target, draw[6]) == (recorded['arrow'], recorded['target'], target)
        assert (int(draw[1]), frame, frame - int(draw[1])) == (recorded['prepare'], recorded['fire'], 13)
        next_shot = next((int(r[1]) for r in events('fire') if r[5] == arrow and int(r[1]) > frame), stop + 1)
        contacts = [r for r in events('contact') if r[2] == arrow and frame <= int(r[1]) < next_shot]
        damages = [[int(r[1]), r[8]] for r in contacts if any(
            h[1] == r[1] and h[2] == r[8] and h[7] == archer and h[5:7] == ['1', '1'] for h in events('hurt'))]
        assert [[int(r[1]), r[8]] for r in contacts] == recorded['contacts'] and damages == recorded['hit']
    assert [[int(r[1]), r[2], r[6], float(r[-1])] for r in steps if r[2] in ('pause', 'unpause')] == case['shootingPauses']
    first_draw = next(r for r in steps if r[2] == 'prepare')
    assert first_draw[6] == case['firstPrepare']['prey'] and int(first_draw[1]) == case['firstPrepare']['frame']
    near = next(r for r in events('nearby') if r[1] == first_draw[1])
    assert [v.split(':')[:2] for v in near[2].split(',') if v.startswith('Deer(')] == case['localDeerAtFirstDraw']
    assert any([first['drop'], first['animal']] in s['hit'] for s in case['attempts'])
    return len(case['births']), len(volley), first['drop'], stop


assert data['build'] == 1062187 and set(data['sessions']) == {'a', 'b'}
assert verify('a', data['sessions']['a']) == (13, 4, 1733, 1832)
assert verify('b', data['sessions']['b']) == (13, 2, 1570, 1649)
print('Verified A and B: 338 input changes each; 26 births; first hunter coins at 1832 and 1649.')
