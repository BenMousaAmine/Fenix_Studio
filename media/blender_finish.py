import json
import math
import sys
import time
from pathlib import Path

import bpy
from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from blender_studio import curves, engine, light, linear, paint, prepare, surfaces, to_blender

glb, data_path, out_dir, quality = sys.argv[sys.argv.index("--") + 1:]
with open(data_path) as handle:
    data = json.load(handle)
spec = data["spec"]
width, height = data["width"], data["height"]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = prepare(width, height)


def members(obj):
    found = [obj]
    for child in obj.children:
        if child.name not in data["material"]:
            found += members(child)
    return found


pieces = {name: members(scene.objects[name]) for name in data["material"] if name in scene.objects}

for obj in list(scene.objects):
    if obj.parent is not None:
        matrix = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = matrix

materials = surfaces(data["finishes"])


def dress(piece, name):
    if piece.type != "MESH":
        return
    mapped = data.get("textures", {}).get(name)
    base = materials[data["material"][name]]
    material = paint(piece, mapped, base, data["root"]) if mapped else base
    piece.data.materials.clear()
    piece.data.materials.append(material)


center = to_blender(spec["center"])
groups = []
for group in spec["groups"]:
    items = []
    for name in group["parts"]:
        for piece in pieces.get(name, []):
            dress(piece, name)
            items.append(piece)
    holder = bpy.data.objects.new(f"group_{len(groups)}", None)
    scene.collection.objects.link(holder)
    for piece in items:
        piece.location -= center
        piece.parent = holder
    groups.append((holder, items))

light(scene, data, spec["radius"] * 1.6)

camera_data = bpy.data.cameras.new("camera")
camera_data.sensor_fit = "VERTICAL"
camera_data.angle = math.radians(spec["camera"]["fov"])
camera_data.clip_start = spec["camera"]["near"]
camera_data.clip_end = spec["camera"]["far"]
longest = max(width, height)
camera_data.shift_x = -spec["camera"]["shift"][0] / longest
camera_data.shift_y = spec["camera"]["shift"][1] / longest
camera_data.dof.use_dof = True
camera_data.dof.aperture_fstop = 22
camera = bpy.data.objects.new("camera", camera_data)
scene.collection.objects.link(camera)
scene.camera = camera

rim = data.get("rim")
edge = None
if rim:
    edge_data = bpy.data.lights.new("edge", "AREA")
    edge_data.shape = "RECTANGLE"
    edge_data.size = rim["size"][0]
    edge_data.size_y = rim["size"][1]
    edge_data.color = linear(rim["color"])
    edge = bpy.data.objects.new("edge", edge_data)
    scene.collection.objects.link(edge)

engine(scene, quality, data.get("samples"))

SHUTTER = 0.5
SEEN = 2.0


def streak(frame, after):
    if after is None or after["shot"] != frame["shot"]:
        return 0.0
    camera_at, aim = Vector(frame["camera"]["position"]), Vector(frame["camera"]["target"])
    pixels = height / 2 / math.tan(math.radians(spec["camera"]["fov"]) / 2) / max(1e-9, (camera_at - aim).length)
    turned = (Vector(after["camera"]["position"]) - Vector(after["camera"]["target"])) - (camera_at - aim)
    parts = [(Vector(b) - Vector(a)).length for a, b, shown in zip(frame["offsets"], after["offsets"], frame["visible"]) if shown]
    slid = (Vector(after["camera"]["target"]) - aim).length
    return max([turned.length * 0.5 + slid, *parts]) * pixels * SHUTTER


def animate(frames):
    cuts = {index for index, frame in enumerate(frames[:-1]) if frames[index + 1]["shot"] != frame["shot"]} | {len(frames) - 1}
    camera.rotation_mode = "QUATERNION"
    turned = None
    for index, frame in enumerate(frames):
        for k, (holder, _) in enumerate(groups):
            holder.location = to_blender(frame["offsets"][k])
            holder.keyframe_insert("location", frame=index)
        camera.location = to_blender(frame["camera"]["position"])
        turn = (to_blender(frame["camera"]["target"]) - camera.location).to_track_quat("-Z", "Y")
        if turned is not None and turn.dot(turned) < 0:
            turn.negate()
        turned = turn.copy()
        camera.rotation_quaternion = turn
        camera.keyframe_insert("location", frame=index)
        camera.keyframe_insert("rotation_quaternion", frame=index)
    for obj in (camera, *(holder for holder, _ in groups)):
        for curve in curves(obj):
            for key in curve.keyframe_points:
                key.interpolation = "CONSTANT" if obj is camera and round(key.co.x) in cuts else "LINEAR"


animate(data["frames"])
scene.render.fps = int(data["fps"])
scene.render.motion_blur_shutter = SHUTTER
scene.render.motion_blur_position = "START"

start = time.time()
for index, frame in enumerate(data["frames"]):
    scene.frame_set(index)
    scene.render.use_motion_blur = streak(frame, data["frames"][index + 1] if index + 1 < len(data["frames"]) else None) > SEEN
    for k, (_, items) in enumerate(groups):
        hidden = frame["visible"][k] == 0
        for piece in items:
            piece.hide_render = hidden
    aim = to_blender(frame["camera"]["target"])
    camera_data.dof.focus_distance = (aim - camera.location).length
    camera_data.dof.aperture_fstop = max(11, 1.6 / max(1e-6, camera_data.dof.focus_distance)) if frame.get("close") else 22
    if edge:
        edge.hide_render = not frame.get("close")
        if frame.get("close"):
            px, py, pz = frame["camera"]["position"]
            tx, ty, tz = frame["camera"]["target"]
            sx, sz = px - tx, pz - tz
            norm = math.hypot(sx, sz) or 1
            sx, sz = sx / norm, sz / norm
            reach = rim["reach"]
            edge.location = to_blender([tx - sz * reach - sx * reach * 0.6, ty + reach * 0.7, tz + sx * reach - sz * reach * 0.6])
            edge.rotation_euler = (aim - edge.location).to_track_quat("-Z", "Y").to_euler()
            edge.data.energy = rim["intensity"] * math.pi * rim["size"][0] * rim["size"][1]
    scene.render.filepath = f"{out_dir}/f{index:04d}.png"
    bpy.ops.render.render(write_still=True)
    print(f"FRAME {index + 1}/{len(data['frames'])}", flush=True)
print(f"DONE {len(data['frames'])} {time.time() - start:.1f}", flush=True)
