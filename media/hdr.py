import argparse
import subprocess
import sys
from pathlib import Path

import numpy as np

M_2020_709 = np.array([[1.660491, -0.587641, -0.072850], [-0.124550, 1.132900, -0.008349], [-0.018151, -0.100579, 1.118730]])
SIZE = 65


KNEE = 0.5
TOP = 0.965
FRAMES = 5


def tonemap(rgb: np.ndarray, white: float) -> np.ndarray:
    peak = np.maximum(rgb.max(axis=-1, keepdims=True), 1e-6)
    slope = (white - KNEE) / (TOP - KNEE)
    reach = np.maximum((peak - KNEE) / (white - KNEE), 0)
    rolled = KNEE + (TOP - KNEE) * np.minimum(reach * slope / (1 + reach * (slope - 1)), 1 + (1 - TOP) * 0.9)
    return np.clip(rgb * np.where(peak > KNEE, rolled / peak, 1), 0, 1)


def to_linear(rgb: np.ndarray, transfer: str) -> np.ndarray:
    e = np.clip(rgb, 0, 1)
    if transfer == "arib-std-b67":
        a, b, c = 0.17883277, 0.28466892, 0.55991073
        scene = np.where(e <= 0.5, e * e / 3, (np.exp((e - c) / a) + b) / 12)
        ys = scene @ np.array([0.2627, 0.6780, 0.0593])
        nits = 1000.0 * np.power(np.maximum(ys, 1e-9), 0.2)[..., None] * scene
    elif transfer == "smpte2084":
        m1, m2, c1, c2, c3 = 0.1593017578125, 78.84375, 0.8359375, 18.8515625, 18.6875
        p = np.power(e, 1 / m2)
        nits = 10000.0 * np.power(np.maximum(p - c1, 0) / (c2 - c3 * p), 1 / m1)
    else:
        raise SystemExit(f"unknown HDR transfer: {transfer}")
    return np.maximum((nits / 203.0) @ M_2020_709.T, 0)


def brightest(source: str, transfer: str) -> float:
    length = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", source], capture_output=True, text=True, check=True).stdout)
    peaks = []
    for share in np.linspace(0.05, 0.95, FRAMES):
        raw = subprocess.run(
            ["ffmpeg", "-v", "error", *(["-hwaccel", "videotoolbox"] if sys.platform == "darwin" else []), "-ss", f"{length * share:.2f}", "-i", source, "-frames:v", "1", "-vf", "scale=180:320:in_color_matrix=bt2020:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-"],
            capture_output=True, check=True,
        ).stdout
        if raw:
            peaks.append(to_linear(np.frombuffer(raw, np.uint16).reshape(-1, 3) / 65535, transfer).max(axis=1))
    return float(np.clip(np.percentile(np.concatenate(peaks), 99.6), 1.05, 12)) if peaks else 4.0


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("transfer", choices=["arib-std-b67", "smpte2084"])
    ap.add_argument("out")
    ap.add_argument("source")
    args = ap.parse_args()
    g = np.linspace(0, 1, SIZE)
    b, gg, r = np.meshgrid(g, g, g, indexing="ij")
    rgb = np.stack([r, gg, b], -1).reshape(-1, 3)
    white = brightest(args.source, args.transfer)
    out = np.power(tonemap(to_linear(rgb, args.transfer), white), 1 / 2.4)
    with open(Path(args.out), "w", encoding="utf-8") as f:
        f.write(f"TITLE \"fenix hdr to sdr\"\nLUT_3D_SIZE {SIZE}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n")
        np.savetxt(f, out, fmt="%.6f")


if __name__ == "__main__":
    main()
