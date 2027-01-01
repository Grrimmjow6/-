"""Real run on this PC with invented people. usage: python selfcheck.py <step> ...   steps: sam lina looks solo cafe park kitchen"""
import base64
import json
import os
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
DATA = HERE.parent / "studio-check"
OUT = HERE.parent / "tools" / "selftest-out"
URL = "http://127.0.0.1:7870/api/"
T0 = time.time()
DATA.mkdir(exist_ok=True)
server = subprocess.Popen([sys.executable, str(HERE / "app.py")], env=dict(os.environ, STUDIO_DATA=str(DATA), STUDIO_NO_BROWSER="1"))


def call(path, body=None):
    token = json.loads((DATA / "access.json").read_text())["token"]
    req = urllib.request.Request(URL + path, json.dumps(body).encode() if body is not None else None,
                                 {"Content-Type": "application/json", "x-studio": "1", "Cookie": "studio=" + token})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=120) as r:
        return json.loads(r.read())


def finish(wanted=None):
    seen = set()
    while True:
        jobs = call("jobs")["jobs"]
        for j in jobs:
            key = (j["id"], j["message"])
            if key not in seen:
                seen.add(key)
                print(f"{time.time() - T0:5.0f}s {j['title'].encode('ascii', 'replace').decode()}: {j['message'].encode('ascii', 'replace').decode()}", flush=True)
        if all(j["state"] in ("done", "failed", "cancelled") for j in jobs):
            return next((j["result"] for j in jobs if j["id"] == wanted), None)
        if time.time() - T0 > 570:
            sys.exit("out of time")
        time.sleep(2)


def ids(*names):
    return [next(c["id"] for c in call("state")["characters"] if c["name"] == n) for n in names]


DUO = dict(cafe="Sam and Lina talk in a cozy cafe", park="Sam and Lina walk in a park in autumn", kitchen="Lina and Sam argue in a kitchen")

try:
    while True:
        try:
            call("jobs")
            break
        except OSError:
            time.sleep(2)
    for step in sys.argv[1:]:
        if step == "sam":
            photo = base64.b64encode((OUT / "real_base.png").read_bytes()).decode()
            look = finish(call("read-photo", dict(photo=photo))["id"])
            print("read from photo:", look)
            call("characters", dict(name="Sam", age="45", height="tall", build="average", face=photo, gender="man", hair=look["hair"],
                                    facial_hair=look["facial_hair"], outfit="navy blue wool sweater, dark jeans, brown boots", extra=look["extra"]))
        elif step == "lina":
            who = dict(name="Lina", age="28", height="average", build="slim", gender="woman", hair="long curly red hair",
                       outfit="green coat, white scarf, black trousers")
            picks = finish(call("faces", who)["id"])
            call("characters", dict(who, face=picks[0]))
        elif step == "looks":
            for c in ids("Sam", "Lina"):
                call(f"characters/{c}/look", {})
        elif step == "solo":
            call("stories", dict(title="Solo", characters=ids("Sam"), text="Sam drinks from a coffee cup in an old cafe\nSam runs down a rainy street at night, full body"))
        elif step in DUO:
            call("stories", dict(title=step, characters=ids("Sam", "Lina"), text=DUO[step]))
        finish()
    for s in call("state")["stories"]:
        print(s["title"], [(x["text"], x.get("match"), "clothes", x.get("clothes"), "hands", x.get("hands"), x.get("note"), x["id"]) for x in s["scenes"]], s["id"])
finally:
    subprocess.run(["taskkill", "/PID", str(server.pid), "/T", "/F"], capture_output=True)
