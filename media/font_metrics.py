import json
import sys
from pathlib import Path

from PIL import ImageFont

CHARS = [chr(code) for code in (*range(0x20, 0x7F), *range(0xA1, 0x100))] + list("–—‘’“”•…€")


def advances(file, weight):
    font = ImageFont.truetype(str(file), 1000)
    try:
        font.get_variation_axes()
    except OSError:
        pass
    else:
        font.set_variation_by_axes([weight])
    return {char: round(font.getlength(char) / 1000, 3) for char in CHARS}


def main():
    folder = Path(sys.argv[1])
    table = {}
    for item in sys.argv[2:]:
        name, weight = item.split(":")
        table[item] = advances(folder / name, int(weight))
    (folder / "metrics.json").write_text(json.dumps(table, ensure_ascii=False, separators=(",", ":")) + "\n")


main()
