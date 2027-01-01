"""Story Studio: a small phone-friendly page on top of a local Stable Diffusion Forge.

Keeps characters (face + full look) and draws realistic story scenes with them.
Console output stays ASCII: a Windows console may not be able to print Arabic.
"""
import atexit
import base64
import io
import json
import os
import queue
import random
import re
import secrets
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
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse, Response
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
UPSCALER = "RealESRGAN_x4plus"
NEGATIVE = ("nsfw, nude, cartoon, anime, 3d render, painting, drawing, lowres, worst quality, blurry, deformed, "
            "bad anatomy, bad hands, extra fingers, fused fingers, missing fingers, extra limbs, extra arms, text, watermark, "
            "collage, split screen, diptych, picture frame, border")
FACEID_LORA = "<lora:ip-adapter-faceid-plusv2_sd15_lora:0.6>"

SIZES = {"portrait": (512, 768), "landscape": (768, 512), "square": (640, 640)}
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
    ready = False
    error = ""
    process = None

    def start(self):
        if os.environ.get("STUDIO_NO_FORGE") != "1":
            settings = read_json(WEBUI / "config.json", {})
            settings.update(sd_model_checkpoint=CHECKPOINT, CLIP_stop_at_last_layers=1, control_net_unit_count=3)
            settings.pop("sd_checkpoint_hash", None)
            mine = DATA / "forge-config.json"  # the normal Forge page keeps its own settings
            write_json(mine, settings)
            env = dict(os.environ, SKIP_VENV="1", PYTHONIOENCODING="utf-8", TRANSFORMERS_CACHE=str(ROOT / "system" / "transformers-cache"))
            env["PATH"] = os.pathsep.join([str(ROOT / "system" / "git" / "bin"), str(ROOT / "system" / "python"),
                                           str(ROOT / "system" / "python" / "Scripts"), env["PATH"]])
            self.log = open(DATA / "forge.log", "w", encoding="utf-8")
            self.process = subprocess.Popen(
                [sys.executable, "launch.py", "--api", "--port", str(FORGE_PORT), "--ui-settings-file", str(mine)],
                cwd=WEBUI, env=env, stdout=self.log, stderr=subprocess.STDOUT)
            atexit.register(self.stop)
        threading.Thread(target=self.wait, daemon=True).start()

    def stop(self):
        if self.process and self.process.poll() is None:
            subprocess.run(["taskkill", "/PID", str(self.process.pid), "/T", "/F"], capture_output=True)

    def wait(self):
        while True:
            if self.process and self.process.poll() is not None:
                self.error = "The image engine stopped. Close the window and start Story Studio again."
                print(self.error, "Details:", DATA / "forge.log")
                return
            try:
                self.call("/sdapi/v1/scripts", timeout=5)
                time.sleep(float(os.environ.get("STUDIO_SETTLE", 10)))  # routes open slightly before their defaults exist
                self.ready = True
                print("Ready.")
                return
            except (OSError, RuntimeError, ValueError):  # it answers 404 for a moment while starting
                time.sleep(2)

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
    body = dict(prompt=prompt, negative_prompt=NEGATIVE + avoid + getattr(job, "negative", ""), steps=steps, sampler_name="DPM++ 2M", scheduler="Karras", cfg_scale=5,
                width=size[0], height=size[1], seed=seed, save_images=False)
    if units:
        body["alwayson_scripts"] = {"ControlNet": {"args": list(units)}}
    if init is not None:
        body.update(init_images=[encode(init.resize(size, Image.LANCZOS))], denoising_strength=denoise)
    result = forge.call("/sdapi/v1/txt2img" if init is None else "/sdapi/v1/img2img", body)
    job.check()
    return Image.open(io.BytesIO(base64.b64decode(result["images"][0]))).convert("RGB")


def enlarge(img, scale=2):
    result = forge.call("/sdapi/v1/extra-single-image", dict(image=encode(img), resize_mode=0, upscaling_resize=scale, upscaler_1=UPSCALER))
    return Image.open(io.BytesIO(base64.b64decode(result["image"]))).convert("RGB")


# ---------------------------------------------------------------- reading photos

class Faces:
    app = None
    lock = threading.Lock()  # the web page and the drawing thread share one detector

    def find(self, img):
        """Faces left to right, as (box, identity vector)."""
        with self.lock:
            return self.search(img)

    def count(self, img):
        """Every clearly visible face, including smaller ones that find() ignores."""
        with self.lock:
            return len(self.search(img, 0.2))

    def search(self, img, smallest=0.35):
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
        return sorted(((tuple(float(v) for v in f.bbox), f.normed_embedding) for f in found), key=lambda f: f[0][0])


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
    (r"trousers|jeans|pants|shorts|leggings", (6,)), (r"skirt", (5,)), (r"suit", (4, 6)), (r"dress|thobe|abaya|robe|gown", (4, 7)),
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
        seen = changed = 0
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
        return 1.0 if seen else None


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
        parts.append(f"(wearing {c['outfit']}:1.2)")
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


def redraw(job, img, box, size, prompt, units, seed, denoise, ellipse, avoid=""):
    """Draw one region again at the model's native size and blend it back."""
    box = [int(round(v)) for v in box]
    part = img.crop(box)
    new = draw(job, prompt, size, seed, units, part, denoise, avoid=avoid).resize(part.size, Image.LANCZOS)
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
    """(up to three face photos, full look or None, average identity or None)"""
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
    return ([photos[0][0]] + [x[0] for x in others],
            Image.open(d / "look.png").convert("RGB") if (d / "look.png").exists() else None, mean)


def likeness_of(img, refs):
    found = faces.find(img)
    if len(found) < len(refs):
        return None
    return [float(np.dot(r[2], f[1])) if r[2] is not None else 0.0 for r, f in zip(refs, found)]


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
    for x, y, w, h in boxes:
        if any(x < f[2] and x + w > f[0] and y < f[3] and y + h > f[1] for f in heads):
            continue  # a hand on the face: redrawing it would damage the face
        done += 1
        job.step(f"Correcting hand {done}")
        side = max(w, h) * 1.7
        box = fit_box(x + w / 2, y + h / 2, side, side, img)
        guide = shape.crop([int(round(v)) for v in box]).resize((512, 512), Image.BILINEAR)
        redraw(job, img, box, (512, 512), "RAW photo, close-up of a natural human hand, five fingers, correct anatomy, realistic skin, sharp focus",
               [unit("None", model("control_sd15_inpaint_depth_hand"), guide, 0.9)], seed + 40 + done, 0.55, True,
               avoid=", extra hand, six fingers, four fingers, deformed fingers")
    return done


def render(job, text, chars, size="auto", shot="auto", light="auto", seed=None, pose=None, likeness=0.8, best=True, negative=""):
    """Draw, check and repair one picture. Returns the picture and a report."""
    job.negative = f", {negative}" if negative else ""  # the user's own words, added to every pass of this picture
    seed = seed if seed is not None else random.randrange(2 ** 31)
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
        self.started = None

    def step(self, message):
        self.check()
        self.message = message

    def check(self):
        if self.cancelled:
            raise Cancelled()

    def view(self):
        return dict(id=self.id, title=self.title, state=self.state, message=self.message, result=self.result,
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
            while not forge.ready:
                if forge.error:
                    raise RuntimeError(forge.error)
                job.step("The image engine is starting")
                time.sleep(1)
            job.result = job.work(job)
            job.state, job.message = "done", "Done"
        except Cancelled:
            job.state, job.message = "cancelled", "Stopped"
        except Exception as e:
            traceback.print_exc()
            job.state, job.message = "failed", str(e)[:300] or type(e).__name__


# ---------------------------------------------------------------- web

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
access = read_json(DATA / "access.json") or dict(pin=f"{secrets.randbelow(10 ** 6):06d}", token=secrets.token_urlsafe(32))
write_json(DATA / "access.json", access)
failures = []


def check_pin(pin):
    now = time.time()
    failures[:] = [t for t in failures if now - t < 900]
    if len(failures) >= 10:
        raise HTTPException(429, "Too many wrong tries, wait 15 minutes")
    if not secrets.compare_digest(str(pin).encode(), access["pin"].encode()):
        failures.append(now)
        raise HTTPException(403, "Wrong PIN")


@app.middleware("http")
async def guard(request: Request, call_next):
    path = request.url.path
    signed_in = secrets.compare_digest(request.cookies.get("studio", "").encode(), access["token"].encode())
    if path not in ("/", "/api/login") and not signed_in:
        return JSONResponse({"detail": "PIN needed"}, 401)
    if request.method != "GET" and request.headers.get("x-studio") != "1":  # other websites cannot send this header
        return JSONResponse({"detail": "Refused"}, 403)
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


def sign_in(response):
    response.set_cookie("studio", access["token"], max_age=86400 * 180, httponly=True, samesite="lax")
    return response


@app.get("/")
def home(pin: str = ""):
    if pin:
        check_pin(pin)
        return sign_in(RedirectResponse("/"))
    return FileResponse(HERE / "index.html", headers={"Cache-Control": "no-cache"})


@app.post("/api/login")
def login(body: dict):
    check_pin(body.get("pin", ""))
    return sign_in(JSONResponse({"ok": True}))


def lan_address():
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))  # sends nothing, only picks the network card
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


@app.get("/api/phone")
def phone():
    return dict(url=f"http://{lan_address()}:{PORT}", pin=access["pin"])


@app.get("/api/phone.png")
def phone_code():
    import cv2
    code = cv2.QRCodeEncoder.create().encode(f"http://{lan_address()}:{PORT}/?pin={access['pin']}")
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
    return dict(c, face=url(d / "face.png"), look=url(d / "look.png"), more=[url(p) for p in more_photos(c)])


def story_view(s):
    d = STORIES / s["id"]
    return dict(s, scenes=[dict(x, image=url(d / f"{x['id']}.png")) for x in s["scenes"]])


def all_of(base):
    items = [read_json(p) for p in base.glob("*/info.json")]
    return sorted(items, key=lambda x: x["created"], reverse=True)


@app.get("/api/state")
def state():
    recent = [dict(x, image=url(IMAGES / x["id"] / "image.png")) for x in all_of(IMAGES)[:60]]
    return dict(ready=forge.ready, error=forge.error, characters=[char_view(c) for c in all_of(CHARS)],
                stories=[story_view(s) for s in all_of(STORIES)], images=recent, jobs=[j.view() for j in jobs.values()])


@app.get("/api/jobs")
def job_list():
    return dict(ready=forge.ready, error=forge.error, jobs=[j.view() for j in jobs.values()])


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
        for i in range(3):
            job.step(f"Face {i + 1} of 3")
            img = draw(job, f"RAW photo, head and shoulders portrait of a {person(c)}, looking at the camera, neutral expression, plain grey background, "
                            "soft studio light, realistic skin texture, sharp focus, 85mm", (512, 640), random.randrange(2 ** 31))
            buf = io.BytesIO()
            img.save(buf, "JPEG", quality=92)
            out.append("data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode())
        return out
    return add_job("Suggesting faces", work, kind="faces")


def make_look(job, c):
    d = CHARS / c["id"]
    job.step("Drawing the full look")
    photos = references(c)[0]
    for n in range(3):
        img = draw(job, f"(full body shot:1.4) of a {person(c)}, standing, facing the camera, (legs and shoes visible:1.3), head to toe, seen from a distance, "
                        f"plain white background, sharp focus {FACEID_LORA}", (512, 832), random.randrange(2 ** 31), face_units(photos, 0.5),
                   avoid=", cropped, close-up, out of frame, hat")
        if faces.count(img) == 1:
            break
    wardrobe.correct(img, c.get("outfit", ""))
    img.save(d / "look.png")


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
    c.update(id=old["id"] if old else new_id(), created=old["created"] if old else time.time())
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
                negative=str(body.get("negative", "")).strip(" ,")[:1000])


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
        write_json(IMAGES / item / "info.json", dict(id=item, created=time.time(), prompt=text, size=img.size, **report))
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
    body = dict(prompt="RAW photo, detailed skin texture, sharp focus", negative_prompt=NEGATIVE, steps=20, cfg_scale=5, sampler_name="DPM++ 2M",
                init_images=[encode(img)], save_images=False, script_name="تكبير لا محدود (Infinite Upscale)",
                script_args=[2.0, 0.2, 640, 96, UPSCALER, True])
    out = Image.open(io.BytesIO(base64.b64decode(forge.call("/sdapi/v1/img2img", body)["images"][0]))).convert("RGB")
    job.check()
    out.save(path)
    return out.size


def repair(job, path, info, what):
    """Fix only the hands or only the faces of a finished picture."""
    img = Image.open(path).convert("RGB")
    chars = [c for c in (read_json(CHARS / i / "info.json") for i in info.get("order") or []) if c]
    refs, seed = [references(c) for c in chars], random.randrange(2 ** 31)
    values = {}
    if what == "hands":
        values["hands"] = fix_hands(job, img, seed)
        if not values["hands"]:
            raise RuntimeError("I could not find a hand to correct. Use Redo instead.")
    else:
        if not chars:
            raise RuntimeError("This picture has no saved character")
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
        out.append(dict(id=new_id(), text=text or line, speech=speech, caption="", shot="auto"))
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
        opts = dict(now["options"], shot=mine.get("shot", "auto"))
        img, report = render(job, mine["text"], cast(now, mine), **opts)
        img.save(STORIES / story["id"] / f"{scene['id']}.png")
        update_scene(story["id"], scene["id"], size=img.size, **report)
        return scene["id"]
    return add_job(scene["text"][:60], work, kind="scene", story=story["id"], scene=scene["id"])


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
             options={k: v for k, v in options(body).items() if k != "shot"},
             scenes=new_scenes(lines, chars))
    write_json(STORIES / s["id"] / "info.json", s)
    for scene in s["scenes"]:
        queue_scene(s, scene)
    return story_view(s)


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
    update_scene(item, scene, **{k: str(body[k]).strip()[:1500] for k in ("text", "speech", "caption", "shot") if k in body})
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
    forge.start()
    threading.Thread(target=worker, daemon=True).start()
    local = f"http://127.0.0.1:{PORT}/?pin={access['pin']}"
    if os.environ.get("STUDIO_NO_BROWSER") != "1":
        threading.Timer(2, webbrowser.open, [local]).start()
    print("Story Studio is starting. Keep this window open while you use it.")
    print(f"On this PC: http://127.0.0.1:{PORT}")
    print(f"On your phone (same Wi-Fi): http://{lan_address()}:{PORT}   PIN: {access['pin']}")
    uvicorn.run(app, host="0.0.0.0", port=PORT, access_log=False, log_level="warning")


if __name__ == "__main__":
    main()
