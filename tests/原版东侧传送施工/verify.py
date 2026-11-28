"""Verify the native build and place it before any possible travel claim."""
import gzip
import hashlib
import json
from pathlib import Path

base = Path(__file__).resolve().parent
data = json.loads((base / "east19.json").read_text())
events = gzip.decompress((base / "east19-events.txt.gz").read_bytes())
assert hashlib.sha256(events).hexdigest() == data["eventSHA256"]
rows = [line.split("|") for line in events.decode().splitlines()]
assert data["nativeExit"] == 0 and data["sourceSaveUnchanged"]
load = next(r for r in rows if r[0]=="load")
assert float(load[6]) == 106 and int(load[4]) == 8
rift = load[5]
spend = [r for r in rows if r[0]=="wallet" and r[4] == rift]
assert [int(r[1]) for r in spend] == data["constructionPayments"]
assert [int(r[2]) for r in spend] == [8,7,6,5,4]
assert [int(r[3]) for r in spend] == [7,6,5,4,3]
pay = next(r for r in rows if r[0]=="native" and r[2]=="Pay" and r[3]==rift)
assert int(pay[1]) == data["constructionAccepted"] and float(pay[4]) == 106
gate = next(r for r in rows if r[0]=="world" and r[2]=="entrance")
assert int(gate[1]) == data["permanentEntranceFirstObserved"] and gate[3].startswith("Teleporter(Clone)@")
worker = next(x for x in gate if x.startswith("worker=")).split(",")[0]
assert abs(float(worker.split(":")[-1])-106)<0.2
assert not any(r[0]=="native" and r[2] in ("Initialize","CreatedByTeleporter","Link","TeleportPlayer") for r in rows)
end = next(r for r in rows if r[0]=="finished")
assert end[2:5] == ["trips=0","links=0","landing=-1"]
print("East 106: five ordinary payments, one completed permanent entrance, zero trips.")
