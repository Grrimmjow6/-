"""Cut, crop and face-blur the TikTok clips for the edit.

Usage: python3 -I blur_clips.py <assets/tiktok dir> <out dir> <yunet.onnx>
Faces are found with OpenCV YuNet on every frame; each box is held for a few
frames and padded so a missed detection does not leave a face visible.
"""
import os, subprocess, sys
import cv2
import numpy as np

SRC, OUT, MODEL = sys.argv[1:4]

# name: (file, start, duration, crop (x,y,w,h) or None, blur)
CLIPS = {
    "noha":      ("dont-marry-nurse-noha.mp4", 4.0, 8.0, None, True),  # caption sits at top
    "drama":     ("drama-blinx.mp4", 11.0, 10.0, None, False),
    "dance":     ("dance-ymorii.mp4", 0.0, 9.2, None, True),
    "honored":   ("honored-nurse-hafr.mp4", 0.0, 12.0, (0, 340, 576, 330), True),
    "scrubtrend":("scrub-poccrates.mp4", 1.0, 8.2, None, True),
    "scrubad":   ("scrub-ad-la2s3.mp4", 0.0, 9.6, None, True),
}

HOLD = 10      # frames a box survives after its last detection
MIN_Y = {"noha": 0.30}  # ignore "faces" above this fraction of the height (caption text)
PAD = 0.55     # extra size around each face box


def process(name, spec):
    fn, ss, dur, crop, blur = spec
    tmp = os.path.join(OUT, f"_{name}.mp4")
    vf = []
    if crop:
        vf.append("crop=%d:%d:%d:%d" % (crop[2], crop[3], crop[0], crop[1]))
    vf.append("fps=30")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(ss), "-t", str(dur),
                    "-i", os.path.join(SRC, fn), "-an", "-vf", ",".join(vf),
                    "-c:v", "libx264", "-crf", "16", "-preset", "fast", tmp], check=True)
    out = os.path.join(OUT, f"{name}.mp4")
    if not blur:
        os.replace(tmp, out)
        return
    cap = cv2.VideoCapture(tmp)
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)); h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    det = cv2.FaceDetectorYN.create(MODEL, "", (w, h), 0.45, 0.3, 50)
    # second pass at 2x helps small faces
    det2 = cv2.FaceDetectorYN.create(MODEL, "", (w * 2, h * 2), 0.5, 0.3, 50)
    wr = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24",
                           "-s", f"{w}x{h}", "-r", "30", "-i", "-", "-c:v", "libx264", "-crf", "18",
                           "-preset", "fast", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
    tracks = []  # [x,y,w,h,ttl]
    nfaces = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        boxes = []
        _, f1 = det.detect(frame)
        if f1 is not None:
            boxes += [b[:4] for b in f1]
        _, f2 = det2.detect(cv2.resize(frame, (w * 2, h * 2)))
        if f2 is not None:
            boxes += [b[:4] / 2 for b in f2]
        my = MIN_Y.get(name, 0) * h
        boxes = [b for b in boxes if b[1] + b[3] / 2 > my]
        nfaces += len(boxes)
        for t in tracks:
            t[4] -= 1
        for b in boxes:
            tracks.append([*b, HOLD])
        tracks = [t for t in tracks if t[4] > 0]
        mask = np.zeros((h, w), np.uint8)
        for x, y, bw, bh, _ in tracks:
            cx, cy = x + bw / 2, y + bh / 2
            ax, ay = bw * (1 + PAD) / 2, bh * (1 + PAD) / 2 * 1.15
            cv2.ellipse(mask, (int(cx), int(cy)), (int(ax), int(ay)), 0, 0, 360, 255, -1)
        if mask.any():
            k = max(31, (min(w, h) // 8) | 1)
            blurred = cv2.GaussianBlur(frame, (k, k), 0)
            blurred = cv2.GaussianBlur(blurred, (k, k), 0)
            m = cv2.GaussianBlur(mask, (21, 21), 0).astype(np.float32)[..., None] / 255
            frame = (blurred * m + frame * (1 - m)).astype(np.uint8)
        wr.stdin.write(frame.tobytes())
    wr.stdin.close(); wr.wait(); cap.release(); os.remove(tmp)
    print(name, "face detections:", nfaces)


os.makedirs(OUT, exist_ok=True)
for n, s in CLIPS.items():
    if len(sys.argv) > 4 and n not in sys.argv[4:]:
        continue
    process(n, s)
