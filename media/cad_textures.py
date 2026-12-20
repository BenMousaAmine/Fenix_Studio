import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

SIZE = 1024


def rgb(value):
    return tuple(int(value[i : i + 2], 16) for i in (1, 3, 5))


def mix(a, b, amount):
    return tuple(round(a[i] + (b[i] - a[i]) * amount) for i in range(3))


def contrast(color):
    return (245, 246, 248) if 0.299 * color[0] + 0.587 * color[1] + 0.114 * color[2] < 140 else (22, 24, 28)


def font(size):
    return ImageFont.load_default(size)


def canvas(color, aspect):
    width = SIZE if aspect >= 1 else max(128, round(SIZE * aspect))
    height = SIZE if aspect <= 1 else max(128, round(SIZE / aspect))
    return Image.new("RGB", (width, height), color)


def write(draw, box, lines, color, size):
    left, top, right, bottom = box
    y = top
    for line in lines:
        fitted = size
        while fitted > 10 and draw.textlength(line, font=font(fitted)) > right - left:
            fitted -= 2
        if y + fitted > bottom:
            break
        draw.text((left, y), line, fill=color, font=font(fitted))
        y += round(fitted * 1.25)


def pcb(color, aspect, text, rng):
    image = canvas(color, aspect)
    draw = ImageDraw.Draw(image)
    width, height = image.size
    trace = mix(color, (255, 255, 255), 0.16)
    gold = (212, 175, 92)
    grid = max(16, width // 40)
    for _ in range(46):
        x = rng.randrange(2, width // grid - 2) * grid
        y = rng.randrange(2, height // grid - 2) * grid
        points = [(x, y)]
        for _ in range(rng.randrange(2, 6)):
            if rng.random() < 0.5:
                x = min(width - grid, max(grid, x + rng.choice((-1, 1)) * rng.randrange(2, 9) * grid))
            else:
                y = min(height - grid, max(grid, y + rng.choice((-1, 1)) * rng.randrange(2, 9) * grid))
            points.append((x, y))
        draw.line(points, fill=trace, width=max(3, grid // 4), joint="curve")
        for px, py in (points[0], points[-1]):
            radius = grid // 3
            draw.ellipse((px - radius, py - radius, px + radius, py + radius), fill=gold)
            draw.ellipse((px - radius // 3, py - radius // 3, px + radius // 3, py + radius // 3), fill=mix(color, (0, 0, 0), 0.5))
    for edge in (grid, height - grid):
        for k in range(2, width // grid - 1, 2):
            draw.rectangle((k * grid - grid // 4, edge - grid // 3, k * grid + grid // 4, edge + grid // 3), fill=gold)
    white = (236, 240, 236)
    lines = [line for line in text.split("\n") if line] if text else []
    if lines:
        write(draw, (grid * 2, grid * 2, width - grid * 2, height - grid * 2), lines, white, max(22, width // 14))
    for k in range(10):
        x = rng.randrange(grid * 2, width - grid * 4)
        y = rng.randrange(height // 3, height - grid * 3)
        draw.text((x, y), f"{rng.choice('RCUDQL')}{k + 1}", fill=white, font=font(max(14, width // 38)))
        draw.rectangle((x - 4, y + width // 30, x + grid, y + width // 30 + grid // 2), outline=white, width=2)
    return image


def carbon(color, aspect, text, rng):
    image = canvas(color, aspect)
    draw = ImageDraw.Draw(image)
    width, height = image.size
    cell = max(10, width // 48)
    light = mix(color, (255, 255, 255), 0.2)
    mid = mix(color, (255, 255, 255), 0.09)
    for row in range(height // cell + 1):
        for column in range(width // cell + 1):
            phase = (column + row) % 4
            shade = light if phase == 0 else mid if phase in (1, 3) else color
            x, y = column * cell, row * cell
            draw.rectangle((x, y, x + cell - 2, y + cell - 2), fill=shade)
            if phase < 2:
                draw.line((x, y + cell - 2, x + cell - 2, y), fill=mix(shade, (0, 0, 0), 0.25), width=1)
    return image.filter(ImageFilter.GaussianBlur(0.6))


def brushed(color, aspect, text, rng):
    image = canvas(color, aspect)
    draw = ImageDraw.Draw(image)
    width, height = image.size
    for y in range(height):
        shift = rng.gauss(0, 0.05)
        shade = mix(color, (255, 255, 255) if shift > 0 else (0, 0, 0), min(0.22, abs(shift)))
        draw.line((0, y, width, y), fill=shade)
    for _ in range(260):
        y = rng.randrange(height)
        x = rng.randrange(width)
        draw.line((x, y, min(width, x + rng.randrange(40, 320)), y), fill=mix(color, (255, 255, 255), rng.uniform(0.05, 0.3)), width=1)
    if text:
        write(draw, (width // 12, height // 3, width - width // 12, height), text.split("\n"), mix(color, (0, 0, 0), 0.55), max(22, width // 12))
    return image


def grain(color, aspect, text, rng):
    image = canvas(color, aspect)
    pixels = image.load()
    width, height = image.size
    for y in range(0, height, 2):
        for x in range(0, width, 2):
            shade = mix(color, (255, 255, 255) if rng.random() < 0.5 else (0, 0, 0), rng.uniform(0, 0.12))
            pixels[x, y] = shade
            if x + 1 < width:
                pixels[x + 1, y] = shade
    image = image.filter(ImageFilter.GaussianBlur(0.8))
    if text:
        draw = ImageDraw.Draw(image)
        write(draw, (width // 12, height // 3, width - width // 12, height), text.split("\n"), contrast(color), max(22, width // 12))
    return image


def knurl(color, aspect, text, rng):
    image = canvas(mix(color, (0, 0, 0), 0.25), aspect)
    draw = ImageDraw.Draw(image)
    width, height = image.size
    step = max(14, width // 44)
    light = mix(color, (255, 255, 255), 0.3)
    for k in range(-height // step - 2, width // step + 2):
        draw.line((k * step, 0, k * step + height, height), fill=light, width=max(2, step // 5))
        draw.line((k * step + height, 0, k * step, height), fill=color, width=max(2, step // 5))
    return image.filter(ImageFilter.GaussianBlur(0.7))


def label(color, aspect, text, rng):
    image = canvas(color, aspect)
    draw = ImageDraw.Draw(image)
    width, height = image.size
    ink = contrast(color)
    band = height // 9
    draw.rectangle((0, band, width, band + max(6, height // 60)), fill=ink)
    draw.rectangle((0, height - band - max(6, height // 60), width, height - band), fill=ink)
    lines = [line for line in (text or "").split("\n") if line]
    if lines:
        write(draw, (width // 12, band * 2, width - width // 12, height - band * 2), lines, ink, max(28, min(width, height) // 6))
    return image


KINDS = {"pcb": pcb, "carbon": carbon, "brushed": brushed, "grain": grain, "knurl": knurl, "label": label}


def bake(kind, color, aspect, text, seed):
    if kind not in KINDS:
        raise ValueError(f"unknown surface {kind}: use one of {', '.join(sorted(KINDS))}")
    return KINDS[kind](rgb(color), aspect, text or "", random.Random(seed))
