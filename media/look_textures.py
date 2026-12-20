import sys
from pathlib import Path

import cv2
import numpy as np

SIZE = 512


def smooth(noise, sigma):
    tiled = np.tile(noise, (3, 3))
    return cv2.GaussianBlur(tiled, (0, 0), sigma)[SIZE : 2 * SIZE, SIZE : 2 * SIZE]


def normal(field):
    return (field - field.mean()) / field.std()


def film(rng):
    return 128 + 26 * normal(smooth(rng.standard_normal((SIZE, SIZE)), 0.7))


def paper(rng):
    pulp = 0.55 * normal(smooth(rng.standard_normal((SIZE, SIZE)), 1.1)) + 0.16 * normal(smooth(rng.standard_normal((SIZE, SIZE)), 9))
    fibres = np.zeros((SIZE * 3, SIZE * 3), np.float32)
    for _ in range(1500):
        x, y = rng.uniform(0, SIZE, 2)
        angle, length, bend = rng.uniform(0, np.pi), rng.uniform(14, 46), rng.uniform(-0.5, 0.5)
        tone = float(rng.choice([-1.0, 1.0]) * rng.uniform(0.4, 1.0))
        steps = np.linspace(0, 1, 10)
        turn = angle + bend * steps
        points = np.stack([x + np.cumsum(np.cos(turn)) * length / 10, y + np.cumsum(np.sin(turn)) * length / 10], axis=1)
        for dx in range(3):
            for dy in range(3):
                cv2.polylines(fibres, [np.round((points + [dx * SIZE, dy * SIZE]) * 8).astype(np.int32)], False, tone, 1, cv2.LINE_AA, 3)
    middle = fibres[SIZE : 2 * SIZE, SIZE : 2 * SIZE]
    return 128 + 22 * pulp + 26 * cv2.GaussianBlur(middle, (0, 0), 0.6)


def main():
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    for name, make in (("film", film), ("paper", paper)):
        image = np.clip(make(np.random.default_rng(7)), 0, 255).astype(np.uint8)
        cv2.imwrite(str(out / f"{name}.png"), image, [cv2.IMWRITE_PNG_COMPRESSION, 9])


main()
