"""Copy product images into the edit, blurring any face. Usage: python3 -I blur_images.py <src dir> <out dir> <yunet.onnx>"""
import os, sys, cv2, numpy as np
src, out, model = sys.argv[1:4]
for fn in sorted(os.listdir(src)):
    im = cv2.imread(os.path.join(src, fn))
    if im is None: continue
    s = 1600 / max(im.shape[:2]); im = cv2.resize(im, None, fx=s, fy=s, interpolation=cv2.INTER_AREA)
    h, w = im.shape[:2]
    d = cv2.FaceDetectorYN.create(model, "", (w, h), 0.5)
    _, faces = d.detect(im); n = 0
    for f in (faces if faces is not None else []):
        x, y, bw, bh = f[:4]; n += 1
        m = np.zeros((h, w), np.uint8)
        cv2.ellipse(m, (int(x + bw/2), int(y + bh/2)), (int(bw*0.85), int(bh*0.95)), 0, 0, 360, 255, -1)
        k = int(max(bw, bh) // 2) | 1
        b = cv2.GaussianBlur(cv2.GaussianBlur(im, (int(k), int(k)), 0), (int(k), int(k)), 0)
        mm = cv2.GaussianBlur(m, (31, 31), 0).astype(np.float32)[..., None] / 255
        im = (b * mm + im * (1 - mm)).astype(np.uint8)
    cv2.imwrite(os.path.join(out, os.path.splitext(fn)[0] + ".jpg"), im, [cv2.IMWRITE_JPEG_QUALITY, 92])
    print(fn, "faces", n)
