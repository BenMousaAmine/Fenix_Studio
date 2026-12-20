from math import cos, pi, radians, sin

from build123d import Align, Box, Cone, Cylinder, Mode, Plane, Pos, Rot, Text, chamfer, extrude, fillet

ON_FLOOR = (Align.CENTER, Align.CENTER, Align.MIN)


def eased(shape, radius):
    size = radius
    for _ in range(6):
        try:
            return fillet(shape.edges(), size)
        except Exception:
            size *= 0.6
    return shape


def chamfered(shape, size):
    amount = size
    for _ in range(6):
        try:
            return chamfer(shape.edges(), amount)
        except Exception:
            amount *= 0.6
    return shape


def rounded_box(length, width, height, radius):
    return eased(Box(length, width, height, align=ON_FLOOR), min(radius, length / 2.1, width / 2.1, height / 2.1))


def tube(outer, inner, height):
    return Cylinder(outer, height, align=ON_FLOOR) - Pos(0, 0, -0.5) * Cylinder(inner, height + 1, align=ON_FLOOR)


def knurled(radius, height, grooves=36, depth=0.4):
    body = Cylinder(radius, height, align=ON_FLOOR)
    width = 2 * pi * radius / grooves * 0.45
    for k in range(grooves):
        angle = 360 * k / grooves
        body -= Rot(0, 0, angle) * Pos(radius, 0, height / 2) * Rot(0, 0, 45) * Box(width, width, height * 0.92)
    return body


def grooved(radius, height, rings=4, depth=0.5, width=0.8):
    body = Cylinder(radius, height, align=ON_FLOOR)
    for k in range(rings):
        z = height * (k + 1) / (rings + 1)
        body -= Pos(0, 0, z - width / 2) * (Cylinder(radius + 1, width, align=ON_FLOOR) - Cylinder(radius - depth, width, align=ON_FLOOR))
    return body


def screw(diameter=3, length=8, head="socket"):
    shank = Pos(0, 0, -length) * Cylinder(diameter / 2, length, align=ON_FLOOR)
    if head == "hex":
        top = Cylinder(diameter * 0.95, diameter * 0.6, align=ON_FLOOR)
        for k in range(6):
            top -= Rot(0, 0, 60 * k) * Pos(diameter * 1.32, 0, 0) * Box(diameter, diameter * 3, diameter * 2)
        return shank + top
    top = chamfered(Cylinder(diameter * 0.85, diameter * (0.9 if head == "socket" else 0.5), align=ON_FLOOR), diameter * 0.12)
    drive = Pos(0, 0, diameter * 0.35) * Cylinder(diameter * 0.42, diameter, align=ON_FLOOR, arc_size=360)
    if head == "socket":
        drive = Pos(0, 0, diameter * 0.35) * Box(diameter * 0.72, diameter * 0.72, diameter, align=ON_FLOOR)
    return shank + (top - drive)


def with_holes(shape, columns, rows, pitch, diameter, depth=50):
    body = shape
    for i in range(columns):
        for j in range(rows):
            x = (i - (columns - 1) / 2) * pitch
            y = (j - (rows - 1) / 2) * pitch
            body -= Pos(x, y, -depth / 2) * Cylinder(diameter / 2, depth, align=ON_FLOOR)
    return body


def fins(length, width, height, count=8, base=1.5):
    body = Box(length, width, base, align=ON_FLOOR)
    gap = length / count
    for k in range(count):
        body += Pos((k - (count - 1) / 2) * gap, 0, base) * Box(gap * 0.45, width, height - base, align=ON_FLOOR)
    return body


def chip(length=7, width=7, height=1, pins=8, pitch=0.8):
    body = chamfered(Box(length, width, height, align=ON_FLOOR), height * 0.15)
    legs = None
    for side in (-1, 1):
        for k in range(pins):
            leg = Pos((k - (pins - 1) / 2) * pitch, side * (width / 2 + 0.46), 0) * Box(pitch * 0.45, 0.9, height * 0.35, align=ON_FLOOR)
            legs = leg if legs is None else legs + leg
    return body, legs


def shielded_module(length=18, width=16, height=3.2):
    board = Box(length, width + 7, 0.8, align=ON_FLOOR)
    can = Pos(0, -3, 0.8) * eased(Box(length - 2, width - 2, height - 0.8, align=ON_FLOOR), 0.5)
    return board, can


def capacitor(diameter=5, height=7):
    return eased(Cylinder(diameter / 2, height, align=ON_FLOOR), diameter * 0.08)


def smd(length=1.6, width=0.8, height=0.5):
    body = Box(length * 0.6, width, height, align=ON_FLOOR)
    ends = Pos(-length * 0.4, 0, 0) * Box(length * 0.2, width, height, align=ON_FLOOR) + Pos(length * 0.4, 0, 0) * Box(length * 0.2, width, height, align=ON_FLOOR)
    return body, ends


def button(size=6, height=3.5):
    base = chamfered(Box(size, size, height * 0.6, align=ON_FLOOR), 0.3)
    cap = Pos(0, 0, height * 0.6) * Cylinder(size * 0.28, height * 0.4, align=ON_FLOOR)
    return base, cap


def led(diameter=3, height=4.5):
    return Cylinder(diameter / 2, height - diameter / 2, align=ON_FLOOR) + Pos(0, 0, height - diameter / 2) * (Cylinder(diameter / 2, diameter / 2, align=ON_FLOOR) & Pos(0, 0, 0) * Cone(diameter / 2, diameter * 0.12, diameter / 2, align=ON_FLOOR))


def usb_c(length=7.4):
    shell = eased(Box(8.9, length, 3.2, align=ON_FLOOR), 1.2)
    return shell - Pos(0, -length / 2, 0.5) * eased(Box(7.9, length, 2.2, align=ON_FLOOR), 0.9)


def usb_micro(length=5.6):
    shell = chamfered(Box(7.5, length, 2.6, align=ON_FLOOR), 0.5)
    return shell - Pos(0, -length / 2, 0.45) * Box(6.6, length, 1.7, align=ON_FLOOR)


def pin_header(pins=15, rows=1, pitch=2.54, below=6):
    strip = None
    metal = None
    for row in range(rows):
        for k in range(pins):
            x = (k - (pins - 1) / 2) * pitch
            y = (row - (rows - 1) / 2) * pitch
            block = Pos(x, y, 0) * chamfered(Box(pitch * 0.96, pitch * 0.96, 2.5, align=ON_FLOOR), 0.25)
            pin = Pos(x, y, -below) * Box(0.64, 0.64, below + 2.5 + 6, align=ON_FLOOR)
            strip = block if strip is None else strip + block
            metal = pin if metal is None else metal + pin
    return strip - metal, metal


def fitted(host, *guests):
    body = host
    for guest in guests:
        body -= guest
    return body


def raised_text(text, size, height=0.3):
    return extrude(Text(text, size), height)


def engraved(shape, text, size, depth=0.3, at=(0, 0, 0)):
    top = shape.bounding_box().max.Z
    return shape - Pos(at[0], at[1], top - depth + at[2]) * extrude(Text(text, size), depth + 0.1)


def polar(shape, count, radius, start=0):
    result = None
    for k in range(count):
        angle = radians(start + 360 * k / count)
        placed = Pos(radius * cos(angle), radius * sin(angle), 0) * Rot(0, 0, start + 360 * k / count) * shape
        result = placed if result is None else result + placed
    return result


__all__ = [
    "ON_FLOOR", "eased", "chamfered", "rounded_box", "tube", "knurled", "grooved", "screw", "with_holes", "fins", "chip", "shielded_module",
    "capacitor", "smd", "button", "led", "usb_c", "usb_micro", "pin_header", "fitted", "raised_text", "engraved", "polar", "Mode", "Plane",
]
