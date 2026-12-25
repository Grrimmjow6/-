"""Runs on Modal. `download` fills the volume with the models once (CPU only).
`render` makes a batch of clips with LTX-2.3 on one GPU, reading SPEC from the environment:
{"clips": [{"id", "prompt", "seconds", "width", "height", "image": url | null, "upload": url}]}
Every line that starts with @ is a JSON event for the site."""
import gc
import json
import os
import struct
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor

MODELS = "/models"
CHECKPOINT = "ltx-2.3-22b-distilled-1.1.safetensors"
UPSCALER = "ltx-2.3-spatial-upscaler-x2-1.1.safetensors"
LTX = ("Lightricks/LTX-2.3", "c1521179de480464f366a98a9d9b2acc4cc097b9")
GEMMA = ("google/gemma-3-12b-it-qat-q4_0-unquantized", "68f7ee4fbd59087436ada77ed2d62f373fdd4482")
READY = f"{MODELS}/ready"
started = time.time()


def event(**data):
    print("@" + json.dumps({"t": round(time.time() - started, 1), **data}), flush=True)


def download():
    from huggingface_hub import hf_hub_download, snapshot_download

    token = os.environ["HF_TOKEN"]
    # The gated one first: a missing licence approval then shows at once.
    snapshot_download(GEMMA[0], revision=GEMMA[1], local_dir=f"{MODELS}/gemma", token=token,
                      allow_patterns=["*.json", "*.safetensors", "*.model", "*.jinja"])
    event(got="gemma")
    for name in (UPSCALER, CHECKPOINT):
        hf_hub_download(LTX[0], name, revision=LTX[1], local_dir=f"{MODELS}/ltx", token=token)
        event(got=name)
    with open(READY, "w") as f:
        f.write(LTX[1])
    event(ready=True)


def fast_loader():
    """Read weights with many parallel reads straight to the GPU: the volume is a network disk."""
    import torch
    from ltx_core.loader.primitives import StateDict
    from ltx_core.loader.sft_loader import SafetensorsStateDictLoader

    types = {"F64": torch.float64, "F32": torch.float32, "F16": torch.float16, "BF16": torch.bfloat16,
             "I64": torch.int64, "I32": torch.int32, "I16": torch.int16, "I8": torch.int8, "U8": torch.uint8, "BOOL": torch.bool}

    def load(self, path, sd_ops, device=None):
        device = device or torch.device("cpu")
        sd = {}
        with ThreadPoolExecutor(16) as pool:
            for file in path if isinstance(path, (list, tuple)) else [path]:
                fd = os.open(file, os.O_RDONLY)
                size = struct.unpack("<Q", os.pread(fd, 8, 0))[0]
                header = json.loads(os.pread(fd, size, 8))

                def read(item, fd=fd, base=8 + size):
                    name, meta = item
                    start, end = meta["data_offsets"]
                    data = bytearray(end - start)
                    view, at = memoryview(data), 0
                    while at < len(data):
                        n = os.preadv(fd, [view[at:at + (64 << 20)]], base + start + at)
                        if not n:
                            raise EOFError(file)
                        at += n
                    tensor = torch.frombuffer(data, dtype=types[meta["dtype"]]).reshape(meta["shape"])
                    return name, tensor.to(device)

                wanted = [(n, m) for n, m in header.items()
                          if n != "__metadata__" and (sd_ops is None or sd_ops.apply_to_key(n) is not None)]
                for name, tensor in pool.map(read, wanted):
                    key = name if sd_ops is None else sd_ops.apply_to_key(name)
                    for k, v in ((key, tensor),) if sd_ops is None else sd_ops.apply_to_key_value(key, tensor):
                        sd[k] = v
                os.close(fd)
        return StateDict(sd=sd, device=device, size=sum(v.nbytes for v in sd.values()), dtype={v.dtype for v in sd.values()})

    SafetensorsStateDictLoader.load = load


def render():
    clips = json.loads(os.environ["SPEC"])["clips"]
    if not os.path.exists(READY):
        raise SystemExit("models are not downloaded yet")
    import torch
    from ltx_core.model.video_vae import TilingConfig, get_video_chunks_number
    from ltx_pipelines import distilled
    from ltx_pipelines.utils.args import ImageConditioningInput
    from ltx_pipelines.utils.media_io import encode_video

    torch.set_grad_enabled(False)
    fast_loader()
    event(step="start", gpu=torch.cuda.get_device_name())
    pipeline = distilled.DistilledPipeline(
        distilled_checkpoint_path=f"{MODELS}/ltx/{CHECKPOINT}",
        spatial_upsampler_path=f"{MODELS}/ltx/{UPSCALER}",
        gemma_root=f"{MODELS}/gemma", loras=[],
    )
    ledger = pipeline.model_ledger

    # Both big models do not fit together: read every prompt first, then let the text model go.
    encode = distilled.encode_prompts
    encoder, processor = ledger.text_encoder(), ledger.gemma_embeddings_processor()
    event(step="text model loaded")
    ledger.text_encoder, ledger.gemma_embeddings_processor = lambda: encoder, lambda: processor
    texts = {c["prompt"]: encode([c["prompt"]], ledger) for c in clips}
    del encoder, processor, ledger.text_encoder, ledger.gemma_embeddings_processor
    gc.collect()
    torch.cuda.empty_cache()
    distilled.encode_prompts = lambda prompts, *_, **__: texts[prompts[0]]

    parts = {}
    for name in ("transformer", "video_encoder", "spatial_upsampler", "video_decoder", "audio_decoder", "vocoder"):
        parts[name] = getattr(ledger, name)()
        setattr(ledger, name, lambda name=name: parts[name])
    event(step="video model loaded", gb=round(torch.cuda.memory_allocated() / 2**30, 1))

    for n, clip in enumerate(clips):
        begin = time.time()
        try:
            images = []
            if clip.get("image"):
                urllib.request.urlretrieve(clip["image"], f"/tmp/{n}.img")
                images = [ImageConditioningInput(path=f"/tmp/{n}.img", frame_idx=0, strength=1.0)]
            frames = -(-int(clip["seconds"] * 24) // 8) * 8 + 1
            tiling = TilingConfig.default()
            video, audio = pipeline(
                prompt=clip["prompt"], seed=clip.get("seed", 42), height=clip["height"], width=clip["width"],
                num_frames=frames, frame_rate=24.0, images=images, tiling_config=tiling,
            )
            encode_video(video=video, fps=24, audio=audio, output_path=f"/tmp/{n}.mp4",
                         video_chunks_number=get_video_chunks_number(frames, tiling))
            with open(f"/tmp/{n}.mp4", "rb") as f:
                request = urllib.request.Request(clip["upload"], data=f.read(), method="PUT", headers={"Content-Type": "video/mp4"})
            urllib.request.urlopen(request, timeout=120).read()
            event(done=clip["id"], took=round(time.time() - begin, 1), peak=round(torch.cuda.max_memory_allocated() / 2**30, 1))
        except Exception as err:  # one bad scene must not cost the others
            event(failed=clip["id"], error=f"{type(err).__name__}: {err}"[:300])
            gc.collect()
            torch.cuda.empty_cache()
    event(finished=True)


{"download": download, "render": render}[sys.argv[1]]()
