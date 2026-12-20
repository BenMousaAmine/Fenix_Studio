from math import atan, atan2, cos, degrees, hypot, pi, radians, sin

from build123d import Box, Circle, Cylinder, Plane, Polygon, Pos, RectangleRounded, Rot, Spline, extrude, fillet, loft, make_face, sweep

from lib import ON_FLOOR, chamfered, chip, eased, fins, raised_text, rounded_box, tube, usb_c

NAME = "drone"

MOTOR_X, MOTOR_Y = 78.0, 82.0
REACH = hypot(MOTOR_X, MOTOR_Y)
CORNERS = (("fl", 1, 1), ("fr", 1, -1), ("rl", -1, 1), ("rr", -1, -1))
ARM_Z, ARM_T = 2.5, 5.0
DECK = 9.5
ROOF, ROOF_T = 37.5, 2.0
PROP_R, PROP_PITCH = 64.8, 109.0
MOTOR_H = 19.0
STACK = 15.25
STANDOFFS = [(x, y) for x in (-66, -32, 32, 66) for y in (-14, 14)]
CLAMPS = [(sx * 21.4, sy * 22.5) for _, sx, sy in CORNERS]
POSTS = [(sx * STACK, sy * STACK) for _, sx, sy in CORNERS]
BATTERY_X, BATTERY_Z = -14.0, 40.5
BATTERY = (75.0, 36.0, 33.0)
TOP = ROOF + ROOF_T


def rod(x, y, low, high, radius):
    return Pos(x, y, low) * Cylinder(radius, high - low, align=ON_FLOOR)


def total(shapes):
    shapes = list(shapes)
    result = shapes[0]
    for shape in shapes[1:]:
        result = result + shape
    return result


def cable(points, radius):
    path = Spline(*points)
    return sweep(Plane(origin=path @ 0, z_dir=path % 0) * Circle(radius), path=path)


def outline(points, thickness, corner=4):
    face = make_face(Polygon(*points, align=None).edges())
    return chamfered(extrude(fillet(face.vertices(), corner), thickness), 0.35)


def mirrored(half):
    return half + [(x, -y) for x, y in reversed(half)]


def airfoil(radius, chord, thick, angle, shift):
    tilt = radians(angle)
    points = []
    for k in range(8):
        t = -2 * pi * k / 8
        u = chord / 2 * cos(t) + shift
        v = thick / 2 * sin(t) + chord * 0.05 * sin(t) ** 2
        points.append((u * cos(tilt) - v * sin(tilt), u * sin(tilt) + v * cos(tilt)))
    plane = Plane(origin=(radius, 0, 0), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
    return plane * make_face(Spline(*points, periodic=True))


def propeller():
    """Counter-clockwise three-blade propeller, hub standing on z = 0."""
    sections = []
    for radius, chord, thick, shift in ((4.5, 7, 2.4, 0), (20, 13.5, 1.7, 1.4), (40, 14.5, 1.3, 1.2), (57, 11, 1.0, -0.8), (PROP_R, 5, 0.7, -3.2)):
        sections.append(airfoil(radius, chord, thick, min(38, degrees(atan(PROP_PITCH / (2 * pi * radius)))), shift))
    blade = Pos(0, 0, 3.5) * loft(sections)
    body = eased(Cylinder(6.6, 7, align=ON_FLOOR), 0.8)
    for k in range(3):
        body = body + Rot(0, 0, 120 * k) * blade
    return body - rod(0, 0, -5, 15, 2.5)


def arm(angle):
    half = [(10, 8), (40, 7.6), (88, 6.2), (REACH - 12, 10)]
    body = extrude(make_face(Polygon(*mirrored(half), align=None).edges()), ARM_T)
    body = chamfered(body + Pos(REACH, 0, 0) * Cylinder(16, ARM_T, align=ON_FLOOR), 0.5)
    body -= rod(REACH, 0, -1, 9, 3.4)
    for k in range(4):
        a = radians(45 + 90 * k)
        body -= rod(REACH + 8 * cos(a), 8 * sin(a), -1, 9, 1.6)
    body = Pos(0, 0, ARM_Z) * Rot(0, 0, angle) * body
    for x, y in CLAMPS + POSTS:
        body -= rod(x, y, 0, 12, 1.6)
    return body


def motor():
    """2207 motor standing on z = 0: base, stator, ring, bell, steel."""
    mounts = [(8 * cos(radians(45 + 90 * k)), 8 * sin(radians(45 + 90 * k))) for k in range(4)]
    base = chamfered(Cylinder(13.2, 3, align=ON_FLOOR), 0.6)
    for k in range(4):
        base -= Rot(0, 0, 90 * k) * Pos(12.6, 0, -1) * Cylinder(3.4, 6, align=ON_FLOOR)
    for x, y in mounts:
        base -= rod(x, y, -1, 5, 1.5)
    base -= rod(0, 0, 1, 5, 2.5)
    coil = Pos(8.3, 0, 3) * chamfered(Box(6.6, 3.3, 9, align=ON_FLOOR), 0.8)
    stator = tube(5.6, 2.8, 12 - 3)
    stator = Pos(0, 0, 3) * stator
    for k in range(12):
        stator = stator + Rot(0, 0, 30 * k) * coil
    ring = Pos(0, 0, 5) * chamfered(tube(13.9, 12.4, 10), 0.3)
    bell = chamfered(Cylinder(13.9, 2.6, align=ON_FLOOR), 0.9) + Cylinder(5.4, MOTOR_H - 15, align=ON_FLOOR)
    window = extrude(fillet(Polygon((6.6, -1.5), (11.8, -3.9), (11.8, 3.9), (6.6, 1.5), align=None).vertices(), 0.8), 10, both=True)
    for k in range(6):
        bell -= Rot(0, 0, 60 * k) * window
    bell = Pos(0, 0, 15) * (bell - rod(0, 0, -1, 9, 2.5))
    nut = extrude(fillet(Polygon(*[(4.6 * cos(radians(60 * k)), 4.6 * sin(radians(60 * k))) for k in range(6)], align=None).vertices(), 0.3), 3.6)
    nut = chamfered(nut, 0.4) + rod(0, 0, 3.6, 4.8, 3.5)
    steel = rod(0, 0, 1, MOTOR_H + 13.2, 2.5) + Pos(0, 0, MOTOR_H + 7) * nut
    for x, y in mounts:
        head = Pos(x, y, -ARM_T - 1.8) * chamfered(Cylinder(2.7, 1.8, align=ON_FLOOR), 0.4) - Pos(x, y, -ARM_T - 2) * Box(2, 2, 1.4, align=ON_FLOOR)
        steel = steel + head + rod(x, y, -ARM_T, 2.5, 1.45)
    return base, stator, ring, bell, steel


def flat_screw(x, y, top, length):
    """Flush M3 screw: head inside the plate, hex socket."""
    head = Pos(x, y, top - 1.4) * chamfered(Cylinder(2.8, 1.4, align=ON_FLOOR), 0.25)
    return head + rod(x, y, top - length, top - 1.4, 1.45) - Pos(x, y, top - 1) * Rot(0, 0, 30) * Box(2, 2, 3, align=ON_FLOOR)


def parts(params):
    out = []

    def add(name, shape, material, group=None, surface=None):
        out.append({"name": name, "shape": shape, "material": material, "group": group or name, "surface": surface})

    tpu = "plastic_black"
    label_paint = "anodized_blue"
    yellow = "gloss:#F4B90A"

    main = outline(mirrored([(74, 12), (70, 17), (42, 17), (28, 28), (-28, 28), (-42, 17), (-70, 17), (-74, 12)]), 2)
    main = Pos(0, 0, 7.5) * main
    for x in (48, -50):
        main -= Pos(x, 0, 0) * extrude(RectangleRounded(16, 9, 3), 20)
    brace = outline(mirrored([(28, 20), (20, 28), (-20, 28), (-28, 20)]), 2.5, 3)
    brace -= extrude(RectangleRounded(16, 16, 4), 10, both=True)
    roof = outline(mirrored([(71, 13), (67, 17), (-70, 17), (-74, 12)]), ROOF_T, 3)
    roof = Pos(0, 0, ROOF) * roof - Pos(72, 0, ROOF - 1) * extrude(RectangleRounded(18, 19, 3), 6)
    for x, width in ((-16, 22), (13, 18), (-46, 16)):
        for y in (-7.5, 7.5):
            roof -= Pos(x, y, ROOF - 1) * extrude(RectangleRounded(width, 8, 3), 6)
    for x, y in STANDOFFS:
        main -= rod(x, y, 0, 20, 1.5)
        roof -= rod(x, y, ROOF - 1, TOP + 1, 1.5) + rod(x, y, TOP - 1.4, TOP + 1, 2.8)
    for x, y in CLAMPS + POSTS:
        main -= rod(x, y, 0, 20, 1.6)
        brace -= rod(x, y, -2, 5, 1.6)
    add("frame_bottom", main, "carbon", surface={"kind": "carbon"})
    add("skids", brace, "carbon", surface={"kind": "carbon"})
    add("frame_top", roof, "carbon", surface={"kind": "carbon"})

    post = chamfered(tube(2.5, 1.5, ROOF - DECK), 0.3)
    for z in (7, 20):
        post -= Pos(0, 0, z) * tube(4, 2.2, 0.8)
    add("standoffs", total(Pos(x, y, DECK) * post for x, y in STANDOFFS), "anodized_blue")
    add("frame_top_screws", total(flat_screw(x, y, TOP, 7) for x, y in STANDOFFS), "steel", "frame_top")
    low = []
    for x, y in STANDOFFS:
        low.append(Pos(x, y, 5.9) * chamfered(Cylinder(2.8, 1.6, align=ON_FLOOR), 0.4) + rod(x, y, 7.5, 14, 1.45))
    for x, y in CLAMPS:
        low.append(Pos(x, y, DECK) * (chamfered(Cylinder(2.8, 1.8, align=ON_FLOOR), 0.4) - Pos(0, 0, 0.8) * Box(2, 2, 3, align=ON_FLOOR)) + rod(x, y, 0, DECK, 1.5) + Pos(x, y, -2) * chamfered(Cylinder(2.9, 2, align=ON_FLOOR), 0.3))
    add("frame_bottom_screws", total(low), "steel", "frame_bottom")

    base, stator, ring, bell, steel = motor()
    ccw = propeller()
    cw = ccw.mirror(Plane.XZ)
    for corner, sx, sy in CORNERS:
        add(f"arm_{corner}", arm(degrees(atan2(sy * MOTOR_Y, sx * MOTOR_X))), "carbon", surface={"kind": "carbon"})
    for corner, sx, sy in CORNERS:
        group = f"motor_{corner}"
        seat = Pos(sx * MOTOR_X, sy * MOTOR_Y, ARM_Z + ARM_T) * Rot(0, 0, degrees(atan2(sy * MOTOR_Y, sx * MOTOR_X)))
        add(f"{group}_base", seat * base, "anodized_black", group)
        add(f"{group}_stator", seat * stator, "copper", group)
        add(f"{group}_ring", seat * ring, "anodized_black", group, {"kind": "label", "text": "2207   1950KV   FENIX   2207   1950KV   FENIX", "wrap": True, "axis": "z"})
        add(f"{group}_bell", seat * bell, "anodized_blue", group)
        add(f"{group}_shaft", seat * steel, "steel", group)
        c, s = MOTOR_X / REACH, MOTOR_Y / REACH
        strands = []
        for d in (-2, 0, 2):
            points = [(r * c + d * s, r * s - d * c, z) for r, z in ((REACH - 13.5, 8.6), (88, 8.45), (58, 8.45))]
            points += [(24 + d, 32 - d * 0.4, 11.6), (8 + d, 18, 16.2)]
            strands.append(cable([(sx * x, sy * y, z) for x, y, z in points], 0.9))
        add(f"{group}_wires", total(strands), "rubber_black", group)
        add(f"prop_{corner}", seat *Pos(0, 0, MOTOR_H) * Rot(0, 0, 20 * sx * sy) * (cw if sx * sy > 0 else ccw), "gloss:#FF6B1A")

    esc_z, fc_z = 13.5, 21.5
    esc = eased(Box(42, 38, 1.6, align=ON_FLOOR), 0.3)
    fc = eased(extrude(RectangleRounded(37, 37, 3), 1.6), 0.3)
    for x, y in POSTS:
        esc -= rod(x, y, -1, 5, 1.6)
        fc -= rod(x, y, -1, 5, 1.6)
    board = "plastic_black"
    add("esc_board", Pos(0, 0, esc_z) * esc, board, "esc", {"kind": "pcb", "text": "ESC 4IN1 55A", "axis": "z"})
    fets = [Pos(x, y, esc_z + 1.6) * chamfered(Box(4.2, 4.2, 1, align=ON_FLOOR), 0.2) for x in (-10, -5, 0, 5, 10) for y in (-11.5, -6.5, 6.5, 11.5)]
    add("esc_mosfets", total(fets), "plastic_black", "esc")
    pads = [Pos(sx * (8 + d), sy * 18, esc_z + 1.6) * Box(1.7, 1.8, 0.15, align=ON_FLOOR) for _, sx, sy in CORNERS for d in (-2, 0, 2)]
    add("esc_pads", total(pads), "brass", "esc")

    add("flight_controller_board", Pos(0, 0, fc_z) * fc, board, "flight_controller", {"kind": "pcb", "text": "F7 FLIGHT", "axis": "z"})
    face = Pos(0, 0, fc_z + 1.6)
    mcu, mcu_legs = chip(10, 10, 1.4, 12, 0.75)
    gyro = Pos(0, 11, 0) * chamfered(Box(3.4, 3.4, 1, align=ON_FLOOR), 0.15)
    flash = Pos(-11.5, 2, 0) * chamfered(Box(5, 6, 1.2, align=ON_FLOOR), 0.15)
    add("flight_controller_mcu", face * (mcu + gyro + flash), "plastic_black", "flight_controller", {"kind": "grain", "text": "STM32\nF722", "axis": "z"})
    add("flight_controller_pins", face * mcu_legs, "steel", "flight_controller")
    plugs = []
    for x, y, turn in ((0, -15.5, 0), (15.5, 0, 90), (-15.5, -5, 270)):
        plug = chamfered(Box(9, 4, 2.8, align=ON_FLOOR), 0.25) - Pos(0, -1.2, 0.7) * Box(7.6, 3, 1.5, align=ON_FLOOR)
        plugs.append(face * Pos(x, y, 0) * Rot(0, 0, turn) * plug)
    add("flight_controller_connectors", total(plugs), "plastic_white", "flight_controller")
    add("flight_controller_usb", face * Pos(0, 15.8, 0) * Rot(0, 0, 180) * usb_c(6), "aluminum", "flight_controller")

    damper = chamfered(tube(2.6, 1.5, 4), 0.3)
    rubbers = [Pos(x, y, DECK) * damper for x, y in POSTS]
    rubbers += [Pos(x, y, esc_z + 1.6) * chamfered(tube(2.6, 1.5, fc_z - esc_z - 1.6), 0.5) for x, y in POSTS]
    add("stack_dampers", total(rubbers), "rubber_orange", "screws")
    bolts = []
    for x, y in POSTS:
        bolts.append(rod(x, y, 0, 27.5, 1.45) + Pos(x, y, -1.8) * chamfered(Cylinder(2.8, 1.8, align=ON_FLOOR), 0.4) + Pos(x, y, fc_z + 1.6) * chamfered(Cylinder(2.7, 2.4, align=ON_FLOOR), 0.4))
    add("stack_bolts", total(bolts), "steel", "screws")

    length, width, height = BATTERY
    end = BATTERY_X - length / 2
    middle = BATTERY_Z + height / 2
    add("battery_pad", Pos(BATTERY_X, 0, TOP) * chamfered(Box(70, 32, 1, align=ON_FLOOR), 0.25), "rubber_black", "battery_strap")
    add("battery_body", Pos(BATTERY_X, 0, BATTERY_Z) * rounded_box(length, width, height, 3), "satin:#1B1E24", "battery")
    print_text = "FENIX 1500mAh\n4S  14.8V  120C"
    add("battery_label_top", Pos(-26, 0, BATTERY_Z + height) * extrude(RectangleRounded(46, 28, 2), 0.3), label_paint, "battery", {"kind": "label", "text": print_text})
    for side, sign in (("left", 1), ("right", -1)):
        sheet = Box(46, 0.3, 25)
        add(f"battery_label_{side}", Pos(-26, sign * (width / 2 + 0.15), middle) * sheet, label_paint, "battery", {"kind": "label", "text": print_text if sign < 0 else ""})
    letters = Plane(origin=(-26, width / 2 + 0.3, BATTERY_Z + 8.5), x_dir=(-1, 0, 0), z_dir=(0, 1, 0)) * raised_text("FENIX 4S 1500", 5, 0.25)
    add("battery_letters", letters, "gloss_white", "battery")
    inner_y, inner_top = width / 2 + 0.3, BATTERY_Z + height + 0.3
    strap_h = inner_top - ROOF
    strap = eased(Box(16, 2 * inner_y + 2.6, strap_h + 2.6), 1) - Box(20, 2 * inner_y, strap_h)
    strap = Pos(12, 0, ROOF + strap_h / 2) * strap
    add("battery_strap", strap, "rubber_orange", "battery_strap", {"kind": "grain", "text": "FENIX", "axis": "z"})

    lead_y, lead_z = -29.0, 43.0
    for name, offset, colour in (("red", 3.6, "satin:#D3201F"), ("black", -3.6, "satin:#17181B")):
        add(f"battery_lead_{name}", cable([(end, -9, middle + offset), (end - 7, -14, middle - 2 + offset), (end - 8, -24, lead_z + 4 + offset), (end - 1, lead_y, lead_z + offset), (-43, lead_y, lead_z + offset)], 1.8), colour, "battery")
        add(f"power_lead_{name}", cable([(offset * 0.75, -18.4, 16.9), (offset * 0.75 + 0.5, -27, 21), (offset * 0.75 + 1, -32, 32), (-5, -30, lead_z + offset), (-16, lead_y, lead_z + offset)], 1.7), colour, "power_lead")
    plug = extrude(Polygon((-4, -8), (4, -8), (4, 5.5), (1.8, 8), (-1.8, 8), (-4, 5.5), align=None), 13.4)
    plug = chamfered(plug, 0.5)
    turned = Plane(origin=(-43, lead_y, lead_z), x_dir=(0, 1, 0), z_dir=(1, 0, 0))
    female = turned * plug
    male = turned * Pos(0, 0, 13.6) * plug
    for z in (4, 6, 8):
        female -= Pos(-43 + z, lead_y - 4, lead_z - 1) * Box(0.8, 0.8, 9)
        male -= Pos(-29.4 + z, lead_y - 4, lead_z - 1) * Box(0.8, 0.8, 9)
    add("xt60_battery", female, yellow, "battery")
    add("xt60_drone", male, yellow, "power_lead")
    balance = [cable([(end, 6 + k * 1.6, middle + 6), (end - 5, 8 + k * 1.6, middle + 5), (end - 5, 20, middle + k * 1.6), (end + 8, 20.6, middle - 1.8 + k * 1.6)], 0.6) for k in range(5)]
    add("balance_wires", total(balance), "satin:#C9CDD3", "battery")
    jst = chamfered(Box(8, 4.6, 12), 0.4) - Pos(3, 0, 0) * Box(4, 3, 10)
    add("balance_plug", Pos(end + 12, 20.7, middle + 1.4) * jst, "plastic_white", "battery")

    gps = Pos(-67, 0, TOP)
    holder = eased(Box(23, 24, 8, align=ON_FLOOR), 1.5) - Pos(0, 0, 4) * Box(20.2, 20.2, 10, align=ON_FLOOR)
    for y in (-14, 14):
        holder -= rod(1, y, -1, 3, 3)
    add("gps_mount", gps * holder, tpu, "gps", {"kind": "grain"})
    add("gps_board", gps * Pos(0, 0, 4) * chamfered(Box(20, 20, 3.4, align=ON_FLOOR), 0.2), "pcb_green", "gps", {"kind": "pcb", "text": "GPS M10", "axis": "z"})
    add("gps_antenna", gps * Pos(0, 0, 7.4) * chamfered(Box(18, 18, 4, align=ON_FLOOR), 0.5), "matte:#D8C6A0", "gps")
    patch = Pos(0, 0, 11.4) * chamfered(Box(13, 13, 0.25, align=ON_FLOOR), 0.08) + Pos(1.6, 0, 11.65) * eased(Cylinder(1.3, 0.6, align=ON_FLOOR), 0.25)
    add("gps_patch", gps * patch, "aluminum", "gps")
    add("gps_cable", total(cable([(-60 + k, 12, 43), (-55 + k, 18.6, 40), (-42 + k, 19.5, 31), (-26, 18 - k * 0.4, 25 + k), (-17.6, -3 + k * 1.4, 24.5)], 0.5) for k in (0,)), "satin:#E8C33A", "gps")

    eye = Pos(58, 0, 23.5) * Rot(0, -25, 0)
    shell = eased(Box(19, 19, 19), 1.6)
    shell = shell + Pos(9, 0, 0) * Rot(0, 90, 0) * eased(Cylinder(8, 3.5, align=ON_FLOOR), 0.6)
    add("camera_body", eye * shell, "plastic_black", "camera", {"kind": "grain"})
    barrel = chamfered(tube(6.8, 5, 8.2), 0.5)
    for z in (2, 3.6, 5.2):
        barrel -= Pos(0, 0, z) * tube(9, 6.3, 0.7)
    add("camera_ring", eye * Pos(12.5, 0, 0) * Rot(0, 90, 0) * barrel, "metal:#4A4F58", "camera")
    add("camera_lens", eye * Pos(12.5, 0, 0) * Rot(0, 90, 0) * eased(Cylinder(5, 7.2, align=ON_FLOOR), 1.8), "glass", "camera")
    cheek = Polygon((47, DECK), (68, DECK), (70, 20), (63.5, ROOF), (47, ROOF), (44, 30), (44, 16), align=None)
    cheek = fillet(cheek.vertices(), 1.5)
    side_plates = []
    for y in (11.5, -9.5):
        side_plates.append(chamfered(extrude(Plane(origin=(0, y, 0), x_dir=(1, 0, 0), z_dir=(0, -1, 0)) * cheek, 2), 0.35))
    cage = total(side_plates)
    for x, y in STANDOFFS:
        cage -= rod(x, y, 0, 50, 2.5)
    add("camera_cage", cage, "anodized_blue", "camera")
    pins = [Pos(58, sign * 11.5, 23.5) * Rot(-90 * sign, 0, 0) * (chamfered(Cylinder(2, 1.3, align=ON_FLOOR), 0.3) - Pos(0, 0, 0.6) * Box(1.4, 1.4, 2, align=ON_FLOOR)) for sign in (1, -1)]
    add("camera_screws", total(pins), "steel", "camera")

    tilt = Pos(46, 0, 65.5) * Rot(0, -20, 0)
    block = Box(22, 42, 40)
    mount = Pos(46, 0, TOP) * eased(Box(33, 47, 15, align=ON_FLOOR), 2.5) - tilt * block
    add("action_camera_mount", mount, tpu, "action_camera", {"kind": "grain"})
    add("action_camera_body", tilt * eased(block, 2.8), "satin:#3A3E46", "action_camera")
    window = Pos(11, 8, 7) * Rot(0, 90, 0)
    add("action_camera_bezel", tilt * window * eased(extrude(RectangleRounded(22, 22, 5), 3), 0.8), "anodized_black", "action_camera")
    add("action_camera_ring", tilt * window * Pos(0, 0, 3) * chamfered(tube(9, 7.4, 1.6), 0.4), "aluminum", "action_camera")
    add("action_camera_lens", tilt * window * Pos(0, 0, 3) * eased(Cylinder(7.4, 1.3, align=ON_FLOOR), 0.5), "glass", "action_camera")
    add("action_camera_badge", tilt * Pos(11.15, -11, -3) * Box(0.3, 13, 9), "plastic_black", "action_camera", {"kind": "grain", "text": "4K 60", "axis": "x"})
    add("action_camera_button", tilt * Pos(0, -9, 20) * eased(Cylinder(4.5, 1.2, align=ON_FLOOR), 0.4), "gloss:#D3201F", "action_camera")

    add("video_transmitter_board", Pos(-48, 0, ROOF - 2) * chamfered(Box(24, 26, 2, align=ON_FLOOR), 0.2), board, "video_transmitter", {"kind": "pcb", "text": "VTX 5.8G", "axis": "z"})
    sink = Pos(-48, 0, ROOF - 2) * Rot(180, 0, 0) * fins(23, 25, 7, 8)
    add("video_transmitter_heatsink", sink, "aluminum", "video_transmitter")
    sma = Pos(-60, 0, 32) * Rot(0, -90, 0)
    nut = Pos(0, 0, 4) * chamfered(extrude(Polygon(*[(4.4 * cos(radians(60 * k)), 4.4 * sin(radians(60 * k))) for k in range(6)], align=None), 4), 0.4)
    add("antenna_connector", sma * (Cylinder(3.1, 14, align=ON_FLOOR) + nut), "brass", "antenna")
    mast = Pos(-74, 0, 32) * Rot(0, -52, 0)
    stem = Cylinder(1.7, 28, align=ON_FLOOR) + chamfered(Cylinder(3.3, 6, align=ON_FLOOR), 0.6)
    add("antenna_stem", mast * stem, "rubber_black", "antenna")
    add("antenna_head", mast * Pos(0, 0, 28) * eased(Cylinder(8, 15, align=ON_FLOOR), 2.4), "gloss:#FF6B1A", "antenna")

    link = Pos(-64, 0, DECK)
    add("receiver_board", link * chamfered(Box(12, 18, 1.6, align=ON_FLOOR), 0.2), "pcb_green", "receiver", {"kind": "pcb", "text": "ELRS", "axis": "z"})
    add("receiver_chip", link * Pos(0, -2, 1.6) * eased(Box(8, 10, 1.6, align=ON_FLOOR), 0.3), "aluminum", "receiver", {"kind": "brushed", "text": "2.4GHz", "axis": "z"})
    aerial = Pos(-75.4, 0, 8.5) * Rot(90, 0, 0) * eased(Cylinder(1.4, 52), 0.5)
    add("receiver_antenna", aerial + cable([(-70, 6, 10.2), (-73, 5, 10.6), (-75.4, 1, 9.4)], 0.6), "rubber_black", "receiver")
    return out
