import argparse
from pathlib import Path

import numpy as np

M_2020_709 = np.array([[1.660491, -0.587641, -0.072850], [-0.124550, 1.132900, -0.008349], [-0.018151, -0.100579, 1.118730]])
SIZE = 65


def tonemap(rgb: np.ndarray) -> np.ndarray:
    y = rgb @ np.array([0.2126, 0.7152, 0.0722])
    k = 0.8
    yt = np.where(y <= k, y, k + (1 - k) * (1 - np.exp(-(y - k) / (1 - k))))
    scale = np.where(y > 1e-6, yt / np.maximum(y, 1e-6), 1.0)
    return np.clip(rgb * scale[..., None], 0, 1)


def to_sdr(rgb: np.ndarray, transfer: str) -> np.ndarray:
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
    linear = (nits / 203.0) @ M_2020_709.T
    return np.power(tonemap(linear), 1 / 2.4)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("transfer", choices=["arib-std-b67", "smpte2084"])
    ap.add_argument("out")
    args = ap.parse_args()
    g = np.linspace(0, 1, SIZE)
    b, gg, r = np.meshgrid(g, g, g, indexing="ij")
    rgb = np.stack([r, gg, b], -1).reshape(-1, 3)
    out = np.clip(to_sdr(rgb, args.transfer), 0, 1)
    with open(Path(args.out), "w", encoding="utf-8") as f:
        f.write(f"TITLE \"fenix hdr to sdr\"\nLUT_3D_SIZE {SIZE}\nDOMAIN_MIN 0 0 0\nDOMAIN_MAX 1 1 1\n")
        np.savetxt(f, out, fmt="%.6f")


if __name__ == "__main__":
    main()
