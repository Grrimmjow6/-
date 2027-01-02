"""Real run on this PC with invented people. usage: python selfcheck.py <step> ...   steps: sam lina looks solo cafe park kitchen
flux | photo | anime pick the model; sara omar add the people of the test story; pair laugh pose draw without repairs, best-laugh with them;
fixface bigger work on the newest picture"""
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
    req = urllib.request.Request(URL + path, json.dumps(body).encode() if body is not None else None,
                                 {"Content-Type": "application/json", "x-studio": "1"})
    with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=120) as r:
        return json.loads(r.read())


def finish(wanted=None):
    seen = set()
    while True:
        jobs = call("jobs")["jobs"]
        for j in jobs:
            key = (j["id"], j["message"], str(j.get("progress", "")).split("/")[0] in ("4", "8", "12"))
            if key not in seen:
                seen.add(key)
                print(f"{time.time() - T0:5.0f}s {j['title'].encode('ascii', 'replace').decode()}: {j['message'].encode('ascii', 'replace').decode()} {j.get('progress', '')}", flush=True)
        if all(j["state"] in ("done", "failed", "cancelled") for j in jobs):
            return next((j["result"] for j in jobs if j["id"] == wanted), None)
        if time.time() - T0 > 570:
            sys.exit("out of time")
        time.sleep(2)


def ids(*names):
    return [next(c["id"] for c in call("state")["characters"] if c["name"] == n) for n in names]


DUO = dict(cafe="Sam and Lina talk in a cozy cafe", park="Sam and Lina walk in a park in autumn", kitchen="Lina and Sam argue in a kitchen")
PEOPLE = dict(sara=dict(gender="woman", age="29", height="average", build="average", hair="hair covered by a pink hijab", outfit="black medical scrubs, white shoes"),
              omar=dict(gender="man", age="33", height="average", build="average", hair="blue surgical cap", facial_hair="short black beard", outfit="blue medical scrubs, white shoes",
                        extra="round thin metal glasses"))
PICTURES = {"pair": ("Omar and Sara stand in a hospital corridor at night, Sara is angry and points at Omar, Omar looks scared", ["Omar", "Sara"], {}),
            "laugh": ("Sara bursts out laughing with her eyes closed in a hospital break room", ["Sara"], dict(shot="close")),
            "best-laugh": ("Sara bursts out laughing with her eyes closed in a hospital break room", ["Sara"], dict(shot="close", best=True)),
            "side": ("Sara looks out of a window, seen exactly from the side, hospital corridor at night", ["Sara"], {}),
            "low": ("Omar looks up at the ceiling lights, head tilted back, seen from a low angle in a hospital corridor", ["Omar"], {}),
            "coat": ("Sara walks in a snowy street at night, laughing", ["Sara"], dict(outfit="Sara: long red winter coat, beige trousers, black boots")),
            "coat2": ("Sara sits on a wooden bench in a train station and reads a letter, three-quarter view", ["Sara"],
                      dict(outfit="long red winter coat, beige trousers, black boots")),
            "pose": ("Omar in a quiet park at sunset", ["Omar"], dict(pose="p06.png"))}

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
        elif step in ("flux", "photo", "anime"):
            call("model", dict(id=next(m["id"] for m in call("state")["models"] if m["kind"] == step)))
        elif step in ("sara", "omar"):
            files = HERE.parent / "flux" / "story"
            face, look = (base64.b64encode((files / f"{step}_{x}.png").read_bytes()).decode() for x in ("face", "look"))
            if any(c["name"] == step.title() for c in call("state")["characters"]):
                continue
            call("characters", dict(name=step.title(), face=face, look=look, **PEOPLE[step]))
        elif step in PICTURES or step[5:] in PICTURES:  # "best-side" draws "side" with all checks and repairs
            text, names, more = PICTURES.get(step) or PICTURES[step[5:]]
            if step not in PICTURES:
                more = dict(more, best=True)
            if more.get("pose"):
                more = dict(more, pose=base64.b64encode((HERE.parent / "flux" / "story" / more["pose"]).read_bytes()).decode())
            call("image", dict(dict(best=False), prompt=text, characters=ids(*names), **more))
        elif step == "fixface":
            call(f"images/{call('state')['images'][0]['id']}/fix", dict(what="face"))
        elif step == "bigger":
            call(f"images/{call('state')['images'][0]['id']}/bigger", {})
        elif step in DUO:
            call("stories", dict(title=step, characters=ids("Sam", "Lina"), text=DUO[step]))
        finish()
    for x in call("state")["images"][:4]:
        print(x["id"], x.get("model"), x["size"], "likeness", x.get("match"), x.get("note"), x["prompt"][:50])
    for s in call("state")["stories"][:3]:
        print(s["title"], [(x["text"], x.get("match"), "clothes", x.get("clothes"), "hands", x.get("hands"), x.get("note"), x["id"]) for x in s["scenes"]], s["id"])
finally:
    subprocess.run(["taskkill", "/PID", str(server.pid), "/T", "/F"], capture_output=True)
