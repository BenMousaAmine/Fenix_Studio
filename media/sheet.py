import json
import sys
from pathlib import Path

import cv2
import numpy as np

HEADER = 34


def main():
    job = json.loads(Path(sys.argv[1]).read_text())
    width, columns = job["width"], job["columns"]
    tiles = []
    for frame in job["frames"]:
        image = cv2.imread(frame["file"])
        if image is None:
            sys.exit(f"cannot read {frame['file']}")
        if job.get("crop"):
            top, bottom = job["crop"]
            image = image[int(image.shape[0] * top): int(image.shape[0] * bottom)]
        height = round(width * image.shape[0] / image.shape[1])
        tile = cv2.resize(image, (width, height), interpolation=cv2.INTER_AREA)
        head = np.full((HEADER, width, 3), 24, np.uint8)
        cv2.putText(head, frame["label"], (10, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (255, 255, 255), 1, cv2.LINE_AA)
        tile = np.vstack([head, tile])
        tile[:, -2:] = 24
        tiles.append(tile)
    while len(tiles) % columns:
        tiles.append(np.full_like(tiles[0], 24))
    rows = [np.hstack(tiles[i: i + columns]) for i in range(0, len(tiles), columns)]
    cv2.imwrite(job["out"], np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])


main()
