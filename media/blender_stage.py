import json
import math
import re
import sys
import time
from pathlib import Path

import bpy
from mathutils import Matrix, Quaternion, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_studio import curves, engine, light, linear, paint, prepare, surfaces, to_blender

root_dir, data_path, out_dir, quality = sys.argv[sys.argv.index("--") + 1:]
with open(data_path) as handle:
    data = json.load(handle)
stage = data["stage"]
width, height = data["width"], data["height"]
TURNED = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
SHUTTER = 0.5
SEEN = 2.0
SENSOR = 0.024

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = prepare(width, height)
materials = surfaces(data["finishes"])
templates = {}


def empty(name):
    obj = bpy.data.objects.new(name, None)
    obj.rotation_mode = "QUATERNION"
    scene.collection.objects.link(obj)
    return obj


def template(url, names, textures):
    if url in templates:
        return templates[url]
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f"{root_dir}/{url}")
    added = [obj for obj in bpy.data.objects if obj not in before]
    called = {obj: re.sub(r"\.\d{3}$", "", obj.name) for obj in added}

    def members(obj):
        found = [obj]
        for child in obj.children:
            if called[child] not in names:
                found += members(child)
        return found

    pieces = {called[obj]: members(obj) for obj in added if called[obj] in names}
    worlds = {obj: obj.matrix_world.copy() for obj in added}
    for obj in added:
        obj.parent = None
        obj.matrix_world = worlds[obj]
    bpy.context.view_layer.update()
    images = {}
    for name, mapped in textures.items():
        for piece in pieces.get(name, []):
            if piece.type == "MESH":
                images[name] = paint(piece, mapped, surfaces({f"{url}:{name}": {"color": "#ffffff", "metalness": 0, "roughness": 0.5}})[f"{url}:{name}"], root_dir)
    for obj in added:
        if obj.type == "MESH" and len(obj.data.materials) == 0:
            obj.data.materials.append(None)
        scene.collection.objects.unlink(obj) if obj.name in scene.collection.objects else None
    templates[url] = (pieces, images)
    return templates[url]


def textured(image_material, base):
    made = base.copy()
    nodes = made.node_tree.nodes
    source = next(node for node in image_material.node_tree.nodes if node.type == "TEX_IMAGE")
    image = nodes.new("ShaderNodeTexImage")
    image.image = source.image
    image.extension = "REPEAT"
    made.node_tree.links.new(image.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    return made


def wear(obj, material):
    for slot in obj.material_slots:
        slot.link = "OBJECT"
        slot.material = material


def shape(actor):
    kind = actor["shape"]
    w, h, d = actor["size"]
    if kind == "sphere":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=64, radius=0.5)
        size = (w, d, h)
    elif kind == "cylinder":
        bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=0.5, depth=1)
        size = (w, d, h)
    elif kind == "cone":
        bpy.ops.mesh.primitive_cone_add(vertices=128, radius1=0.5, radius2=0, depth=1)
        size = (w, d, h)
    elif kind == "ring":
        bpy.ops.mesh.primitive_torus_add(major_segments=160, minor_segments=64, major_radius=0.36, minor_radius=0.14, rotation=(math.pi / 2, 0, 0))
        bpy.ops.object.transform_apply(rotation=True)
        size = (w, w, h)
    elif kind == "capsule":
        bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=64, radius=w / 2)
        ball = bpy.context.object
        for vertex in ball.data.vertices:
            vertex.co.z += max(0.0, h - w) / 2 * (1 if vertex.co.z >= 0 else -1)
        size = (1, 1, 1)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1)
        size = (w, d, h)
    obj = bpy.context.object
    obj.scale = size
    bpy.ops.object.transform_apply(scale=True)
    if kind == "box":
        bevel = obj.modifiers.new("edge", "BEVEL")
        bevel.width = min(w, h, d) * 0.07
        bevel.segments = 6
        bevel.limit_method = "ANGLE"
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(40))
    for vertex in obj.data.vertices:
        vertex.co.z += h / 2
    obj.data.materials.append(None)
    return obj


nodes = [None] * len(stage["nodes"])
shown = [[] for _ in stage["nodes"]]
for actor in data["actors"]:
    root = empty(actor["name"])
    nodes[actor["node"]] = root
    pivot = to_blender(stage["nodes"][actor["node"]]["pivot"])
    if actor["url"]:
        names = {part["name"] for group in actor["groups"] for part in group["parts"]}
        pieces, images = template(actor["url"], names, actor["textures"])
        for group in actor["groups"]:
            node = stage["nodes"][group["node"]]
            holder = empty(node["name"])
            middle = to_blender(node["pivot"])
            nodes[group["node"]] = holder
            for part in group["parts"]:
                base = materials[part["material"]]
                for piece in pieces.get(part["name"], []):
                    copy = piece.copy()
                    scene.collection.objects.link(copy)
                    copy.parent = holder
                    copy.matrix_local = Matrix.Translation(-middle) @ piece.matrix_world
                    if copy.type == "MESH":
                        finish = textured(images[part["name"]], base) if part["name"] in images and part["name"] in actor["textures"] else base
                        wear(copy, finish.copy())
                        shown[group["node"]].append(copy)
    else:
        obj = shape(actor)
        obj.parent = root
        obj.matrix_local = Matrix.Translation(-pivot)
        wear(obj, materials[actor["material"]].copy())
        shown[actor["node"]].append(obj)

for k, node in enumerate(stage["nodes"]):
    if node["parent"] >= 0 and nodes[k] is not None:
        nodes[k].parent = nodes[node["parent"]]

light(scene, data, stage["radius"] * 1.5)

camera_data = bpy.data.cameras.new("camera")
camera_data.sensor_fit = "VERTICAL"
camera_data.sensor_height = SENSOR * 1000
camera_data.angle = math.radians(stage["fov"])
camera_data.clip_start = stage["radius"] * 0.02
camera_data.clip_end = stage["radius"] * 80
camera_data.dof.use_dof = True
camera = bpy.data.objects.new("camera", camera_data)
camera.rotation_mode = "QUATERNION"
scene.collection.objects.link(camera)
scene.camera = camera
engine(scene, quality, data.get("samples"))

glow = linear(data["glow"])
for objects in shown:
    for obj in objects:
        for slot in obj.material_slots:
            slot.material.node_tree.nodes["Principled BSDF"].inputs["Emission Color"].default_value = (*glow, 1)


def quaternion(turn):
    pitch, yaw, roll = turn
    three = Matrix.Rotation(yaw, 3, "Y") @ Matrix.Rotation(pitch, 3, "X") @ Matrix.Rotation(roll, 3, "Z")
    return (TURNED @ three @ TURNED.transposed()).to_quaternion()


def streak(frame, after):
    if after is None or after["shot"] != frame["shot"]:
        return 0.0
    at, aim = Vector(frame["camera"]["position"]), Vector(frame["camera"]["target"])
    pixels = height / 2 / math.tan(math.radians(stage["fov"]) / 2) / max(1e-9, (at - aim).length)
    swung = (Vector(after["camera"]["position"]) - Vector(after["camera"]["target"])) - (at - aim)
    slid = (Vector(after["camera"]["target"]) - aim).length
    moved = [0.0]
    for node, a, b in zip(stage["nodes"], frame["nodes"], after["nodes"]):
        if a["shown"] and b["shown"]:
            half = max(node["max"][k] - node["min"][k] for k in range(3)) / 2 * a["scale"]
            moved.append((Vector(b["position"]) - Vector(a["position"])).length + (Vector(b["turn"]) - Vector(a["turn"])).length * half)
    return max(swung.length * 0.5 + slid, *moved) * pixels * SHUTTER


def key(obj, location, turn, frame, last):
    obj.location = location
    if last is not None and turn.dot(last) < 0:
        turn = Quaternion((-turn.w, -turn.x, -turn.y, -turn.z))
    obj.rotation_quaternion = turn
    obj.keyframe_insert("location", frame=frame)
    obj.keyframe_insert("rotation_quaternion", frame=frame)
    return turn


frames = data["frames"]
moving = [k for k in range(len(nodes)) if any(frame["nodes"][k] != frames[0]["nodes"][k] for frame in frames)]
for k, obj in enumerate(nodes):
    pose = frames[0]["nodes"][k]
    last = None
    for index in range(len(frames)) if k in moving else [0]:
        pose = frames[index]["nodes"][k]
        where = Vector(pose["position"])
        parent = stage["nodes"][k]["parent"]
        if parent >= 0:
            where -= Vector(stage["nodes"][parent]["pivot"])
        last = key(obj, to_blender(where), quaternion(pose["turn"]), index, last)
        obj.scale = (pose["scale"],) * 3
        obj.keyframe_insert("scale", frame=index)
last = None
for index, frame in enumerate(frames):
    at = to_blender(frame["camera"]["position"])
    last = key(camera, at, (to_blender(frame["camera"]["target"]) - at).to_track_quat("-Z", "Y"), index, last)
cuts = {index for index, frame in enumerate(frames[:-1]) if frames[index + 1]["shot"] != frame["shot"]} | {len(frames) - 1}
for obj in (camera, *(nodes[k] for k in moving)):
    for curve in curves(obj):
        for point in curve.keyframe_points:
            point.interpolation = "CONSTANT" if obj is camera and round(point.co.x) in cuts else "LINEAR"


def visible(frame, k):
    parent = stage["nodes"][k]["parent"]
    return frame["nodes"][k]["shown"] and (parent < 0 or frame["nodes"][parent]["shown"])


scene.render.fps = int(data["fps"])
scene.render.motion_blur_shutter = SHUTTER
scene.render.motion_blur_position = "START"
lens = camera_data.lens / 1000
longest = max(width, height)
start = time.time()
for index, frame in enumerate(frames):
    scene.frame_set(index)
    scene.render.use_motion_blur = streak(frame, frames[index + 1] if index + 1 < len(frames) else None) > SEEN
    for k, objects in enumerate(shown):
        hidden = not visible(frame, k)
        parent = stage["nodes"][k]["parent"]
        lit = max(frame["nodes"][k]["glow"], frame["nodes"][parent]["glow"] if parent >= 0 else 0)
        for obj in objects:
            obj.hide_render = hidden
            for slot in obj.material_slots:
                slot.material.node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = lit * 0.9
    away = (Vector(frame["camera"]["target"]) - Vector(frame["camera"]["position"])).length
    camera_data.shift_x = -frame["camera"]["shift"][0] / longest
    camera_data.shift_y = frame["camera"]["shift"][1] / longest
    camera_data.dof.focus_distance = away
    behind = stage["radius"] / (away + stage["radius"])
    camera_data.dof.aperture_fstop = max(0.02, lens * lens / max(1e-6, away - lens) * behind / SENSOR * height / 7)
    scene.render.filepath = f"{out_dir}/f{index:04d}.png"
    bpy.ops.render.render(write_still=True)
    print(f"FRAME {index + 1}/{len(frames)}", flush=True)
print(f"DONE {len(frames)} {time.time() - start:.1f}", flush=True)
