import argparse
import json
import math
import wave
from pathlib import Path

import cv2
import numpy as np

from colour import frames_at, hue, nearest_box, skin_of, to_lab

FACE_WIDTH = 0.15
HALF_VIEW = math.radians(24)
STEP = 0.02


def picture(master, track, duration):
    times = np.linspace(0.3, max(0.4, duration - 0.3), 9)
    blown, crushed, skins, gaps, sharp = [], [], [], [], []
    for time, frame in frames_at(master, times).items():
        peak = frame[::3, ::3].max(axis=2)
        blown.append(float((peak >= 0.985).mean()))
        crushed.append(float((peak <= 0.03).mean()))
        box = nearest_box(track, time)
        if box is None:
            continue
        skin = skin_of(frame, box)
        if skin is not None:
            lab = to_lab(skin[None])[0]
            skins.append([float(lab[0]), hue(lab), float(np.hypot(lab[1], lab[2]))])
            outside = cv2.resize(frame, (90, 160), interpolation=cv2.INTER_AREA)
            sx, sy = 90 / frame.shape[1], 160 / frame.shape[0]
            keep = np.ones((160, 90), bool)
            keep[int(box[0] * sy) : int(box[1] * sy), int(box[2] * sx) : int(box[3] * sx)] = False
            if keep.sum() > 200:
                gaps.append(float(np.median(to_lab(outside[keep])[:, 0]) - lab[0]))
        top, bottom, left, right = (int(v) for v in box[:4])
        grey = cv2.cvtColor((frame[top:bottom, left:right] * 255).astype(np.uint8), cv2.COLOR_RGB2GRAY)
        if grey.size > 1000:
            grey = cv2.resize(grey, (300, round(300 * grey.shape[0] / grey.shape[1])), interpolation=cv2.INTER_AREA)
            sharp.append(float(cv2.Laplacian(grey, cv2.CV_64F).var()))
    middle = lambda values: float(np.median(values)) if values else None
    return {
        "blown": middle(blown),
        "crushed": middle(crushed),
        "skin_light": middle([s[0] for s in skins]),
        "skin_hue": middle([s[1] for s in skins]),
        "skin_drift": float(np.percentile([s[0] for s in skins], 90) - np.percentile([s[0] for s in skins], 10)) if len(skins) > 3 else None,
        "backdrop": middle(gaps),
        "sharpness": middle(sharp),
        "softest": float(np.percentile(sharp, 10)) if sharp else None,
    }


def face(track):
    rows = [row[1:] for row in track["samples"] if len(row) == 7]
    if not rows:
        return {"found": 0.0}
    w, h = track["w"], track["h"]
    table = np.array(rows, np.float64)
    top, bottom, left, right, eyes = (np.median(table[:, k]) for k in range(5))
    spread = max(0.02, (right - left) / w)
    return {
        "found": len(rows) / len(track["samples"]),
        "share": (bottom - top) / h,
        "headroom": top / h,
        "eyes": eyes / h,
        "chin": bottom / h,
        "aside": (left + right) / 2 / w,
        "distance": FACE_WIDTH / (2 * math.tan(HALF_VIEW) * spread),
    }


def sound(path):
    with wave.open(str(path)) as handle:
        rate = handle.getframerate()
        x = np.frombuffer(handle.readframes(handle.getnframes()), np.int16).astype(np.float64) / 32768
    size = int(STEP * rate)
    blocks = x[: len(x) // size * size].reshape(-1, size)
    level = 20 * np.log10(np.sqrt((blocks**2).mean(axis=1)) + 1e-7)
    floor, voice = float(np.percentile(level, 5)), float(np.percentile(level, 85))
    falls = []
    for i in range(5, len(level) - 30):
        if level[i - 3 : i + 1].mean() > voice - 6 and level[i + 1] < level[i] and level[i + 1 : i + 30].min() < voice - 24:
            below = int(np.argmax(level[i + 1 :] < voice - 24)) + 1
            if level[i + 1 : i + 1 + below].max() <= level[i]:
                falls.append(below * STEP)
    return {
        "floor": floor,
        "voice": voice,
        "gap": voice - floor,
        "tail": float(np.median(falls)) if len(falls) >= 3 else None,
        "clipped": int((np.abs(x) >= 0.999).sum()),
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("master")
    ap.add_argument("--face", required=True)
    ap.add_argument("--speech", required=True)
    ap.add_argument("--duration", type=float, required=True)
    args = ap.parse_args()
    track = json.loads(Path(args.face).read_text())
    print(json.dumps({"face": face(track), "picture": picture(args.master, track, args.duration), "sound": sound(args.speech)}))


if __name__ == "__main__":
    main()
