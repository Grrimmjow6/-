"""Story Studio: a small phone-friendly page on top of two local image engines: FLUX.3 Klein and Stable Diffusion Forge.

Keeps characters (face + full look) and draws realistic story scenes with them.
Console output stays ASCII: a Windows console may not be able to print Arabic.
"""
import atexit
import base64
import hashlib
import io
import json
import os
import queue
import random
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import traceback
import urllib.request
import uuid
import webbrowser
from pathlib import Path

import numpy as np
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import FileResponse, JSONResponse, Response
from PIL import Image, ImageDraw, ImageFilter, ImageOps

HERE = Path(__file__).resolve().parent
ROOT = Path(os.environ.get("STUDIO_FORGE_ROOT", HERE.parent / "webui_forge_cu121_torch231"))
WEBUI = ROOT / "webui"
DATA = Path(os.environ.get("STUDIO_DATA", HERE.parent / "studio-data"))
CHARS, STORIES, IMAGES = DATA / "characters", DATA / "stories", DATA / "images"
PORT = int(os.environ.get("STUDIO_PORT", 7870))
FORGE_PORT = int(os.environ.get("STUDIO_FORGE_PORT", 7861))
FORGE = f"http://127.0.0.1:{FORGE_PORT}"
CHECKPOINT = "RealisticVision51.safetensors"
FLUX = Path(os.environ.get("STUDIO_FLUX_DIR", HERE.parent / "flux"))
UPSCALER = "RealESRGAN_x4plus"
NEGATIVE = ("nsfw, nude, cartoon, anime, 3d render, painting, drawing, lowres, worst quality, blurry, deformed, "
            "bad anatomy, bad hands, extra fingers, fused fingers, missing fingers, extra limbs, extra arms, text, watermark, "
            "collage, split screen, diptych, picture frame, border")
NEGATIVE_ANIME = ("nsfw, nude, photo, realistic, 3d render, lowres, worst quality, low quality, blurry, deformed, bad anatomy, bad hands, "
                  "extra fingers, missing fingers, extra limbs, extra arms, text, watermark, signature")
FACEID_LORA = "<lora:ip-adapter-faceid-plusv2_sd15_lora:0.6>"

SIZES = {"portrait": (512, 768), "landscape": (768, 512), "square": (640, 640)}
FLUX_SIZES = {"portrait": (576, 848), "landscape": (864, 608), "square": (704, 704), "panel": (608, 672)}  # panel: half a comic page wide
SHOTS = {
    "auto": "", "close": "close-up portrait, head and shoulders", "medium": "medium shot, waist up",
    "full": "full body shot, head to toe", "wide": "wide establishing shot, full body, environment visible",
}
LIGHTS = {
    "auto": "", "day": "soft natural daylight", "golden": "golden hour, warm sunset light", "night": "night, moody practical lights",
    "indoor": "warm indoor lighting", "dramatic": "dramatic cinematic lighting, strong shadows",
}

for folder in (CHARS, STORIES, IMAGES):
    folder.mkdir(parents=True, exist_ok=True)


# ---------------------------------------------------------------- small helpers

def read_json(path, default=None):
    try:
        return json.loads(Path(path).read_text("utf-8"))
    except FileNotFoundError:
        return default


def write_json(path, value):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=1), "utf-8")
    tmp.replace(path)


def decode(data):
    """Picture from the browser (data URL) -> clean RGB image of a sane size."""
    try:
        img = Image.open(io.BytesIO(base64.b64decode(data.split(",", 1)[-1])))
        img = ImageOps.exif_transpose(img).convert("RGB")
    except Exception:
        raise HTTPException(400, "That file is not a picture I can read")
    img.thumbnail((1536, 1536), Image.LANCZOS)
    return img


def encode(img):
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return base64.b64encode(buf.getvalue()).decode()


def new_id():
    return uuid.uuid4().hex[:12]


def item_dir(base, item):
    if not re.fullmatch(r"[0-9a-f]{12}", item or ""):
        raise HTTPException(404, "Not found")
    return base / item


def load(base, item):
    value = read_json(item_dir(base, item) / "info.json")
    if value is None:
        raise HTTPException(404, "Not found")
    return value


def url(path):
    path = Path(path)
    return f"/files/{path.relative_to(DATA).as_posix()}?v={int(path.stat().st_mtime * 1000)}" if path.exists() else None


# ---------------------------------------------------------------- Forge

class Forge:
    """Stable Diffusion. Started only when a picture needs it: this PC has no room for both engines at once."""
    process = None
    ready = False
    loaded = None

    def start(self, checkpoint):
        if os.environ.get("STUDIO_NO_FORGE") == "1":
            return
        settings = read_json(WEBUI / "config.json", {})
        settings.update(sd_model_checkpoint=checkpoint, CLIP_stop_at_last_layers=1, control_net_unit_count=3)
        settings.pop("sd_checkpoint_hash", None)
        mine = DATA / "forge-config.json"  # the normal Forge page keeps its own settings
        write_json(mine, settings)
        env = dict(os.environ, SKIP_VENV="1", PYTHONIOENCODING="utf-8", TRANSFORMERS_CACHE=str(ROOT / "system" / "transformers-cache"))
        env["PATH"] = os.pathsep.join([str(ROOT / "system" / "git" / "bin"), str(ROOT / "system" / "python"),
                                       str(ROOT / "system" / "python" / "Scripts"), env["PATH"]])
        with open(DATA / "forge.log", "w", encoding="utf-8") as log:
            self.process = subprocess.Popen(
                [sys.executable, "launch.py", "--api", "--port", str(FORGE_PORT), "--ui-settings-file", str(mine)],
                cwd=WEBUI, env=env, stdout=log, stderr=subprocess.STDOUT)

    def stop(self):
        self.ready, self.loaded = False, None
        if self.process and self.process.poll() is None:
            subprocess.run(["taskkill", "/PID", str(self.process.pid), "/T", "/F"], capture_output=True)
            self.process.wait(30)
        self.process = None

    def use(self, job, checkpoint):
        """Make sure Forge runs with this model."""
        if self.process and self.process.poll() is not None:  # it crashed earlier
            self.stop()
        if self.ready and self.loaded == checkpoint:
            return
        flux.stop()
        if self.ready:
            job.step("Changing the model")
            self.call("/sdapi/v1/options", {"sd_model_checkpoint": checkpoint})
            self.loaded = checkpoint
            return
        before, started = job.message, time.time()
        job.step("Starting Stable Diffusion, 1 to 2 minutes")
        if not self.process:
            self.start(checkpoint)
        while True:
            job.check()
            if self.process and self.process.poll() is not None:
                self.stop()
                raise RuntimeError("Stable Diffusion did not start. Details are in studio-data/forge.log")
            if time.time() - started > 900:
                self.stop()
                raise RuntimeError("Stable Diffusion took too long to start")
            try:
                self.call("/sdapi/v1/scripts", timeout=5)
                time.sleep(float(os.environ.get("STUDIO_SETTLE", 10)))  # routes open slightly before their defaults exist
                break
            except (OSError, RuntimeError, ValueError):  # it answers 404 for a moment while starting
                time.sleep(2)
        self.ready, self.loaded = True, checkpoint
        job.step(before)

    def call(self, path, body=None, timeout=1800):
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(FORGE + path, data, {"Content-Type": "application/json"})
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        try:
            with opener.open(req, timeout=timeout) as r:
                return json.loads(r.read())
        except urllib.error.HTTPError as e:
            raise RuntimeError(e.read().decode(errors="replace")[:300])


forge = Forge()
atexit.register(forge.stop)


# ---------------------------------------------------------------- FLUX.3

class Flux:
    """FLUX.3 Image Klein through stable-diffusion.cpp. One program run per picture."""
    files = {"--diffusion-model": "flux3-klein-Q4_K.gguf", "--vae": "flux2-vae-small.safetensors", "--llm": "qwen3vl-4b-Q4_K_M.gguf"}
    program = [str(FLUX / "bin" / "sd-cli.exe")]
    process = None

    def installed(self):
        return Path(self.program[-1]).exists() and all((FLUX / "models" / f).exists() for f in self.files.values())

    def stop(self):
        if self.process and self.process.poll() is None:
            self.process.kill()

    def run(self, job, args, steps=0):
        """Run the program, showing its step counter, until it ends or the user presses Stop."""
        forge.stop()
        job.check()
        self.process = p = subprocess.Popen(self.program + args, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        text = []

        def read():
            tail, drawing = "", False
            while True:
                part = p.stdout.read1(4096)
                if not part:
                    return
                tail = (tail + part.decode("utf-8", "replace"))[-6000:]
                text[:] = [tail]
                drawing = drawing or "sampling started" in tail  # other counters run before that, for loading and reading pictures
                at = re.findall(rf"(\d+)/{steps} -", tail) if steps and drawing else None
                if at:
                    job.progress = f"{at[-1]}/{steps}"

        reader = threading.Thread(target=read, daemon=True)
        reader.start()
        try:
            while p.poll() is None:
                job.check()
                time.sleep(0.3)
        finally:
            self.stop()
            reader.join(5)
            job.progress = ""
        if p.returncode:
            (DATA / "flux.log").write_text("".join(text), "utf-8")
            raise RuntimeError("FLUX stopped with an error. Details are in studio-data/flux.log")

    def draw(self, job, prompt, size, seed, refs=(), init=None, strength=0.6, steps=16):
        work = DATA / "work"
        shutil.rmtree(work, ignore_errors=True)
        work.mkdir(parents=True)
        args = [x for k, f in self.files.items() for x in (k, str(FLUX / "models" / f))]
        prompt += " Any people are clothed."  # stands in for the base negative prompt, which this model does not read
        args += ["-p", prompt, "--cfg-scale", "1.0", "--sampling-method", "euler", "--steps", str(steps), "-W", str(size[0]), "-H", str(size[1]),
                 "--seed", str(seed), "--offload-to-cpu", "--mmap", "--diffusion-fa", "--vae-tiling", "-o", str(work / "out.png")]
        for n, img in enumerate(refs):
            img.save(work / f"ref{n}.png")
            args += ["-r", str(work / f"ref{n}.png")]
        if init is None:
            args += ["--cache-mode", "easycache"]
        else:
            init.resize(size, Image.LANCZOS).save(work / "init.png")
            args += ["-i", str(work / "init.png"), "--strength", str(strength)]
            steps = round(steps * strength)
        self.run(job, args, steps)
        return Image.open(work / "out.png").convert("RGB")

    def double(self, job, img):
        """Twice the size with the same upscaler Forge uses, without starting Forge."""
        work = DATA / "work"
        work.mkdir(parents=True, exist_ok=True)
        img.save(work / "small.png")
        self.run(job, ["-M", "upscale", "-i", str(work / "small.png"), "--upscale-model", str(WEBUI / "models" / "ESRGAN" / f"{UPSCALER}.pth"),
                       "-o", str(work / "big.png")])
        size = img.width * 2, img.height * 2
        sharp = Image.open(work / "big.png").convert("RGB").resize(size, Image.LANCZOS)
        # The upscaler alone makes skin look painted: keep half of the original and add fine film grain.
        out = np.asarray(Image.blend(img.resize(size, Image.LANCZOS), sharp, 0.5), dtype=np.float32)
        grain = np.random.default_rng(0).normal(0, 3, out.shape[:2])[..., None]
        return Image.fromarray(np.clip(out + grain, 0, 255).astype(np.uint8))


flux = Flux()
atexit.register(flux.stop)


# ---------------------------------------------------------------- the model the user picked

def all_models():
    out = [dict(id="flux3", name="FLUX.3 Klein", kind="flux")] if flux.installed() else []
    for f in sorted((WEBUI / "models" / "Stable-diffusion").glob("*.safetensors"), key=lambda f: (f.name != CHECKPOINT, f.name.lower())):
        out.append(dict(id=f.name, name=f.stem, kind="anime" if re.search(r"anim|anything|2d|toon|manga", f.stem, re.I) else "photo"))
    return out


def current_model():
    found = all_models()
    if not found:
        raise HTTPException(400, "No model is installed")
    wanted = read_json(DATA / "settings.json", {}).get("model")
    return next((m for m in found if m["id"] == wanted), found[0])


def unit(module, model, image, weight, end=1.0, start=0.0):
    return dict(enabled=True, module=module, model=model, image=encode(image), weight=weight, guidance_start=start, guidance_end=end,
                pixel_perfect=not model.startswith("ip-adapter"), resize_mode="Crop and Resize",
                control_mode="Balanced", save_detected_map=False)


model_names = {}


def model(prefix):
    if not model_names:
        for name in forge.call("/controlnet/model_list")["model_list"]:
            model_names[name] = name
    found = next((n for n in model_names if n.startswith(prefix)), None)
    if not found:
        raise RuntimeError(f"Model {prefix} is missing")
    return found


def face_units(images, weight):
    """One unit per photo, sharing the strength, so that several photos average into one face."""
    return [unit("InsightFace+CLIP-H (IPAdapter)", model("ip-adapter-faceid-plusv2_sd15"), i, weight / len(images)) for i in images]


def look_unit(image, weight):
    # Starts late: the first steps decide the pose, and that must come from the scene, not from the reference.
    return unit("CLIP-ViT-H (IPAdapter)", model("ip-adapter-plus_sd15"), image, weight, 0.9, 0.3)


def pose_unit(image):
    return unit("openpose_full", model("control_v11p_sd15_openpose"), image, 0.8, 0.9)


def draw(job, prompt, size, seed, units=(), init=None, denoise=0.45, steps=30, avoid=""):
    job.check()
    forge.use(job, job.checkpoint)
    body = dict(prompt=prompt, negative_prompt=(NEGATIVE_ANIME if job.kind == "anime" else NEGATIVE) + avoid + getattr(job, "negative", ""), steps=steps, sampler_name="DPM++ 2M", scheduler="Karras", cfg_scale=5,
                width=size[0], height=size[1], seed=seed, save_images=False)
    if units:
        body["alwayson_scripts"] = {"ControlNet": {"args": list(units)}}
    if init is not None:
        body.update(init_images=[encode(init.resize(size, Image.LANCZOS))], denoising_strength=denoise)
    result = forge.call("/sdapi/v1/txt2img" if init is None else "/sdapi/v1/img2img", body)
    job.check()
    return Image.open(io.BytesIO(base64.b64decode(result["images"][0]))).convert("RGB")


def enlarge(img, scale=2, upscaler=UPSCALER):
    result = forge.call("/sdapi/v1/extra-single-image", dict(image=encode(img), resize_mode=0, upscaling_resize=scale, upscaler_1=upscaler))
    return Image.open(io.BytesIO(base64.b64decode(result["image"]))).convert("RGB")


# ---------------------------------------------------------------- reading photos

class Faces:
    app = None
    lock = threading.Lock()  # the web page and the drawing thread share one detector

    def find(self, img):
        """Faces left to right, as (box, identity vector)."""
        with self.lock:
            return self.search(img)

    def turn(self, img):
        """How far the biggest face looks to the side, in degrees (0 = straight at the camera)."""
        with self.lock:
            self.search(img)
            found = self.app.get(np.asarray(img.convert("RGB"))[:, :, ::-1].copy())
        face = max(found, key=lambda f: f.bbox[2] - f.bbox[0], default=None)
        return abs(float(face.pose[1])) if face is not None and face.get("pose") is not None else 0.0

    def count(self, img):
        """Every clearly visible face, including smaller ones that find() ignores."""
        with self.lock:
            return len(self.search(img, 0.2))

    def mouths(self, img):
        """How open every mouth is, in the same order as find(). None when the landmarks are missing."""
        out = []
        with self.lock:
            for f in self.search(img, raw=True):
                p = f.get("landmark_3d_68")
                out.append(None if p is None else float(np.linalg.norm(p[62][:2] - p[66][:2]) / (np.linalg.norm(p[27][:2] - p[8][:2]) + 1e-6)))
        return out

    def search(self, img, smallest=0.35, raw=False):
        if self.app is None:
            from insightface.app import FaceAnalysis
            self.app = FaceAnalysis(name="buffalo_l", root=str(WEBUI / "models" / "insightface"), providers=["CPUExecutionProvider"])
            self.app.prepare(ctx_id=0, det_size=(640, 640))
        bgr = np.asarray(img.convert("RGB"))[:, :, ::-1].copy()
        for size in (640, 448, 320, 192):  # a very large face is only found at a small search size
            self.app.det_model.input_size = (size, size)
            found = self.app.get(bgr)
            if found:
                break
        found = sorted(found, key=lambda f: (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1]), reverse=True)
        if found:  # drop tiny background faces
            widest = found[0].bbox[2] - found[0].bbox[0]
            found = [f for f in found if f.bbox[2] - f.bbox[0] > widest * smallest]
        found = sorted(found, key=lambda f: float(f.bbox[0]))
        return found if raw else [(tuple(float(v) for v in f.bbox), f.normed_embedding) for f in found]


faces = Faces()

TRAITS = {
    "gender": {"man": "a photo of a man", "woman": "a photo of a woman"},
    "hair": ["short black hair", "short brown hair", "short blond hair", "short grey hair", "curly black hair", "curly brown hair",
             "long black hair", "long brown hair", "long blond hair", "long red hair", "shoulder length brown hair", "bald head", "shaved head",
             "hair covered by a hijab", "hair covered by a red and white headscarf", "hair covered by a white headscarf", "hair under a cap"],
    "facial_hair": ["clean shaven", "light stubble", "short black beard", "short brown beard", "full black beard", "full brown beard", "grey beard", "mustache"],
    "glasses": ["no glasses", "eyeglasses", "sunglasses"],
    "top": ["t-shirt", "button-up shirt", "polo shirt", "hoodie", "sweater", "leather jacket", "denim jacket", "suit jacket with a tie", "coat",
            "dress", "abaya", "long white thobe", "blouse", "sports jersey", "medical scrubs", "uniform"],
    "color": ["black", "white", "grey", "navy blue", "light blue", "red", "green", "brown", "beige", "yellow", "pink", "purple", "orange"],
}


class Eye:
    """A small model that answers "which of these sentences fits the picture best"."""
    model = None
    lock = threading.Lock()

    def scores(self, image, texts):
        import torch
        with self.lock:
            if self.model is None:
                from transformers import CLIPModel, CLIPProcessor
                os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
                name, cache = "openai/clip-vit-base-patch16", str(DATA / "hf")
                self.proc = CLIPProcessor.from_pretrained(name, cache_dir=cache)
                self.model = CLIPModel.from_pretrained(name, cache_dir=cache).eval()
            with torch.inference_mode():
                out = self.model(**self.proc(text=texts, images=image, return_tensors="pt", padding=True)).logits_per_image[0]
            return out.softmax(0).tolist()

    def pick(self, image, options, template="a photo of a person with {}"):
        chances = self.scores(image, [template.format(o) for o in options])
        return options[chances.index(max(chances))]


eye = Eye()


def crop_around(img, face, left, up, right, down):
    """Crop measured in face sizes from the edges of a face box."""
    x1, y1, x2, y2 = face
    w, h = x2 - x1, y2 - y1
    return img.crop([int(v) for v in (max(0, x1 - w * left), max(0, y1 - h * up), min(img.width, x2 + w * right), min(img.height, y2 + h * down))])


def read_look(img):
    """Suggest hair, beard and clothes from a photo. Only suggestions: the user checks them before saving."""
    found = faces.find(img)
    head, body = img, img
    if found:
        box = max(found, key=lambda f: f[0][2] - f[0][0])[0]
        head = crop_around(img, box, .7, .8, .7, .5)
        if img.height - box[3] > (box[3] - box[1]) * .6:
            body = crop_around(img, box, 1.5, -1, 1.5, 4)
    gender = eye.pick(head, ["man", "woman"], "a photo of a {}")
    top = eye.pick(body, TRAITS["top"], "a person wearing a {}")
    color = "" if top == "long white thobe" else eye.pick(body, TRAITS["color"], "a person wearing a {} " + top) + " "
    glasses = eye.pick(head, TRAITS["glasses"])
    return dict(gender=gender, hair=eye.pick(head, TRAITS["hair"]), facial_hair=eye.pick(head, TRAITS["facial_hair"]) if gender == "man" else "",
                outfit=color + top, extra="" if glasses == "no glasses" else glasses, faces=len(found))


COLORS = {  # several shades each: the nearest one decides the name, and the correction goes to the nearest right shade
    "black": ["#0c0c0e", "#1d1d20"], "white": ["#f2f2f0", "#dcdad4", "#c4c4c4"], "grey": ["#8b8b8d", "#5f6063", "#a9a9ab"],
    "navy blue": ["#16213f", "#1f2d52", "#101829"], "light blue": ["#9dbfe0", "#7fa8d4"], "blue": ["#2454b0", "#3a6ea5", "#1c3f8a"],
    "red": ["#b3161c", "#7d1218", "#d23a35"], "green": ["#1f5a34", "#3c7d48", "#16382a", "#5fa066"], "brown": ["#5a3a22", "#7b5233", "#3b2718"],
    "beige": ["#cdb791", "#b9a27e"], "yellow": ["#e2b91f", "#d8c24a"], "pink": ["#e58fac", "#d9648f"], "purple": ["#5d2f86", "#8a5cb0"],
    "orange": ["#d9701c", "#b8581a"], "olive": ["#4f5230", "#6b6c3e"]}
OTHER_NAMES = {"gray": "grey", "navy": "navy blue", "dark blue": "navy blue", "cream": "white", "burgundy": "red", "maroon": "red",
               "tan": "beige", "khaki": "beige", "sky blue": "light blue", "violet": "purple", "dark green": "green"}
GARMENTS = [  # words -> labels of the clothes model
    (r"scarf|shawl|keffiyeh|shemagh|hijab", (17,)), (r"hat|cap|beanie|turban", (1,)), (r"shoes?|boots?|sneakers?|sandals?|heels", (9, 10)),
    (r"trousers|jeans|pants|shorts|leggings", (6,)), (r"skirt", (5,)), (r"suit|scrubs|uniform|tracksuit", (4, 6)), (r"dress|thobe|abaya|robe|gown", (4, 7)),
    (r"coat|jacket|blazer|hoodie|sweater|jumper|cardigan|shirt|t-shirt|tshirt|blouse|top|vest|polo|turtleneck", (4,))]


def lab(rgb):
    import cv2
    return cv2.cvtColor(np.asarray(rgb, dtype=np.float32).reshape(1, -1, 3) / 255, cv2.COLOR_RGB2LAB)[0]


def garments(outfit):
    """Read "green coat, white scarf" as [(colour, labels)]. Pieces that the clothes model cannot tell apart are left alone."""
    found, used = [], {}
    any_color = "|".join([*COLORS, *OTHER_NAMES])
    text = re.sub(rf"\b({any_color}) and ({any_color})\b", "patterned", outfit.lower())  # two colours on one garment
    for part in re.split(r",|\band\b|\bwith\b|\bover\b", text):
        for word, name in sorted(OTHER_NAMES.items(), key=lambda x: -len(x[0])):
            part = re.sub(rf"\b{word}\b(?! blue)", name, part)
        color = next((c for c in sorted(COLORS, key=len, reverse=True) if re.search(rf"\b{c}\b", part)), None)
        labels = next((l for words, l in GARMENTS if re.search(rf"\b({words})\b", part)), None)
        if labels:
            for l in labels:
                used[l] = used.get(l, 0) + 1
            if color and not re.search(r"patterned|striped|stripes|plaid|check|floral|camo", part):
                found.append((color, labels))
    return [(c, labels) for c, labels in found if all(used[l] == 1 for l in labels)]


class Wardrobe:
    model = None

    def maps(self, img):
        """How likely every pixel belongs to each garment, at picture size."""
        import torch
        if self.model is None:
            from transformers import SegformerForSemanticSegmentation, SegformerImageProcessor
            os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
            at = dict(cache_dir=str(DATA / "hf"), revision="584abc1e1d260e23c0fc627c5217a09b2b461046")
            self.proc = SegformerImageProcessor.from_pretrained("mattmdjaga/segformer_b2_clothes", **at)
            self.model = SegformerForSemanticSegmentation.from_pretrained("mattmdjaga/segformer_b2_clothes", use_safetensors=True, **at).eval()
        with torch.inference_mode():
            out = self.model(**self.proc(images=img, return_tensors="pt")).logits
            out = torch.nn.functional.interpolate(out, size=(img.height, img.width), mode="bilinear", align_corners=False)
            return out[0].softmax(0).numpy()

    def correct(self, img, outfit, box=None):
        """Give wrongly coloured garments the colour from the description, keeping folds and light.
        Returns the share of visible garments that were already right or could be corrected, None when nothing can be judged."""
        import cv2
        wanted = garments(outfit)
        if not wanted:
            return None
        box = [int(v) for v in box or (0, 0, *img.size)]
        part = img.crop(box)
        maps = self.maps(part)
        color = cv2.cvtColor(np.asarray(part, dtype=np.float32) / 255, cv2.COLOR_RGB2LAB)
        shades = {n: lab([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in hexes]) for n, hexes in COLORS.items()}
        seen = changed = left = 0
        for name, labels in wanted:
            alpha = maps[list(labels)].sum(0)
            sure = alpha > 0.7
            if sure.mean() < 0.004:
                continue  # not in the picture
            seen += 1
            middle = np.median(color[sure], axis=0)
            far = {n: np.linalg.norm(x - middle, axis=1) for n, x in shades.items()}
            if min(far, key=lambda n: far[n].min()) == name or far[name].min() < 14:
                continue
            if ((alpha > 0.2) & (alpha <= 0.7)).sum() > 0.2 * sure.sum():
                left += 1  # unclear where the garment ends: a recolour would leave stains
                continue
            goal = shades[name][int(far[name].argmin())]
            contrast = 0.75 if goal[0] < 30 else 1.0
            new = np.empty_like(color)
            new[..., 0] = np.clip(goal[0] + (color[..., 0] - middle[0]) * contrast, 2, 98)
            new[..., 1:] = goal[1:] + (color[..., 1:] - middle[1:]) * 0.3
            mix = np.clip((alpha - 0.35) / 0.4, 0, 1)[..., None]
            color = color * (1 - mix) + new * mix
            changed += 1
        if changed:
            out = np.clip(cv2.cvtColor(color.astype(np.float32), cv2.COLOR_LAB2RGB) * 255, 0, 255).astype(np.uint8)
            img.paste(Image.fromarray(out), box[:2])
        return (seen - left) / seen if seen else None


wardrobe = Wardrobe()


def is_split(img):
    """A straight line from top to bottom means the model drew two pictures side by side."""
    a = np.asarray(img.convert("RGB").resize((384, 384)), dtype=np.int16)
    jump = (np.abs(a[:, 2:] - a[:, :-2]).max(2) > 30).mean(0)
    return bool((jump[38:-38] > 0.9).any())


# ---------------------------------------------------------------- drawing characters

def person(c, outfit=True):
    """One English phrase with everything that must stay the same about a character."""
    build = " ".join(x for x in (c.get("height"), c.get("build")) if x and x != "average")
    parts = [f"{c.get('age') or 30} year old {build} {c.get('gender', 'man')}".replace("  ", " "), c.get("hair"), c.get("facial_hair")]
    if outfit and c.get("outfit"):
        sleeves = f", {c['sleeves']}" if c.get("sleeves") and "sleeve" not in c["outfit"].lower() else ""
        parts.append(f"(wearing {c['outfit']}{sleeves}:1.2)")
    return ", ".join(x.strip() for x in parts + [c.get("extra")] if x and x.strip())


def soft_mask(box, whole, ellipse, blur=0.12):
    """Blend mask that fades inside the picture but not along its border, where nothing is left to blend with."""
    size = w, h = box[2] - box[0], box[3] - box[1]
    edge = int(min(w, h) * blur)
    mask = Image.new("L", size, 0)
    shape = ImageDraw.Draw(mask)
    if ellipse:
        shape.ellipse((edge, edge, w - edge, h - edge), fill=255)
    else:
        mask = Image.new("L", (w + 4 * edge, h + 4 * edge), 0)
        far = 2 * edge
        ImageDraw.Draw(mask).rectangle((0 if box[0] <= 1 else far + edge, 0 if box[1] <= 1 else far + edge,
                                        mask.width if box[2] >= whole[0] - 1 else far + w - edge,
                                        mask.height if box[3] >= whole[1] - 1 else far + h - edge), fill=255)
        return mask.filter(ImageFilter.GaussianBlur(edge / 2)).crop((far, far, far + w, far + h))
    return mask.filter(ImageFilter.GaussianBlur(edge / 2))


def same_light(new, old):
    """Give a redrawn piece the average colour and contrast of what it replaces."""
    import cv2
    a, b = (cv2.cvtColor(np.asarray(x, dtype=np.float32) / 255, cv2.COLOR_RGB2LAB) for x in (new, old))
    a = (a - a.mean((0, 1))) * np.clip(b.std((0, 1)) / (a.std((0, 1)) + 1e-3), 0.8, 1.2) + b.mean((0, 1))
    return Image.fromarray((np.clip(cv2.cvtColor(a.astype(np.float32), cv2.COLOR_LAB2RGB), 0, 1) * 255).astype(np.uint8))


def redraw(job, img, box, size, prompt, units, seed, denoise, ellipse, avoid="", refs=(), only=None):
    """Draw one region again at the model's native size and blend it back. only: a smaller box, when just that part of the new drawing is used."""
    box = [int(round(v)) for v in box]
    part = img.crop(box)
    if job.kind == "flux":
        new = flux.draw(job, prompt, size, seed, refs, part, denoise)
        new = same_light(new, part.resize(new.size, Image.LANCZOS))
    else:
        new = draw(job, prompt, size, seed, units, part, denoise, avoid=avoid)
    new = new.resize(part.size, Image.LANCZOS)
    if only:
        only = [int(round(v)) for v in (max(only[0], box[0]), max(only[1], box[1]), min(only[2], box[2]), min(only[3], box[3]))]
        new, box = new.crop((only[0] - box[0], only[1] - box[1], only[2] - box[0], only[3] - box[1])), only
    img.paste(new, box[:2], soft_mask(box, img.size, ellipse))


def fit_box(cx, cy, w, h, img):
    """Box of this shape around a centre, moved (then shrunk) to stay inside the picture."""
    k = min(1, img.width / w, img.height / h)
    w, h = w * k, h * k
    x, y = min(max(cx - w / 2, 0), img.width - w), min(max(cy - h / 2, 0), img.height - h)
    return x, y, x + w, y + h


def without_names(text, chars):
    for c in chars:
        if c["name"]:
            text = re.sub(rf"(?<!\w){re.escape(c['name'])}(?!\w)", f"the {c.get('gender', 'man')}", text, flags=re.I)
    return text


def biggest(found):
    return max(found, key=lambda x: x[0][2] - x[0][0])


def more_photos(c):
    return sorted((CHARS / c["id"]).glob("more-*.png"))


def references(c):
    """(up to three face photos, full look or None, identity vectors or None)"""
    d = CHARS / c["id"]
    photos = []
    for path in [d / "face.png"] + more_photos(c):
        img = Image.open(path).convert("RGB")
        found = faces.find(img)
        photos.append((img, biggest(found)[1] if found else None))
    known = [v for _, v in photos if v is not None]
    mean = None
    if known:
        mean = np.mean(known, axis=0)
        mean = mean / np.linalg.norm(mean)
    # The main photo always counts; of the others, take the two most typical ones.
    others = sorted((x for x in photos[1:] if x[1] is not None), key=lambda x: -float(np.dot(x[1], mean)))[:2]
    vectors = [mean] if known else []
    for path in angles(c) if known else ():  # a face from the side is compared with the same face from the side
        found = faces.find(Image.open(path).convert("RGB"))
        if found and float(np.dot(biggest(found)[1], mean)) > 0.35:
            vectors.append(biggest(found)[1])
    look = Path(c.get("look_file") or d / "look.png")
    return ([photos[0][0]] + [x[0] for x in others], Image.open(look).convert("RGB") if look.exists() else None,
            np.stack(vectors) if vectors else None)


def angles(c):
    return sorted((CHARS / c["id"]).glob("angle-*.png"))


def set_sleeves(c, look):
    """Name the sleeve length seen on the full look, so that it stays the same in every picture."""
    c["sleeves"] = "" if "sleeve" in c.get("outfit", "").lower() else eye.pick(look, ["long sleeves", "short sleeves", "no sleeves"], "a person wearing clothes with {}")


# clothes for one scene

WEAR = r"(?:wearing|wears|dressed in|changes into|changed into|puts on)"
PIECES = "|".join(words for words, _ in GARMENTS) + r"|scrubs|uniform|clothes|pyjamas|pajamas|outfit|costume|tracksuit|swimsuit|armor|apron"


def wanted_outfit(c, text, outfit, others):
    """Clothes asked for in the Outfit box ("Sara: red coat") or in the scene itself ("Sara wears a red coat")."""
    alone = not others
    for line in outfit.splitlines():
        name, colon, clothes = line.partition(":")
        if colon and name.strip().lower() == c["name"].lower():
            return clothes.strip()
        if not colon and line.strip() and alone:
            return line.strip()
    one = rf"[^,.;\"]{{0,60}}?\b(?:{PIECES})\b"
    clothes = rf"{WEAR}\s+({one}(?:(?:\s*,\s*(?:and\s+)?|\s+(?:and|with|over)\s+){one})*)"
    if alone:
        found = re.search(rf"\b{clothes}", text, re.I)
    else:  # nobody else may be named between the name and the clothes
        someone = "|".join(re.escape(n) for n in others)
        found = re.search(rf"(?<!\w){re.escape(c['name'])}(?!\w)(?:(?!\b(?:{someone})\b)[^.;]){{0,25}}?\b{clothes}", text, re.I)
    return found[1].strip() if found else ""


def dressed(job, chars, text, outfit):
    """The characters as they are dressed in this scene. A new outfit is drawn once and then reused, so it also stays the same."""
    out = []
    for c in chars:
        if "sleeves" not in c:  # saved by an older version
            remember_sleeves(c)
            c = dict(c, sleeves=read_json(CHARS / c["id"] / "info.json", {}).get("sleeves", ""))
        clothes = wanted_outfit(c, text, outfit, [x["name"] for x in chars if x["id"] != c["id"]])
        clothes = re.sub(r"^(?:an?|the|his|her)\s+", "", clothes, flags=re.I)
        if not clothes or clothes.lower() == c.get("outfit", "").lower():
            out.append(c)
            continue
        key = re.sub(r"\W+", " ", clothes.lower()).strip()
        path = CHARS / c["id"] / "outfits" / f"{hashlib.sha1(key.encode()).hexdigest()[:12]}.png"
        new = dict(c, outfit=clothes, sleeves="")
        if not path.exists():
            path.parent.mkdir(exist_ok=True)
            picked = job.model, job.kind
            job.for_photos()
            draw_look(job, new, path, f"Drawing {c['name']}'s new outfit", change=True)
            job.model, job.kind = picked
            set_sleeves(new, Image.open(path).convert("RGB"))
            write_json(path.with_suffix(".json"), dict(outfit=clothes, sleeves=new["sleeves"]))
        out.append(dict(new, sleeves=(read_json(path.with_suffix(".json")) or {}).get("sleeves", ""), look_file=str(path)))
    return out


def likeness_of(img, refs):
    found = faces.find(img)
    if len(found) < len(refs):
        return None
    return [float((r[2] @ f[1]).max()) if r[2] is not None else 0.0 for r, f in zip(refs, found)]


def fix_faces(job, img, chars, refs, seed, likeness=0.8, light=""):
    """Draw every face again at full resolution. Characters are given left to right."""
    for i, (c, ref, (box, _)) in enumerate(zip(chars, refs, faces.find(img))):
        x1, y1, x2, y2 = box
        side = max(x2 - x1, y2 - y1) * 1.9
        if side > 900:  # already a close-up with plenty of pixels
            continue
        job.step("Perfecting the face" if len(chars) == 1 else f"Perfecting face {i + 1} of {len(chars)}")
        redraw(job, img, fit_box((x1 + x2) / 2, (y1 + y2) / 2, side, side, img), (512, 512),
               f"RAW photo, close-up face of a {person(c, outfit=False)}, {light}, detailed skin, sharp focus {FACEID_LORA}",
               face_units(ref[0], min(1.0, likeness + 0.15)), seed + 20 + i, 0.45, True)


hand_tool = None


def hand_shapes(img):
    """Depth picture of a correct hand for every hand found. Runs on the processor: the graphics card is full."""
    global hand_tool
    if hand_tool is None:
        from hand_refiner import MeshGraphormerDetector
        hand_tool = MeshGraphormerDetector.from_pretrained("hr16/ControlNet-HandRefiner-pruned", device="cpu",
                                                           cache_dir=str(ROOT / "webui" / "models" / "ControlNetPreprocessor" / "hand_refiner"))
    depth, _, _ = hand_tool(np.asarray(img), output_type="np", detect_resolution=min(img.size), mask_bbox_padding=30)
    return Image.fromarray(np.asarray(depth).astype(np.uint8)).convert("RGB")


def fix_hands(job, img, seed):
    """Fit a five-finger hand model over every hand and draw the hand again along it. Returns how many were redrawn."""
    import cv2
    job.step("Checking the hands")
    shape = hand_shapes(img).resize(img.size, Image.BILINEAR)
    drawn = cv2.dilate((np.asarray(shape)[:, :, 0] > 10).astype(np.uint8), np.ones((25, 25), np.uint8))  # hands that touch count as one
    _, _, stats, _ = cv2.connectedComponentsWithStats(drawn)
    boxes = sorted(((int(x), int(y), int(w), int(h)) for x, y, w, h, area in stats[1:] if area > 1200), key=lambda b: -b[2] * b[3])[:4]
    heads = [f[0] for f in faces.find(img)]
    done = 0
    if boxes and job.kind != "flux":
        forge.use(job, job.checkpoint)
    for x, y, w, h in boxes:
        if any(x < f[2] and x + w > f[0] and y < f[3] and y + h > f[1] for f in heads):
            continue  # a hand on the face: redrawing it would damage the face
        done += 1
        job.step(f"Correcting hand {done}")
        side = max(w, h) * 1.7
        box = fit_box(x + w / 2, y + h / 2, side, side, img)
        if job.kind == "flux":
            redraw(job, img, box, (512, 512), "Realistic close-up photo of a natural human hand with five fingers and correct anatomy. Keep the pose, sleeve, "
                   "objects and light.", (), seed + 40 + done, 0.55, True)
            continue
        guide = shape.crop([int(round(v)) for v in box]).resize((512, 512), Image.BILINEAR)
        redraw(job, img, box, (512, 512), "RAW photo, close-up of a natural human hand, five fingers, correct anatomy, realistic skin, sharp focus",
               [unit("None", model("control_sd15_inpaint_depth_hand"), guide, 0.9)], seed + 40 + done, 0.55, True,
               avoid=", extra hand, six fingers, four fingers, deformed fingers")
    return done


# ---------------------------------------------------------------- drawing with FLUX.3

FLUX_STYLE = "Realistic cinematic photo, natural skin texture, sharp focus."
OTHERS = r"crowd|people|friends|children|kids|customers|passengers|guests|audience|soldiers|patient|baby|someone|stranger|man|woman|boy|girl"


def traits(c, outfit=True):
    """Like person(), in plain words: FLUX does not read weights in brackets."""
    return re.sub(r"\((wearing .*?):1\.2\)", r"\1", person(c, outfit))


def within(img, w, h):
    """Smaller copy inside w x h, with sides the model can use."""
    k = min(w / img.width, h / img.height)
    return img.resize([max(64, round(v * k / 16) * 16) for v in img.size], Image.LANCZOS)


def head_of(img, side):
    """Only the head: a whole photo would also bring its background and pose."""
    found = faces.find(img)
    if not found:
        return within(img, side, side)
    x1, y1, x2, y2 = biggest(found)[0]
    h = (y2 - y1) * 1.75
    box = fit_box((x1 + x2) / 2, (y1 + y2) / 2 - (y2 - y1) * 0.1, h, h, img)
    return img.crop([int(v) for v in box]).resize((side, side), Image.LANCZOS)


ANGLES = {"angle-1": "turned 45 degrees to the side, three-quarter view, both eyes visible", "angle-2": "strict side profile, the camera stands at 90 degrees to the face, the nose points to the left edge of the picture, "
                     "only one eye, one eyebrow and one cheek are visible, like a profile on a coin"}


def make_angles(job, c):
    """Save the face from the side. Taken from the user's own photos when one of them shows it, otherwise drawn."""
    d = CHARS / c["id"]
    missing = [a for a in ANGLES if not (d / f"{a}.png").exists()]
    if not missing:
        return
    turned = [(faces.turn(img), img) for img in (Image.open(p).convert("RGB") for p in more_photos(c))]
    for a in missing:
        low, high = (25, 50) if a == "angle-1" else (50, 100)
        own = next((img for t, img in turned if low <= t < high), None)
        if own is not None:
            head_of(own, 448).save(d / f"{a}.png")
            continue
        job.step(f"Learning {c['name']}'s face from the side")
        who = c.get("gender", "man")
        photo = Image.open(d / "face.png").convert("RGB")
        flux.draw(job, f"{FLUX_STYLE} Photo of the head and shoulders of the {who} from image 1, {ANGLES[a]}. The head and body are turned, the eyes look in the same "
                       f"direction as the nose, not at the camera. Exactly the same person, face shape, nose, hair and skin: {traits(c)}. Calm face, plain light grey background.",
                  (448, 448), random.randrange(2 ** 31), [head_of(photo, 320)]).save(d / f"{a}.png")


def sheet(c, photos, look, single):
    """One reference picture per person: clothes at the left, the face from several angles at the right.
    Separate pictures would cost the card so much memory that drawing becomes three times slower."""
    k = 224 if single else 192
    heads = [head_of(photos[0], k)] + [Image.open(p).convert("RGB").resize((k, k), Image.LANCZOS) for p in angles(c)]
    if single and len(photos) > 1:
        heads.append(head_of(photos[1], k))
    heads = heads[:4 if single else 2]
    wide = (len(heads) + 1) // 2
    left = k if look is not None else 0
    out = Image.new("RGB", (left + wide * k, 2 * k), "#d8d8d8")
    if look is not None:
        small = look.resize((round(look.width * 2 * k / look.height), 2 * k), Image.LANCZOS)
        out.paste(small, ((k - small.width) // 2, 0))
    for n, head in enumerate(heads):
        out.paste(head, (left + n // 2 * k, n % 2 * k))
    return out


def flux_cast(chars, refs):
    """One reference sheet per person and the sentences that say who is who."""
    images, lines = [], []
    for i, (c, (photos, look, _)) in enumerate(zip(chars, refs)):
        who = c.get("gender", "man")
        images.append(sheet(c, photos, look, len(chars) == 1))
        place = f"The {who} in the picture" if len(chars) == 1 else f"The {who} on the {'left' if i == 0 else 'right'} side of the picture"
        lines.append(f"{place} is the person from reference image {i + 1}, with exactly the same face{' and exactly the same clothes and sleeve length' if look is not None else ''}: {traits(c)}.")
    return images, " ".join(lines) + " The reference images only show what people look like, do not copy their layout, pose or plain grey background. Show the real place of the scene behind the people, with its objects and light."


def flux_scene(text, chars):
    """Names mean nothing to the model. With two people of one kind it also has to know which of them is meant."""
    for i, c in enumerate(chars):
        who = f"the {c.get('gender', 'man')}"
        if len(chars) == 2 and chars[0].get("gender") == chars[1].get("gender"):
            who += " on the left" if i == 0 else " on the right"
        text = re.sub(rf"(?<!\w){re.escape(c['name'])}(?!\w)", who, text, flags=re.I)
    return text[:1].upper() + text[1:].rstrip(" .,") + "."


def face_strip(c, photos):
    heads = [head_of(photos[0], 224)] + [Image.open(p).convert("RGB").resize((224, 224), Image.LANCZOS) for p in angles(c)]
    out = Image.new("RGB", (224 * len(heads), 224))
    for n, head in enumerate(heads):
        out.paste(head, (224 * n, 0))
    return out


def fix_faces_flux(job, img, chars, refs, seed, scene="", below=None):
    """Draw faces again from the character's photos, one at a time, and keep a new face only when it is closer to the character."""
    before = likeness_of(img, refs)
    for i, (c, ref, (box, _)) in enumerate(zip(chars, refs, faces.find(img))):
        if below and before and before[i] >= below:
            continue
        x1, y1, x2, y2 = box
        side = max(x2 - x1, y2 - y1) * 2.4
        area = fit_box((x1 + x2) / 2, (y1 + y2) / 2, side, side, img)
        size = min(640, max(448, round((area[2] - area[0]) / 16) * 16))
        job.step("Perfecting the face" if len(chars) == 1 else f"Perfecting face {i + 1} of {len(chars)}")
        who, w, h = c.get("gender", "man"), x2 - x1, y2 - y1
        face = (x1 - w * 0.22, y1 - h * 0.18, x2 + w * 0.22, y2 + h * 0.16)  # the mask fades inside it, so hair, scarf and background stay untouched
        mouth = (faces.mouths(img) + [None] * (i + 1))[i]
        talking = mouth is not None and mouth > 0.06
        for strength in (0.6, 0.42):
            new = img.copy()
            redraw(job, new, area, (size, size), f"{FLUX_STYLE} {scene} Close-up of the {who}{' with a wide open mouth' if talking else ''}, with exactly the face that image 1 shows from "
                   f"several angles: {traits(c)}. Keep the same strong expression{', the open mouth' if talking else ''}, the head direction, the clothes, the background and the light. "
                   "Image 1 only shows who it is, not the expression.", (), seed + 20 + i, strength, True, refs=[face_strip(c, ref[0])], only=face)
            after = likeness_of(new, refs)
            now = (faces.mouths(new) + [None] * (i + 1))[i]
            if talking and now is not None and now < mouth * 0.5:
                continue  # closer, but the expression is gone: try a lighter touch
            if after and (not before or after[i] > before[i]):
                img.paste(new)
                before = after
            break
    return before


def render_flux(job, text, chars, size, shot, light, seed, pose, best, negative):
    wide = len(chars) == 2 or shot == "wide"
    dims = FLUX_SIZES.get(size) or FLUX_SIZES["landscape" if wide else "panel"]
    scene = flux_scene(text, chars)
    for c in chars:
        make_angles(job, c)
    refs = [references(c) for c in chars]
    images, who = flux_cast(chars, refs) if chars else ([], "")
    parts = [FLUX_STYLE, scene, f"{SHOTS[shot].capitalize()}." if SHOTS.get(shot) else "", who]
    alone = bool(chars) and not re.search(rf"\b(?:{OTHERS})\b", text, re.I)  # the scene asks for nobody else
    if chars:
        if alone:
            parts.append("Only one person in the picture." if len(chars) == 1 else "Only these two people in the picture.")
        parts.append("The facial expression is clear and strong and fits the scene. Everyone is caught in the middle of the action in a natural new pose, "
                     "with moving arms and legs where the scene asks for it, not standing straight like in the reference images.")
        if "camera" not in text.lower():
            parts.append("Candid, nobody looks at the camera.")
    if pose:
        images.append(within(pose, 384, 512))
        parts.append(f"Copy only the body pose from image {len(images)}, not its face, clothes or background.")
    if LIGHTS.get(light):
        parts.append(f"{LIGHTS[light].capitalize()}.")
    if negative:
        parts.append(f"The picture contains none of these: {negative}.")
    prompt = " ".join(x for x in parts if x)

    tries = []
    for n in range(2 if best and chars else 1):
        job.step("Drawing the scene" if n == 0 else f"{tries[-1][1]}, drawing again")
        img = flux.draw(job, prompt, dims, seed + n * 1000, images)
        seen = len(faces.find(img)) if chars else 0  # a person seen from behind has no face: only too few of two is a mistake
        problem = f"Only {seen} of 2 faces are visible" if len(chars) == 2 and seen < 2 else ""
        if alone and faces.count(img) > len(chars):
            problem = "An extra person appeared"
        tries.append((not problem, problem, n, img))
        if not problem:
            break
    _, note, n, img = max(tries, key=lambda t: (t[0], -t[2]))
    seed += n * 1000
    if len(chars) == 2:  # the model may have swapped the sides
        straight, crossed = likeness_of(img, refs), likeness_of(img, refs[::-1])
        if straight and sum(crossed) > sum(straight) + 0.15:
            chars, refs = chars[::-1], refs[::-1]
    report = dict(seed=seed, note=note, match=likeness_of(img, refs) if chars else None, hands=None, clothes=None, order=[c["id"] for c in chars])
    if best:
        if report["match"] and min(report["match"]) < 0.45:
            report["match"] = fix_faces_flux(job, img, chars, refs, seed, scene, below=0.45)
        job.step("Adding detail")
        img = flux.double(job, img)
    if chars:
        report["faces"] = face_places(img, chars)
    return img, report


# a whole comic page in one drawing

def plan_pages(story, scenes):
    """Share scenes out over pages of up to three rows: a scene for two people gets a full row, others go in pairs.
    A page has two people at most, each in one outfit. Returns [[row, ...], ...] where a row is one or two scenes."""
    pages, people = [], {}
    rows = []
    for x in scenes:
        chars = cast(story, x)
        worn = {c["id"]: wanted_outfit(c, x["text"], x.get("outfit", ""), [o["name"] for o in chars if o["id"] != c["id"]]).lower() for c in chars}
        both = {**people, **worn}
        if len(both) > 2 or any(people.get(k, v) != v for k, v in worn.items()):
            pages.append(rows)
            rows, both = [], worn
        pair = rows and len(chars) < 2 and len(rows[-1]) == 1 and rows[-1][0][1] < 2
        if pair:
            rows[-1].append((x, len(chars)))
        else:
            if len(rows) == 3:
                pages.append(rows)
                rows, both = [], worn
            rows.append([(x, len(chars))])
        people = both
    pages.append(rows)
    return [[[x for x, _ in row] for row in rows] for rows in pages if rows]


def cut_page(img, counts):
    """Find the white gaps between the panels. counts: panels in every row. Returns their boxes, or None when the page was not drawn as asked."""
    a = np.asarray(img.convert("RGB"))
    white = a.min(2) > 205
    dark = a.max(2) < 75
    H, W = white.shape

    def gap(share, at, reach):
        """(start, end) of the white line nearest to where it should be."""
        ok = [i for i in range(max(0, int(at - reach)), min(len(share), int(at + reach))) if share[i] > 0.9]
        if not ok:
            return None
        lo = hi = min(ok, key=lambda i: abs(i - at))
        while lo > 0 and share[lo - 1] > 0.9:
            lo -= 1
        while hi < len(share) - 1 and share[hi + 1] > 0.9:
            hi += 1
        return lo, hi + 1

    def trim(x1, y1, x2, y2):
        """Take off what is left of the white margin and the black frame."""
        for side in range(4):
            line = {0: lambda m: m[y1, x1:x2], 1: lambda m: m[y2 - 1, x1:x2], 2: lambda m: m[y1:y2, x1], 3: lambda m: m[y1:y2, x2 - 1]}[side]
            left, frame = int(0.06 * max(W, H)), 9
            while left and line(white).mean() > 0.8 or frame and line(dark).mean() > 0.7:
                if line(white).mean() > 0.8:
                    left -= 1
                else:
                    frame -= 1
                x1, y1, x2, y2 = x1 + (side == 2), y1 + (side == 0), x2 - (side == 3), y2 - (side == 1)
                if x2 - x1 < 64 or y2 - y1 < 64:
                    return None
        return x1 + 3, y1 + 3, x2 - 3, y2 - 3

    edges = [gap(white.mean(1), H * k / len(counts), H * 0.11) for k in range(1, len(counts))]
    if None in edges:
        return None
    tops, ends = [0] + [e[1] for e in edges], [e[0] for e in edges] + [H]
    boxes = []
    for top, end, n in zip(tops, ends, counts):
        if end - top < H / len(counts) * 0.5:
            return None
        cols = [(0, W)]
        if n == 2:
            middle = gap(white[top:end].mean(0), W / 2, W * 0.14)
            if not middle:
                return None
            cols = [(0, middle[0]), (middle[1], W)]
        boxes += [trim(x1, top, x2, end) for x1, x2 in cols]
    return None if None in boxes else boxes


PLACES = {1: ["full width"], 2: ["left", "right"]}
ROW_NAMES = {1: ["only row"], 2: ["top row", "bottom row"], 3: ["top row", "middle row", "bottom row"]}


def place_in(text):
    """Where a scene happens: 'Sara walks through a dark corridor and waits' -> 'a dark corridor'."""
    found = re.findall(r"\b(?:in|inside|into|through)\s+((?:an?|the)\s+.+?)(?=\s+(?:and|with|while|at|in|as)\b|[,.;]|$)", text, re.I)
    found = [x for x in found if not re.search(r"\b(?:light|lights|rain|snow|dark|air|sun|hands?|arms?|eyes|mirror|middle|background|distance|morning|evening|coat|dress|suit)$", x, re.I)]
    return found[-1] if found else ""


def page_prompt(rows, people, shown, light, negative, where=""):
    """rows: [[(text, speech, shot), ...], ...]. Characters keep their names here: each is tied to a reference image.
    where: the place of the scene before this page."""
    total = sum(map(len, rows))
    names = ROW_NAMES[len(rows)]
    parts = [f"A page with {total} separate realistic cinematic photos, arranged like a photo story, each in a thin black frame, with clean straight white gaps between them.",
             "Layout: " + ", ".join(f"the {name} {'is one wide photo across the full page' if len(row) == 1 else 'has two photos side by side'}" for name, row in zip(names, rows)) + ".",
             "The same people appear in all photos, with identical faces and identical clothes every time."]
    for i, c in enumerate(people):
        parts.append(f"{c['name']} is the {c.get('gender', 'man')} from reference image {i + 1}, with exactly the same face, face shape, nose, eyes and skin"
                     f"{' and exactly the same clothes and sleeve length' if shown[i] else ''}: {traits(c)}.")
    n = 0
    for name, row in zip(names, rows):
        for place, (text, speech, shot) in zip(PLACES[len(row)], row):
            n += 1
            line = f"Photo {n}, {name}, {place}: {text[:1].upper() + text[1:].rstrip(' .,')}"
            if SHOTS.get(shot):
                line += f", {SHOTS[shot]}"
            speakers = [c["name"] for c in people if re.search(rf"^{re.escape(c['name'])}:", speech, re.I | re.M)]
            if speakers:
                line += f", {speakers[0]} is talking with an open mouth"
            here = place_in(text)
            if not here and where:  # close-ups rarely name a place, and would get the empty background of the reference images
                line += f". Behind, out of focus: {where}"
            where = here or where
            parts.append(line + ".")
    parts.append("Every face is large, sharp and clearly visible, with a strong, expressive, emotional look like an actor in a dramatic film scene. Correct hands with five fingers. "
                 "Candid, nobody looks at the camera. Natural skin texture, sharp focus.")
    if LIGHTS.get(light):
        parts.append(f"{LIGHTS[light].capitalize()}.")
    if negative:
        parts.append(f"The photos contain none of these: {negative}.")
    parts.append("Pure photographs without any writing. The reference images only show what the people look like, do not copy their layout, pose, calm look or plain grey background. Every photo shows a real furnished place behind the people.")
    return " ".join(parts)


PAGE_SIZES = {1: (864, 480), 2: (704, 704), 3: (640, 896)}


def draw_page(job, rows, people, light, negative, seed, steps, where=""):
    """One drawing for the whole page. Returns (picture, panel boxes or None)."""
    for c in people:
        make_angles(job, c)
    refs = [references(c) for c in people]
    sheets = [sheet(c, photos, look, len(people) == 1) for c, (photos, look, _) in zip(people, refs)]
    prompt = page_prompt(rows, people, [look is not None for _, look, _ in refs], light, negative, where)
    job.step("Drawing the whole page")
    img = flux.draw(job, prompt, PAGE_SIZES[len(rows)], seed, sheets, steps=steps)
    return img, cut_page(img, [len(row) for row in rows])


def finish_panel(job, img, chars, text, seed, best):
    """Check one panel cut from a page, and bring its faces closer to the characters."""
    report = dict(seed=seed, note="", match=None, hands=None, clothes=None, faces=None, order=[c["id"] for c in chars])
    if not chars:
        return report
    refs = [references(c) for c in chars]
    if len(chars) == 2:
        straight, crossed = likeness_of(img, refs), likeness_of(img, refs[::-1])
        if straight and sum(crossed) > sum(straight):
            chars, refs = chars[::-1], refs[::-1]
    report.update(match=likeness_of(img, refs), order=[c["id"] for c in chars])
    if report["match"] and best:
        report["match"] = fix_faces_flux(job, img, chars, refs, seed, flux_scene(text, chars), below=0.7)
    seen = len(faces.find(img))
    if len(chars) == 2 and seen < 2:
        report["note"] = f"Only {seen} of 2 faces are visible"
    report["faces"] = face_places(img, chars)
    return report


def render_anime(job, text, chars, size, shot, light, seed, best):
    """Drawn styles: the character's look guides the picture. Face copying only works on photos."""
    if size not in SIZES:
        size = "landscape" if len(chars) == 2 or shot == "wide" else "portrait"
    who = " and ".join(re.sub(r"^\d+ year old", "", person(c)).strip() for c in chars)
    prompt = ", ".join(x for x in ("masterpiece, best quality", SHOTS.get(shot, ""), f"({without_names(text, chars)}:1.2)", who, LIGHTS.get(light, "")) if x)
    looks = [references(c)[1] for c in chars]
    job.step("Drawing the scene")
    img = draw(job, prompt, SIZES[size], seed, [look_unit(x, 0.55 / len(chars)) for x in looks if x is not None])
    if best:
        job.step("Adding detail")
        img = enlarge(img, upscaler="RealESRGAN_x4plus_anime_6B")
    return img, dict(seed=seed, note="", match=None, hands=None, clothes=None, order=[c["id"] for c in chars])


def render(job, text, chars, size="auto", shot="auto", light="auto", seed=None, pose=None, likeness=0.8, best=True, negative="", outfit=""):
    """Draw, check and repair one picture. Returns the picture and a report."""
    job.negative = f", {negative}" if negative else ""  # the user's own words, added to every pass of this picture
    seed = seed if seed is not None else random.randrange(2 ** 31)
    chars = dressed(job, chars, text, outfit)
    job.worn = {c["id"]: [c.get("outfit", ""), c.get("sleeves", "")] for c in chars}
    if job.kind == "flux":
        return render_flux(job, text, chars, size, shot, light, seed, pose, best, negative)
    if job.kind == "anime":
        return render_anime(job, text, chars, size, shot, light, seed, best)
    forge.use(job, job.checkpoint)
    if size not in SIZES:
        size = "landscape" if len(chars) == 2 or shot == "wide" else "portrait"
    dims, glow = SIZES[size], LIGHTS.get(light, "")
    scene = without_names(text, chars)
    who = " and ".join(person(c) for c in chars)
    if len(chars) == 2:
        # Hair and clothes come later, one person at a time; named here they would swap between the two.
        plain = [f"{c.get('age') or 30} year old {c.get('gender', 'man')}" for c in chars]
        who = f"two people sitting or standing apart, on the left a {plain[0]}, on the right a {plain[1]}"
    prompt = ", ".join(x for x in ("RAW photo", SHOTS.get(shot, ""), f"({scene}:1.3)" if chars else scene, who, glow,
                                   "realistic skin texture, sharp focus, film grain, 50mm photo") if x)
    refs = [references(c) for c in chars]
    units = [pose_unit(pose)] if pose else []
    if len(chars) == 1:
        prompt += " " + FACEID_LORA
        units += face_units(refs[0][0], likeness)
        if refs[0][1] is not None:
            units.append(look_unit(refs[0][1], 0.3))

    # 1. The scene. Draw again when somebody is missing, extra, or dressed wrongly, and keep the best try.
    tries = []
    for n in range(3 if best else 1):
        job.step("Drawing the scene" if n == 0 else f"{tries[-1][1]}, drawing again")
        img = draw(job, prompt, dims, seed + n * 1000, units,
                   avoid="" if not chars or "camera" in text.lower() else ", looking at the camera, posing")
        found, problem = [], ""
        if chars:
            found, total = faces.find(img), faces.count(img)
            if len(found) < len(chars):
                problem = f"Only {len(found)} of {len(chars)} faces are visible"
            elif total > len(chars):
                problem = "An extra person appeared"
        if is_split(img):
            problem = "The picture was split in two"
        tries.append((not problem, problem, n, img))
        if not problem:
            break
    _, note, n, img = max(tries, key=lambda t: (t[0], -t[2]))
    seed += n * 1000
    report = dict(seed=seed, note=note, match=None, hands=None, clothes=None, order=[c["id"] for c in chars])
    if not best:
        if len(chars) == 1:
            report["clothes"] = wardrobe.correct(img, chars[0].get("outfit", ""))
        report.update(match=likeness_of(img, refs), faces=face_places(img, chars)) if chars else None
        return img, report
    job.step("Adding detail")
    img = enlarge(img)
    boxes = [f[0] for f in faces.find(img)] if chars else []

    # 2. Two people: give each one their own face, hair and clothes, separately so nothing mixes.
    if len(chars) == 2 and len(boxes) >= 2:
        boxes = boxes[:2]
        if chars[0].get("gender") != chars[1].get("gender"):  # the model may have swapped the sides
            seen = [eye.pick(crop_around(img, b, .6, .7, .6, .5), [c["gender"] for c in chars], "a photo of a {}") for b in boxes]
            if seen == [chars[1]["gender"], chars[0]["gender"]]:
                chars, refs = chars[::-1], refs[::-1]
                report["order"].reverse()
        middle = (boxes[0][2] + boxes[1][0]) / 2
        for i, (x1, y1, x2, y2) in enumerate(boxes):
            h = y2 - y1
            left, right = (0, middle) if i == 0 else (middle, img.width)
            w = min(h * 4, right - left)
            cx = min(max((x1 + x2) / 2, left + w / 2), right - w / 2)
            job.step(f"Applying {i + 1} of 2 characters")
            redraw(job, img, fit_box(cx, y1 + h * 1.7, w, w * 1.5, img), (512, 768),
                   f"RAW photo, {person(chars[i])}, {scene}, {glow}, sharp focus {FACEID_LORA}",
                   face_units(refs[i][0], likeness) + ([look_unit(refs[i][1], 0.45)] if refs[i][1] is not None else []),
                   seed + 10 + i, 0.68, False)
    if chars and boxes:
        job.step("Checking the clothes")
        cuts = [0, int((boxes[0][2] + boxes[1][0]) / 2), img.width] if len(chars) == 2 and len(boxes) == 2 else [0, img.width]
        marks = [wardrobe.correct(img, c.get("outfit", ""), (left, 0, right, img.height)) for c, left, right in zip(chars, cuts, cuts[1:])]
        marks = [m for m in marks if m is not None]
        report["clothes"] = min(marks) if marks else None

    # 3. Hands first, faces last, so that nothing touches the finished faces.
    if chars:
        report["hands"] = fix_hands(job, img, seed)
        fix_faces(job, img, chars, refs, seed, likeness, glow)
        report["match"] = likeness_of(img, refs)
        if report["match"] and min(report["match"]) < 0.45:
            job.step("Weak likeness, trying the face again")
            second = img.copy()
            fix_faces(job, second, chars, refs, seed + 500, 1.0, glow)
            again = likeness_of(second, refs)
            if again and min(again) > min(report["match"]):
                img, report["match"] = second, again
        report["faces"] = face_places(img, chars)
    return img, report


def face_places(img, chars):
    """Face boxes as fractions of the picture, left to right like report["order"]; the comic page aims speech bubbles with them."""
    size = (img.width, img.height) * 2
    return [[round(float(v) / n, 4) for v, n in zip(f[0], size)] for f in faces.find(img)[:len(chars)]]


# ---------------------------------------------------------------- job queue (one picture at a time)

class Cancelled(Exception):
    pass


class Job:
    def __init__(self, title, work, **about):
        self.id, self.title, self.work, self.about = new_id(), title, work, about
        self.state, self.message, self.result, self.cancelled = "waiting", "Waiting", None, False
        self.started, self.progress = None, ""
        self.model = current_model()  # as picked when the work was ordered
        self.kind = self.model["kind"]

    @property
    def checkpoint(self):
        return CHECKPOINT if self.kind == "flux" else self.model["id"]

    def step(self, message):
        self.check()
        self.message = message

    def for_photos(self):
        """Characters are always made with a model for real faces."""
        if self.kind == "anime":
            self.model = next((m for m in all_models() if m["kind"] != "anime"), self.model)
            self.kind = self.model["kind"]

    def check(self):
        if self.cancelled:
            raise Cancelled()

    def view(self):
        return dict(id=self.id, title=self.title, state=self.state, message=self.message, progress=self.progress, result=self.result, model=self.model["name"],
                    seconds=int(time.time() - self.started) if self.started and self.state == "running" else 0, **self.about)


jobs, work_queue = {}, queue.Queue()


def add_job(title, work, **about):
    job = Job(title, work, **about)
    jobs[job.id] = job
    for old in [j for j in jobs.values() if j.state in ("done", "failed", "cancelled")][:-30]:
        jobs.pop(old.id, None)
    work_queue.put(job)
    return job.view()


def worker():
    while True:
        job = work_queue.get()
        try:
            job.state, job.started = "running", time.time()
            job.result = job.work(job)
            job.state, job.message = "done", "Done"
        except Cancelled:
            job.state, job.message = "cancelled", "Stopped"
        except Exception as e:
            traceback.print_exc()
            job.state, job.message = "failed", str(e)[:300] or type(e).__name__


# ---------------------------------------------------------------- web

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def guard(request: Request, call_next):
    if request.method != "GET" and request.headers.get("x-studio") != "1":  # other websites cannot send this header
        return JSONResponse({"detail": "Refused"}, 403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


@app.get("/")
def home():
    return FileResponse(HERE / "index.html", headers={"Cache-Control": "no-cache"})


def lan_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # sends nothing, only picks the network card
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


@app.get("/api/phone")
def phone():
    return dict(url=f"http://{lan_address()}:{PORT}")


@app.get("/api/phone.png")
def phone_code():
    import cv2
    code = cv2.QRCodeEncoder.create().encode(f"http://{lan_address()}:{PORT}/")
    img = ImageOps.expand(Image.fromarray(code), 4, 255)
    buf = io.BytesIO()
    img.resize((img.width * 8, img.height * 8), Image.NEAREST).save(buf, "PNG")
    return Response(buf.getvalue(), media_type="image/png", headers={"Cache-Control": "no-store"})


@app.get("/files/{path:path}")
def files(path: str):
    full = (DATA / path).resolve()
    if full.suffix != ".png" or not any(full.is_relative_to(b.resolve()) for b in (CHARS, STORIES, IMAGES)) or not full.is_file():
        raise HTTPException(404, "Not found")
    return FileResponse(full, headers={"Cache-Control": "private, max-age=31536000"})


def char_view(c):
    d = CHARS / c["id"]
    return dict(c, face=url(d / "face.png"), look=url(d / "look.png"), more=[url(p) for p in more_photos(c)], angles=[url(p) for p in angles(c)])


def story_view(s):
    d = STORIES / s["id"]
    return dict(s, scenes=[dict(x, image=url(d / f"{x['id']}.png")) for x in s["scenes"]])


def all_of(base):
    items = [read_json(p) for p in base.glob("*/info.json")]
    return sorted(items, key=lambda x: x["created"], reverse=True)


@app.get("/api/state")
def state():
    recent = [dict(x, image=url(IMAGES / x["id"] / "image.png")) for x in all_of(IMAGES)[:60]]
    return dict(models=all_models(), model=current_model()["id"], characters=[char_view(c) for c in all_of(CHARS)],
                stories=[story_view(s) for s in all_of(STORIES)], images=recent, jobs=[j.view() for j in jobs.values()])


@app.get("/api/jobs")
def job_list():
    return dict(jobs=[j.view() for j in jobs.values()])


@app.post("/api/model")
def pick_model(body: dict):
    if body.get("id") not in [m["id"] for m in all_models()]:
        raise HTTPException(400, "This model is not installed")
    write_json(DATA / "settings.json", dict(read_json(DATA / "settings.json", {}), model=body["id"]))
    return {"ok": True}


@app.post("/api/stop")
def stop():
    for job in jobs.values():
        if job.state in ("waiting", "running"):
            job.cancelled = True
    if forge.ready:
        forge.call("/sdapi/v1/interrupt", {}, timeout=10)
    return {"ok": True}


# characters

FIELDS = ("name", "gender", "age", "height", "build", "hair", "facial_hair", "outfit", "extra")


def clean_traits(body):
    c = {k: str(body.get(k) or "").strip()[:300] for k in FIELDS}
    c["age"] = min(max(int(c["age"]) if c["age"].isdigit() else 30, 3), 100)
    return c


@app.post("/api/read-photo")
def read_photo(body: dict):
    img = decode(body["photo"])

    def work(job):
        job.step("Reading the photo")
        return read_look(img)
    return add_job("Reading photo", work, kind="read")


@app.post("/api/faces")
def suggest_faces(body: dict):
    c = clean_traits(body)

    def work(job):
        out = []
        job.for_photos()
        for i in range(3):
            job.step(f"Face {i + 1} of 3")
            if job.kind == "flux":
                img = flux.draw(job, f"{FLUX_STYLE} Head and shoulders portrait of a {traits(c)}. Looking at the camera, neutral expression, plain light grey background, "
                                     "soft studio light.", (512, 576), random.randrange(2 ** 31))
            else:
                img = draw(job, f"RAW photo, head and shoulders portrait of a {person(c)}, looking at the camera, neutral expression, plain grey background, "
                            "soft studio light, realistic skin texture, sharp focus, 85mm", (512, 640), random.randrange(2 ** 31))
            buf = io.BytesIO()
            img.save(buf, "JPEG", quality=92)
            out.append("data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode())
        return out
    return add_job("Suggesting faces", work, kind="faces")


def make_look(job, c):
    d = CHARS / c["id"]
    job.for_photos()
    draw_look(job, c, d / "look.png", "Drawing the full look")
    remember_sleeves(c)
    if job.kind == "flux":
        make_angles(job, c)


def remember_sleeves(c):
    path = CHARS / c["id"] / "info.json"
    now = read_json(path)
    if now and (path.parent / "look.png").exists():
        set_sleeves(now, Image.open(path.parent / "look.png").convert("RGB"))
        write_json(path, now)


def draw_look(job, c, path, message, change=False):
    job.step(message)
    photos, old, _ = references(c)
    if job.kind == "flux":
        who = c.get("gender", "man")
        images, clothes = [head_of(photos[0], 320)], ""
        if change and old is not None:  # the same body in other clothes
            images.append(within(old, 288, 528))
            clothes = f" Same body and height as in image 2, but the clothes are changed completely to: {c['outfit']}."
        flux.draw(job, f"{FLUX_STYLE} Full body photo from head to shoes of one {who} with exactly the face from image 1: {traits(c)}.{clothes} Standing straight, "
                       "facing the camera, arms at the sides, shoes visible, plain light grey background.", (400, 720), random.randrange(2 ** 31), images).save(path)
        return
    for n in range(3):
        img = draw(job, f"(full body shot:1.4) of a {person(c)}, standing, facing the camera, (legs and shoes visible:1.3), head to toe, seen from a distance, "
                        f"plain white background, sharp focus {FACEID_LORA}", (512, 832), random.randrange(2 ** 31), face_units(photos, 0.5),
                   avoid=", cropped, close-up, out of frame, hat")
        if faces.count(img) == 1:
            break
    wardrobe.correct(img, c.get("outfit", ""))
    img.save(path)


def own_face(photo, found, main):
    """In a group photo keep only the surroundings of this character's face."""
    if len(found) == 1:
        return photo
    return crop_around(photo, max(found, key=lambda f: float(np.dot(main, f[1])))[0], .5, .6, .5, .5)


@app.post("/api/characters")
def save_character(body: dict):
    old = load(CHARS, body["id"]) if body.get("id") else None
    c = clean_traits(body)
    if not c["name"]:
        raise HTTPException(400, "Give the character a name")
    face = decode(body["face"]) if body.get("face") else None
    look = decode(body["look"]) if body.get("look") else None
    if face is None and old is None:
        raise HTTPException(400, "Add a face first")
    if face is not None and not faces.find(face):
        raise HTTPException(400, "I cannot see a clear face in this photo")
    main = biggest(faces.find(face if face is not None else Image.open(CHARS / old["id"] / "face.png").convert("RGB")))[1]
    kept, fresh = set(), []
    for n, item in enumerate(body.get("more") or [], 1):
        if str(item).startswith("data:"):
            photo = decode(item)
            found = faces.find(photo)
            if not found:
                raise HTTPException(400, f"Extra photo {n}: I cannot see a clear face")
            fresh.append(own_face(photo, found, main))
        else:
            name = str(item).split("?")[0].rsplit("/", 1)[-1]
            kept.add(name)
    if len(kept) + len(fresh) > 4:
        raise HTTPException(400, "Up to 5 photos in total")
    c.update(id=old["id"] if old else new_id(), created=old["created"] if old else time.time(), sleeves=(old or {}).get("sleeves", ""))
    d = CHARS / c["id"]
    d.mkdir(exist_ok=True)
    if face is not None:
        face.save(d / "face.png")
    if "more" in body:
        for path in more_photos(c):
            if path.name not in kept:
                path.unlink()
        for photo in fresh:
            photo.save(d / f"more-{new_id()}.png")
    if look is not None:
        look.save(d / "look.png")
    write_json(d / "info.json", c)
    changed = old is None or face is not None or fresh or any(old.get(k) != c[k] for k in FIELDS if k != "name")
    if old and changed:  # drawn from the old photos or description
        for path in angles(c) + list((d / "outfits").glob("*")):
            path.unlink()
    if look is not None:
        add_job(f"Reading the look: {c['name']}", lambda job: remember_sleeves(c), kind="look", character=c["id"])
    if look is None and changed:
        add_job(f"Full look: {c['name']}", lambda job: make_look(job, c), kind="look", character=c["id"])
    return char_view(c)


@app.post("/api/characters/{item}/look")
def new_look(item: str):
    c = load(CHARS, item)
    return add_job(f"Full look: {c['name']}", lambda job: make_look(job, c), kind="look", character=item)


@app.delete("/api/characters/{item}")
def delete_character(item: str):
    load(CHARS, item)
    shutil.rmtree(item_dir(CHARS, item))
    return {"ok": True}


# single pictures

def options(body):
    return dict(size=body.get("size", "auto"), shot=body.get("shot", "auto"), light=body.get("light", "auto"),
                likeness=min(max(float(body.get("likeness", 0.8)), 0.3), 1.0), best=bool(body.get("best", True)),
                negative=str(body.get("negative", "")).strip(" ,")[:1000], outfit=str(body.get("outfit") or "").strip()[:600])


@app.post("/api/image")
def make_image(body: dict):
    text = str(body.get("prompt", "")).strip()[:1500]
    if not text:
        raise HTTPException(400, "Write what you want to see")
    chars = [load(CHARS, c) for c in body.get("characters", [])][:2]
    pose = decode(body["pose"]) if body.get("pose") else None
    opts = options(body)

    def work(job):
        img, report = render(job, text, chars, pose=pose, **opts)
        item = new_id()
        (IMAGES / item).mkdir()
        img.save(IMAGES / item / "image.png")
        write_json(IMAGES / item / "info.json", dict(id=item, created=time.time(), prompt=text, size=img.size, model=job.model["name"], worn=job.worn, **report))
        return item
    return add_job("Picture", work, kind="image")


@app.post("/api/images/{item}/bigger")
def bigger(item: str):
    info = load(IMAGES, item)
    path = IMAGES / item / "image.png"

    def work(job):
        info.update(size=bigger_file(job, path))
        write_json(IMAGES / item / "info.json", info)
        return item
    return add_job("Bigger picture", work, kind="image")


def bigger_file(job, path):
    job.step("Enlarging with new detail")
    img = Image.open(path).convert("RGB")
    if img.width * img.height > 7e6:
        raise RuntimeError("This picture is already at the largest size")
    forge.use(job, job.checkpoint)
    anime = job.kind == "anime"
    body = dict(prompt="masterpiece, best quality, detailed" if anime else "RAW photo, detailed skin texture, sharp focus", negative_prompt=NEGATIVE_ANIME if anime else NEGATIVE, steps=20, cfg_scale=5, sampler_name="DPM++ 2M",
                init_images=[encode(img)], save_images=False, script_name="تكبير لا محدود (Infinite Upscale)",
                script_args=[2.0, 0.2, 640, 96, "RealESRGAN_x4plus_anime_6B" if anime else UPSCALER, True])
    out = Image.open(io.BytesIO(base64.b64decode(forge.call("/sdapi/v1/img2img", body)["images"][0]))).convert("RGB")
    job.check()
    out.save(path)
    return out.size


def repair(job, path, info, what):
    """Fix only the hands or only the faces of a finished picture."""
    img = Image.open(path).convert("RGB")
    chars = [c for c in (read_json(CHARS / i / "info.json") for i in info.get("order") or []) if c]
    worn = info.get("worn") or {}
    chars = [dict(c, outfit=worn[c["id"]][0], sleeves=worn[c["id"]][1]) if c["id"] in worn else c for c in chars]
    refs, seed = [references(c) for c in chars], random.randrange(2 ** 31)
    values = {}
    job.for_photos()
    if what == "hands":
        values["hands"] = fix_hands(job, img, seed)
        if not values["hands"]:
            raise RuntimeError("I could not find a hand to correct. Use Redo instead.")
    else:
        if not chars:
            raise RuntimeError("This picture has no saved character")
        if job.kind == "flux":
            fix_faces_flux(job, img, chars, refs, seed, flux_scene(info.get("text") or info.get("prompt") or "", chars))
        else:
            forge.use(job, job.checkpoint)
            fix_faces(job, img, chars, refs, seed, 0.9)
    img.save(path)
    if chars:
        values["match"] = likeness_of(img, refs)
    return values


def wanted_fix(body):
    if body.get("what") not in ("hands", "face"):
        raise HTTPException(400, "Choose hands or face")
    return body["what"]


@app.post("/api/images/{item}/fix")
def fix_image(item: str, body: dict):
    info, what = load(IMAGES, item), wanted_fix(body)

    def work(job):
        info.update(repair(job, IMAGES / item / "image.png", info, what))
        write_json(IMAGES / item / "info.json", info)
        return item
    return add_job(f"Fix {what}", work, kind="image", item=item)


@app.post("/api/stories/{item}/scenes/{scene}/fix")
def fix_scene(item: str, scene: str, body: dict):
    what = wanted_fix(body)
    path = STORIES / item_dir(STORIES, item).name / f"{scene}.png"
    info = next((x for x in load(STORIES, item)["scenes"] if x["id"] == scene), None)
    if not info or not path.exists():
        raise HTTPException(400, "Draw the scene first")

    def work(job):
        update_scene(item, scene, **repair(job, path, info, what))
        return scene
    return add_job(f"Fix {what}", work, kind="scene", story=item, scene=scene)


@app.delete("/api/images/{item}")
def delete_image(item: str):
    load(IMAGES, item)
    shutil.rmtree(item_dir(IMAGES, item))
    return {"ok": True}


# stories

lock = threading.Lock()


def split_speech(line, names):
    """Take quoted words out of a scene line: 'Sara looks back "Who is there?"' -> ('Sara looks back', 'Sara: Who is there?')."""
    speech, rest, at = [], "", 0
    for m in re.finditer(r'"([^"]+)"|\u201c([^\u201d]+)\u201d', line):
        rest += line[at:m.start()]
        at = m.end()
        # whoever was named last before the quote is speaking
        said = [(x.end(), n) for n in names for x in re.finditer(rf"(?<!\w){re.escape(n)}(?!\w)", rest, re.I)]
        speech.append((max(said)[1] + ": " if said else "") + (m[1] or m[2]).strip())
        rest = re.sub(r"(?:\s*\b(?:says|said|asks|shouts|whispers|replies)\b\s*[,:]?|\s*:)\s*$", " ", rest)
    rest = re.sub(r"\s+", " ", rest + line[at:]).strip(" ,")
    if names:  # "... in the street. Lina Sam" -> those names only introduced the quotes
        rest = re.sub(rf"(?<=[.!?])(?:\s*\b(?:{'|'.join(map(re.escape, names))})\b)+$", "", rest, flags=re.I)
    return (rest, "\n".join(speech)) if speech else (line, "")


def new_scenes(lines, chars):
    names = [c["name"] for c in (read_json(CHARS / i / "info.json") for i in chars) if c]
    out = []
    for line in lines:
        text, speech = split_speech(line, names)
        out.append(dict(id=new_id(), text=text or line, speech=speech, caption="", outfit="", shot="auto"))
    return out


def cast(story, scene):
    """Who is in this scene: the characters it names, otherwise the whole cast (two at most)."""
    everyone = [read_json(CHARS / c / "info.json") for c in story["characters"]]
    everyone = [c for c in everyone if c]
    named = [c for c in everyone if re.search(rf"(?<!\w){re.escape(c['name'])}(?!\w)", scene["text"], re.I)]
    named.sort(key=lambda c: scene["text"].lower().find(c["name"].lower()))
    return (named or everyone)[:2]


def queue_scene(story, scene):
    def work(job):
        now = load(STORIES, story["id"])
        mine = next(x for x in now["scenes"] if x["id"] == scene["id"])
        opts = dict(now["options"], shot=mine.get("shot", "auto"), outfit=mine.get("outfit", ""))
        img, report = render(job, mine["text"], cast(now, mine), **opts)
        img.save(STORIES / story["id"] / f"{scene['id']}.png")
        update_scene(story["id"], scene["id"], **dict(dict(faces=None), size=img.size, model=job.model["name"], worn=job.worn, **report))
        return scene["id"]
    return add_job(scene["text"][:60], work, kind="scene", story=story["id"], scene=scene["id"])


def queue_page(story, page):
    """Draw every scene of one page in a single generation, then cut it into panels, so that each can still be fixed or redone alone."""
    def work(job):
        job.model = next((m for m in all_models() if m["kind"] == "flux"), None) or job.model
        if job.model["kind"] != "flux":
            raise RuntimeError("One-shot page needs FLUX.3")
        job.kind = "flux"
        now = load(STORIES, story["id"])
        opts, rows = now["options"], {}
        for x in now["scenes"]:
            if x.get("page") == page:
                rows.setdefault(x["row"], []).append(x)
        rows = [rows[k] for k in sorted(rows)]
        mine, people, dress = [x for row in rows for x in row], {}, {}
        if not mine:
            return page
        for x in mine:
            dress[x["id"]] = dressed(job, cast(now, x), x["text"], x.get("outfit", ""))
            people.update({c["id"]: c for c in dress[x["id"]] if c["id"] not in people})
        people = list(people.values())[:2]
        wanted = [[(x["text"], x.get("speech", ""), x.get("shot", "auto")) for x in row] for row in rows]
        earlier = now["scenes"][:now["scenes"].index(mine[0])]
        where = next(filter(None, (place_in(x["text"]) for x in reversed(earlier))), "")
        for _ in range(2):
            seed = random.randrange(2 ** 31)
            img, boxes = draw_page(job, wanted, people, opts.get("light", "auto"), opts.get("negative", ""), seed, 12, where)
            if boxes:
                break
        if not boxes:  # the model did not follow the layout twice: draw these scenes one by one
            for x in mine:
                queue_scene(now, x)
            return page
        scale = 1
        if opts.get("best"):
            job.step("Adding detail")
            img, scale = flux.double(job, img), 2
        cuts = [img.crop([v * scale for v in box]) for box in boxes]

        def save(x, cut, report):
            cut.save(STORIES / story["id"] / f"{x['id']}.png")
            update_scene(story["id"], x["id"], size=cut.size, model=job.model["name"], cell=round(cut.height / cut.width, 4),
                         worn={c["id"]: [c.get("outfit", ""), c.get("sleeves", "")] for c in dress[x["id"]]}, **report)
        for x, cut in zip(mine, cuts):  # show the whole page at once, then improve it panel by panel
            save(x, cut, finish_panel(job, cut, dress[x["id"]], x["text"], seed, False))
        if opts.get("best"):
            for x, cut in zip(mine, cuts):
                save(x, cut, finish_panel(job, cut, dress[x["id"]], x["text"], seed, True))
        return page
    ids = [x["id"] for x in story["scenes"] if x.get("page") == page]
    return add_job(f"Page {page + 1}", work, kind="scene", story=story["id"], scenes=ids)


def update_scene(story, scene, **values):
    with lock:
        now = load(STORIES, story)
        for x in now["scenes"]:
            if x["id"] == scene:
                x.update(values)
        write_json(STORIES / story / "info.json", now)


@app.post("/api/stories")
def make_story(body: dict):
    lines = [x.strip()[:1500] for x in str(body.get("text", "")).splitlines() if x.strip()][:40]
    chars = [load(CHARS, c)["id"] for c in body.get("characters", [])][:6]
    if not lines:
        raise HTTPException(400, "Write at least one scene")
    if not chars:
        raise HTTPException(400, "Choose at least one character")
    s = dict(id=new_id(), created=time.time(), title=str(body.get("title") or "My story").strip()[:100], characters=chars,
             options={k: v for k, v in options(body).items() if k not in ("shot", "outfit")},
             scenes=new_scenes(lines, chars))
    alone, pages = s["scenes"], []
    if body.get("oneshot"):
        pages = plan_pages(s, s["scenes"])
        alone = [rows[0][0] for rows in pages if sum(map(len, rows)) == 1]  # a page of one scene is a normal picture
        pages = [rows for rows in pages if sum(map(len, rows)) > 1]
        for n, rows in enumerate(pages):
            for k, row in enumerate(rows):
                for x in row:
                    x.update(page=n, row=k)
    write_json(STORIES / s["id"] / "info.json", s)
    for n in range(len(pages)):
        queue_page(s, n)
    for scene in alone:
        queue_scene(s, scene)
    return story_view(s)


@app.post("/api/stories/{item}/pages/{page}")
def redo_page(item: str, page: int):
    s = load(STORIES, item)
    if not any(x.get("page") == page for x in s["scenes"]):
        raise HTTPException(404, "Not found")
    return queue_page(s, page)


@app.post("/api/stories/{item}/scenes")
def add_scene(item: str, body: dict):
    text = str(body.get("text", "")).strip()[:1500]
    if not text:
        raise HTTPException(400, "Write what happens in the scene")
    with lock:
        s = load(STORIES, item)
        scene = new_scenes([text], s["characters"])[0]
        s["scenes"].append(scene)
        write_json(STORIES / item / "info.json", s)
    return queue_scene(s, scene)


@app.post("/api/stories/{item}/scenes/{scene}")
def change_scene(item: str, scene: str, body: dict):
    s = load(STORIES, item)
    mine = next((x for x in s["scenes"] if x["id"] == scene), None)
    if not mine:
        raise HTTPException(404, "Not found")
    update_scene(item, scene, **{k: str(body[k]).strip()[:1500] for k in ("text", "speech", "caption", "shot", "outfit") if k in body})
    if body.get("redo"):
        return queue_scene(s, dict(mine, text=body.get("text", mine["text"])))
    if body.get("bigger"):
        path = STORIES / item / f"{scene}.png"
        if not path.exists():
            raise HTTPException(400, "Draw the scene first")

        def work(job):
            update_scene(item, scene, size=bigger_file(job, path))
            return scene
        return add_job("Bigger scene", work, kind="scene", story=item, scene=scene)
    return {"ok": True}


@app.delete("/api/stories/{item}/scenes/{scene}")
def delete_scene(item: str, scene: str):
    with lock:
        s = load(STORIES, item)
        s["scenes"] = [x for x in s["scenes"] if x["id"] != scene]
        write_json(STORIES / item / "info.json", s)
    return {"ok": True}


@app.delete("/api/stories/{item}")
def delete_story(item: str):
    load(STORIES, item)
    shutil.rmtree(item_dir(STORIES, item))
    return {"ok": True}


def main():
    import uvicorn
    threading.Thread(target=worker, daemon=True).start()
    local = f"http://127.0.0.1:{PORT}/"
    if os.environ.get("STUDIO_NO_BROWSER") != "1":
        threading.Timer(2, webbrowser.open, [local]).start()
    print("Story Studio is starting. Keep this window open while you use it.")
    print(f"On this PC: http://127.0.0.1:{PORT}")
    print(f"On your phone (same Wi-Fi): http://{lan_address()}:{PORT}")
    uvicorn.run(app, host="0.0.0.0", port=PORT, access_log=False, log_level="warning")


if __name__ == "__main__":
    main()
