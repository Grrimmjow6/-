"""Runs on Modal. `paint-models` saves FLUX.2 klein 4B in the volume once (CPU only).
`paint` makes a batch of pictures on one GPU, in order, reading SPEC from the environment:
{"pictures": [{"id", "prompt", "width", "height", "seed", "references": [{"url"} | {"id": an earlier picture}], "upload": url}]}
Every line that starts with @ is a JSON event for the site."""
import io
import json
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

REPO, REVISION = "black-forest-labs/FLUX.2-klein-4B", "e7b7dc27f91deacad38e78976d1f2b499d76a294"
SAVED, READY, LOCAL = "/models/flux", "/models/flux-ready", "/tmp/flux"
started = time.time()


def event(**data):
    print("@" + json.dumps({"t": round(time.time() - started, 1), **data}), flush=True)


def download():
    from huggingface_hub import snapshot_download

    snapshot_download(REPO, revision=REVISION, local_dir=SAVED, ignore_patterns=["flux-2-klein-4b.safetensors", "*.jpg"])
    with open(READY, "w") as f:
        f.write(REVISION)
    event(ready=True)


def copy_local():
    """The volume is a network disk: many parallel reads are far faster than the loader's own."""
    part = 64 << 20
    jobs = []
    for folder, _, names in os.walk(SAVED):
        if "/.cache" in folder:
            continue
        target = folder.replace(SAVED, LOCAL, 1)
        os.makedirs(target, exist_ok=True)
        for name in names:
            source, copy = f"{folder}/{name}", f"{target}/{name}"
            size = os.path.getsize(source)
            with open(copy, "wb") as f:
                f.truncate(size)
            jobs += [(source, copy, at) for at in range(0, size, part)]

    def move(job):
        source, copy, at = job
        with open(source, "rb") as a, open(copy, "r+b") as b:
            a.seek(at)
            b.seek(at)
            b.write(a.read(part))

    with ThreadPoolExecutor(16) as pool:
        list(pool.map(move, jobs))


def paint():
    pictures = json.loads(os.environ["SPEC"])["pictures"]
    if not os.path.exists(READY):
        raise SystemExit("the picture model is not downloaded yet")
    with ThreadPoolExecutor(1) as pool:
        copying = pool.submit(copy_local)
        import torch
        from diffusers import Flux2KleinPipeline
        from PIL import Image

        copying.result()
    event(step="copied", gpu=torch.cuda.get_device_name())
    pipe = Flux2KleinPipeline.from_pretrained(LOCAL, torch_dtype=torch.bfloat16).to("cuda")
    event(step="loaded", gb=round(torch.cuda.memory_allocated() / 2**30, 1))

    made = {}
    for p in pictures:
        begin = time.time()
        try:
            references = []
            for r in p["references"]:
                if "url" in r:
                    data = urllib.request.urlopen(r["url"], timeout=60).read()
                    references.append(Image.open(io.BytesIO(data)).convert("RGB"))
                else:
                    references.append(made[r["id"]])
            image = pipe(
                prompt=p["prompt"], image=references or None, width=p["width"], height=p["height"],
                guidance_scale=1.0, num_inference_steps=4, generator=torch.Generator("cuda").manual_seed(p["seed"]),
            ).images[0]
            out = io.BytesIO()
            image.save(out, "JPEG", quality=95, subsampling=0)
            request = urllib.request.Request(p["upload"], data=out.getvalue(), method="PUT", headers={"Content-Type": "image/jpeg"})
            urllib.request.urlopen(request, timeout=60).read()
            made[p["id"]] = image
            event(done=p["id"], took=round(time.time() - begin, 1), peak=round(torch.cuda.max_memory_allocated() / 2**30, 1))
        except Exception as err:  # one bad picture must not cost the others
            event(failed=p["id"], error=f"{type(err).__name__}: {err}"[:300])
            torch.cuda.empty_cache()
    event(finished=True)


{"paint-models": download, "paint": paint}[sys.argv[1]]()
