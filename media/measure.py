import json
import sys
from pathlib import Path

import cv2
import numpy as np

MODEL = Path(__file__).resolve().parent / "models" / "face_detection_yunet_2023mar.onnx"
SHRINK = 4
CONTENT = 26
ROW_FILLED = 0.012
INK = 60
BLURRED = 0.15
CAP = 0.715
SOFT = 1.5
XHEIGHT = 0.52
DESCENT = 0.20
TALL = set("bdfhkltijABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ÀÈÉÌÒÙ%€$#@&?!/()[]|")
DEEP = set("gjpqyQ,;()[]|")


def content(image):
    small = cv2.resize(image, (image.shape[1] // SHRINK, image.shape[0] // SHRINK), interpolation=cv2.INTER_AREA)
    lab = cv2.cvtColor(small, cv2.COLOR_BGR2LAB).astype(np.int16)
    strip = max(2, small.shape[1] // 14)
    left = np.median(lab[:, :strip], axis=1)
    right = np.median(lab[:, -strip:], axis=1)
    ramp = np.linspace(0, 1, small.shape[1])[None, :, None]
    ground = left[:, None, :] * (1 - ramp) + right[:, None, :] * ramp
    far = np.abs(lab - ground).max(axis=2) > CONTENT
    return cv2.morphologyEx(far.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))


def longest_gap(filled):
    best = run = 0
    for value in filled:
        run = 0 if value else run + 1
        best = max(best, run)
    return best


def composition(image, safe, around):
    whole = content(image)
    mask = whole.copy()
    for area in around:
        mask[round(area["top"] / SHRINK) : round(area["bottom"] / SHRINK), round(area["left"] / SHRINK) : round(area["right"] / SHRINK)] = 0
    height, width = mask.shape
    top, bottom, left, right = (round(safe[key] / SHRINK) for key in ("top", "bottom", "left", "right"))
    rows = whole.mean(axis=1) > ROW_FILLED
    for area in around:
        rows[round(area["top"] / SHRINK) : round(area["bottom"] / SHRINK)] = True
    inside = mask[top:bottom, left:right]
    ys, xs = np.nonzero(inside)
    if len(ys) == 0:
        return {"box": None, "height": 0, "width": 0, "empty": 1, "emptySafe": round((bottom - top) / height, 3), "offset": None, "cover": 0}
    all_ys, all_xs = np.nonzero(mask)
    centre = (float(all_xs.mean()) / width, float(all_ys.mean()) / height)
    middle = np.array([(left + right) / 2 / width, (top + bottom) / 2 / height])
    frame = np.array([0.5, 0.5])
    along = float(np.clip(np.dot(np.array(centre) - middle, frame - middle) / max(1e-9, float(np.dot(frame - middle, frame - middle))), 0, 1))
    nearest = middle + along * (frame - middle)
    return {
        "box": [int(all_xs.min()) * SHRINK, int(all_ys.min()) * SHRINK, (int(all_xs.max()) + 1) * SHRINK, (int(all_ys.max()) + 1) * SHRINK],
        "height": round((int(ys.max()) - int(ys.min()) + 1) / (bottom - top), 3),
        "width": round((int(xs.max()) - int(xs.min()) + 1) / (right - left), 3),
        "empty": round(longest_gap(rows) / height, 3),
        "emptySafe": round(longest_gap(rows[top:bottom]) / height, 3),
        "offset": round(float(max(abs(centre[0] - nearest[0]), abs(centre[1] - nearest[1]))), 3),
        "cover": round(float(whole.mean()), 3),
    }


def text_size(image, box, text):
    x0, y0, x1, y1 = (max(0, round(value)) for value in box)
    crop = image[y0:y1, x0:x1]
    if crop.size == 0 or crop.shape[0] < 6 or crop.shape[1] < 6:
        return None
    lab = cv2.cvtColor(crop, cv2.COLOR_BGR2LAB).astype(np.int16)
    edge = np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    ground = np.median(edge, axis=0)
    side = min(crop.shape[1] // 6, round(crop.shape[0] * 0.4))
    away = np.abs(lab[:, side : crop.shape[1] - side] - ground).max(axis=2)
    calm = cv2.GaussianBlur(away.astype(np.float32), (0, 0), 1.2)
    if max(np.abs(np.diff(calm, axis=axis)).max() for axis in (0, 1)) < BLURRED * calm.max():
        return None
    ink = away > INK
    rows = ink.sum(axis=1) >= 2
    spans = []
    start = None
    for y, value in enumerate(list(rows) + [False]):
        if value and start is None:
            start = y
        if not value and start is not None:
            spans.append([start, y])
            start = None
    if not spans:
        return None
    tallest = max(end - begin for begin, end in spans)
    lines = [spans[0]]
    for begin, end in spans[1:]:
        if begin - lines[-1][1] <= 0.3 * tallest:
            lines[-1][1] = end
        else:
            lines.append([begin, end])
    runs = [end - begin for begin, end in lines if end - begin >= 5]
    if not runs:
        return None
    hsv = cv2.cvtColor(crop[:, side : crop.shape[1] - side], cv2.COLOR_BGR2HSV)
    vivid = ink & (hsv[:, :, 1] > 110) & (hsv[:, :, 2] > 90)
    hue = int(np.bincount((hsv[:, :, 0][vivid] // 15).astype(np.int64), minlength=12)[:12].argmax()) if vivid.sum() > 0.3 * ink.sum() else None
    letters = [char for char in text if not char.isspace()]
    deep = DESCENT if any(char in DEEP for char in letters) else 0
    top = CAP if any(char in TALL for char in letters) else XHEIGHT
    if len(runs) == 1:
        return {"size": round(max(1.0, runs[0] - SOFT) / (top + deep), 1), "lines": 1, "hue": hue}
    plain = min(run for run in runs if run >= 0.75 * max(runs))
    return {"size": round(max(1.0, plain - SOFT) / top, 1), "lines": len(runs), "hue": hue}


def face(image, detector):
    height, width = image.shape[:2]
    detector.setInputSize((width // SHRINK, height // SHRINK))
    _, faces = detector.detect(cv2.resize(image, (width // SHRINK, height // SHRINK)))
    if faces is None or not len(faces):
        return None
    best = max(faces, key=lambda row: row[2] * row[3])
    y, tall = best[1] * SHRINK, best[3] * SHRINK
    eyes = (best[5] + best[7]) / 2 * SHRINK
    return {"share": round(float(tall * 1.47 / height), 3), "eyes": round(float(eyes / height), 3)}


def main():
    job = json.loads(Path(sys.argv[1]).read_text())
    detector = cv2.FaceDetectorYN.create(str(MODEL), "", (270, 480), 0.6) if any(frame.get("face") for frame in job["frames"]) else None
    out = []
    for frame in job["frames"]:
        image = cv2.imread(frame["file"])
        if image is None:
            sys.exit(f"cannot read {frame['file']}")
        out.append(
            {
                "composition": composition(image, job["safe"], frame.get("around", [])) if frame.get("composition") else None,
                "texts": [text_size(image, item["box"], item["text"]) for item in frame.get("texts", [])],
                "face": face(image, detector) if frame.get("face") else None,
            }
        )
        out[-1]["hues"] = sorted({item["hue"] for item in out[-1]["texts"] if item and item["hue"] is not None})
    print(json.dumps(out))


if __name__ == "__main__":
    main()
