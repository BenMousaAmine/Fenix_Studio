import argparse
import json
from pathlib import Path

import cv2

MODEL = Path(__file__).resolve().parent / "models" / "face_detection_yunet_2023mar.onnx"
SCALE = 4


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("--out", required=True)
    ap.add_argument("--fps", type=float, default=5)
    args = ap.parse_args()
    cap = cv2.VideoCapture(args.src)
    fps, n = cap.get(cv2.CAP_PROP_FPS), int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
    width, height = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    det = cv2.FaceDetectorYN.create(str(MODEL), "", (width // SCALE, height // SCALE), 0.6)
    step = max(1, round(fps / args.fps))
    samples: list[list[float | int | None]] = []
    found = 0
    for f in range(n):
        if not cap.grab():
            break
        if f % step:
            continue
        ok, frame = cap.retrieve()
        if not ok:
            break
        _, faces = det.detect(cv2.resize(frame, (width // SCALE, height // SCALE)))
        t = round(f / fps, 3)
        if faces is None or not len(faces):
            samples.append([t, None])
            continue
        best = max(faces, key=lambda r: r[2] * r[3])
        x, y, w, h = best[:4] * SCALE
        eyes = (best[5] + best[7]) / 2 * SCALE
        mouth = (best[11] + best[13]) / 2 * SCALE
        top, bottom = y - 0.35 * h, y + h * 1.12
        left, right = x - 0.08 * w, x + w * 1.08
        samples.append([t, round(max(0, top)), round(min(height, bottom)), round(max(0, left)), round(min(width, right)), round(eyes), round(mouth)])
        found += 1
    Path(args.out).write_text(json.dumps({"fps": args.fps, "w": width, "h": height, "samples": samples}))
    print(json.dumps({"samples": len(samples), "found": found}))


if __name__ == "__main__":
    main()
