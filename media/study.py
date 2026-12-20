import argparse
import json
from pathlib import Path

import cv2
import numpy as np

MODEL = Path(__file__).resolve().parent / "models" / "face_detection_yunet_2023mar.onnx"
SMALL = (90, 160)
CUT = 0.42
MIN_SHOT = 0.2
PALETTE = 6
SHEET_COLUMNS = 6
SHEET_WIDTH = 240
MAX_FRAMES = 30


def histogram(frame: np.ndarray) -> np.ndarray:
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    hist = cv2.calcHist([hsv], [0, 1, 2], None, [16, 8, 8], [0, 180, 0, 256, 0, 256])
    return cv2.normalize(hist, hist).flatten()


def to_hex(bgr: np.ndarray) -> str:
    b, g, r = (int(round(v)) for v in bgr)
    return f"#{r:02X}{g:02X}{b:02X}"


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    out = Path(args.out)
    (out / "frames").mkdir(parents=True, exist_ok=True)
    cap = cv2.VideoCapture(args.src)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    det = cv2.FaceDetectorYN.create(str(MODEL), "", (width // 4, height // 4), 0.6)
    face_step = max(1, round(fps / 5))
    colour_step = max(1, round(fps / 2))
    cuts: list[float] = []
    motion: list[float] = []
    bright: list[float] = []
    saturation: list[float] = []
    pixels: list[np.ndarray] = []
    faces: list[float] = []
    previous_hist = None
    previous_gray = None
    last_cut = 0.0
    index = 0
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        t = index / fps
        small = cv2.resize(frame, SMALL, interpolation=cv2.INTER_AREA)
        hist = histogram(small)
        gray = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY).astype(np.float32)
        if previous_hist is not None and previous_gray is not None:
            distance = cv2.compareHist(previous_hist, hist, cv2.HISTCMP_BHATTACHARYYA)
            diff = float(np.mean(np.abs(gray - previous_gray)) / 255)
            motion.append(diff)
            if distance > CUT and t - last_cut >= MIN_SHOT:
                cuts.append(round(t, 3))
                last_cut = t
        previous_hist, previous_gray = hist, gray
        if index % colour_step == 0:
            hsv = cv2.cvtColor(small, cv2.COLOR_BGR2HSV)
            bright.append(float(hsv[..., 2].mean() / 255))
            saturation.append(float(hsv[..., 1].mean() / 255))
            pixels.append(small.reshape(-1, 3)[::7])
        if index % face_step == 0:
            _, found = det.detect(cv2.resize(frame, (width // 4, height // 4)))
            faces.append(0.0 if found is None or not len(found) else float(max(f[3] for f in found) * 4 / height))
        index += 1
    duration = index / fps
    bounds = [0.0, *cuts, round(duration, 3)]
    shots = [{"start": a, "end": b} for a, b in zip(bounds, bounds[1:]) if b > a]
    lengths = [s["end"] - s["start"] for s in shots]
    palette = []
    if pixels:
        data = np.concatenate(pixels).astype(np.float32)
        criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 0.5)
        cv2.setRNGSeed(7)
        _, labels, centers = cv2.kmeans(data, PALETTE, None, criteria, 3, cv2.KMEANS_PP_CENTERS)
        counts = np.bincount(labels.flatten(), minlength=PALETTE)
        order = np.argsort(-counts)
        palette = [{"hex": to_hex(centers[i]), "share": round(float(counts[i] / counts.sum()), 3)} for i in order]
    picks = shots if len(shots) <= MAX_FRAMES else [shots[round(i * (len(shots) - 1) / (MAX_FRAMES - 1))] for i in range(MAX_FRAMES)]
    tiles = []
    for k, shot in enumerate(picks):
        cap.set(cv2.CAP_PROP_POS_MSEC, (shot["start"] + shot["end"]) / 2 * 1000)
        ok, frame = cap.read()
        if not ok:
            continue
        tile = cv2.resize(frame, (SHEET_WIDTH, round(SHEET_WIDTH * height / width)), interpolation=cv2.INTER_AREA)
        cv2.imwrite(str(out / "frames" / f"shot-{k:02d}.jpg"), tile, [cv2.IMWRITE_JPEG_QUALITY, 85])
        label = f"{k + 1}  {shot['start']:.1f}s"
        cv2.rectangle(tile, (0, 0), (SHEET_WIDTH, 30), (0, 0, 0), -1)
        cv2.putText(tile, label, (8, 21), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 1, cv2.LINE_AA)
        tiles.append(tile)
    if tiles:
        rows = []
        blank = np.zeros_like(tiles[0])
        for r in range(0, len(tiles), SHEET_COLUMNS):
            row = tiles[r : r + SHEET_COLUMNS]
            row += [blank] * (SHEET_COLUMNS - len(row))
            rows.append(cv2.hconcat(row))
        cv2.imwrite(str(out / "sheet.jpg"), cv2.vconcat(rows), [cv2.IMWRITE_JPEG_QUALITY, 82])
    with_face = [f for f in faces if f > 0]
    result = {
        "duration": round(duration, 3),
        "fps": round(fps, 3),
        "width": width,
        "height": height,
        "cuts": cuts,
        "shots": shots,
        "shot": {
            "count": len(shots),
            "average": round(float(np.mean(lengths)), 3) if lengths else 0,
            "median": round(float(np.median(lengths)), 3) if lengths else 0,
            "shortest": round(float(min(lengths)), 3) if lengths else 0,
            "longest": round(float(max(lengths)), 3) if lengths else 0,
            "first_cut": cuts[0] if cuts else None,
        },
        "palette": palette,
        "brightness": round(float(np.mean(bright)), 3) if bright else 0,
        "saturation": round(float(np.mean(saturation)), 3) if saturation else 0,
        "motion": round(float(np.mean(motion)), 4) if motion else 0,
        "face": {"present": round(len(with_face) / len(faces), 3) if faces else 0, "size": round(float(np.mean(with_face)), 3) if with_face else 0},
        "sheet_frames": len(tiles),
    }
    (out / "visual.json").write_text(json.dumps(result, indent=1))
    print(json.dumps(result["shot"]))


if __name__ == "__main__":
    main()
