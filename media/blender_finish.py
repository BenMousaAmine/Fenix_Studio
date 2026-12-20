import json
import math
import sys
import time

import bpy
from mathutils import Vector

glb, data_path, out_dir, quality = sys.argv[sys.argv.index("--") + 1:]
with open(data_path) as handle:
    data = json.load(handle)
spec = data["spec"]
width, height = data["width"], data["height"]


def to_blender(v):
    return Vector((v[0], -v[2], v[1]))


def linear(hex_value):
    c = [int(hex_value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=glb)
scene = bpy.context.scene
scene.render.resolution_x = width
scene.render.resolution_y = height
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGBA"
scene.view_settings.view_transform = "Khronos PBR Neutral"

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

materials = {}
for key, finish in data["finishes"].items():
    material = bpy.data.materials.new(key)
    material.use_nodes = True
    node = material.node_tree.nodes["Principled BSDF"]
    node.inputs["Base Color"].default_value = (*linear(finish["color"]), 1)
    node.inputs["Metallic"].default_value = finish["metalness"]
    node.inputs["Roughness"].default_value = finish["roughness"]
    node.inputs["Coat Weight"].default_value = finish.get("clearcoat", 0)
    node.inputs["Coat Roughness"].default_value = finish.get("clearcoatRoughness", 0)
    node.inputs["Transmission Weight"].default_value = finish.get("transmission", 0)
    node.inputs["IOR"].default_value = finish.get("ior", 1.5)
    if finish.get("transmission", 0) > 0:
        material.surface_render_method = "DITHERED"
        material.use_raytrace_refraction = True
    materials[key] = material


def paint(obj, name):
    mapped = data.get("textures", {}).get(name)
    if not mapped or obj.type != "MESH":
        return False
    mesh = obj.data
    low, high = mapped["min"], mapped["max"]
    size = [max(1e-9, high[k] - low[k]) for k in range(3)]
    middle = [(high[k] + low[k]) / 2 for k in range(3)]
    axis = mapped["axis"]
    ui, vi = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[axis]
    layer = mesh.uv_layers.new(name="fenix")
    world = obj.matrix_world
    for polygon in mesh.polygons:
        placed = []
        for loop in polygon.loop_indices:
            at = world @ mesh.vertices[mesh.loops[loop].vertex_index].co
            p = (at.x, at.z, -at.y)
            if mapped["wrap"]:
                u = math.atan2(p[ui] - middle[ui], p[vi] - middle[vi]) / (math.pi * 2) + 0.5
                v = (p[axis] - low[axis]) / size[axis]
            else:
                u = (p[ui] - low[ui]) / size[ui]
                v = (p[vi] - low[vi]) / size[vi]
                u = 1 - u if axis == 0 else u
                v = 1 - v if axis == 1 else v
            placed.append([loop, u, v])
        if mapped["wrap"] and max(item[1] for item in placed) - min(item[1] for item in placed) > 0.5:
            for item in placed:
                if item[1] < 0.5:
                    item[1] += 1
        for loop, u, v in placed:
            layer.data[loop].uv = (u, v)
    base = materials[data["material"][name]]
    material = base.copy()
    nodes = material.node_tree.nodes
    image = nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(f"{data['root']}/{mapped['url']}")
    image.extension = "REPEAT"
    material.node_tree.links.new(image.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    obj.data.materials.clear()
    obj.data.materials.append(material)
    return True

center = to_blender(spec["center"])
groups = []
for group in spec["groups"]:
    items = []
    for name in group["parts"]:
        for piece in pieces.get(name, []):
            if piece.type == "MESH" and not paint(piece, name):
                piece.data.materials.clear()
                piece.data.materials.append(materials[data["material"][name]])
            items.append(piece)
    holder = bpy.data.objects.new(f"group_{len(groups)}", None)
    scene.collection.objects.link(holder)
    for piece in items:
        piece.location -= center
        piece.parent = holder
    groups.append((holder, items))

world = bpy.data.worlds.new("studio")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.62, 0.64, 0.68, 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = data["rig"]["world"]
if data.get("hdri"):
    sky = world.node_tree.nodes.new("ShaderNodeTexEnvironment")
    sky.image = bpy.data.images.load(data["hdri"])
    world.node_tree.links.new(sky.outputs["Color"], world.node_tree.nodes["Background"].inputs["Color"])
    world.node_tree.nodes["Background"].inputs["Strength"].default_value = data.get("environment", data["rig"]["world"])
scene.world = world

size = spec["radius"] * 1.6


for index, item in enumerate(data["rig"]["areas"]):
    w, h = item["size"][0] * size, item["size"][1] * size
    lamp = bpy.data.lights.new(f"area_{index}", "AREA")
    lamp.shape = "RECTANGLE"
    lamp.size = w
    lamp.size_y = h
    lamp.energy = item["intensity"] * math.pi * w * h
    lamp.color = linear(item["color"])
    obj = bpy.data.objects.new(f"area_{index}", lamp)
    obj.location = to_blender([v * size for v in item["at"]])
    obj.rotation_euler = (Vector((0, 0, 0)) - obj.location).to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(obj)

rig_sun = data["rig"]["sun"]
sun_data = bpy.data.lights.new("sun", "SUN")
sun_data.energy = rig_sun["intensity"]
sun_data.angle = math.radians(5)
sun_data.color = linear(rig_sun["color"])
sun = bpy.data.objects.new("sun", sun_data)
sun.rotation_euler = (Vector((0, 0, 0)) - to_blender(rig_sun["at"])).to_track_quat("-Z", "Y").to_euler()
scene.collection.objects.link(sun)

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

if quality == "cycles":
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for device in prefs.devices:
        device.use = device.type == "METAL"
    scene.render.engine = "CYCLES"
    scene.cycles.device = "GPU"
    scene.cycles.samples = int(data.get("samples", 128))
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = True
    scene.cycles.denoiser = "OPENIMAGEDENOISE"
    scene.cycles.denoising_use_gpu = True
    scene.cycles.seed = 7
else:
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = int(data.get("samples", 64))
    scene.eevee.use_raytracing = True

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


def curves(obj):
    action = obj.animation_data.action
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    slot = obj.animation_data.action_slot
    return [curve for layer in action.layers for strip in layer.strips for curve in strip.channelbag(slot).fcurves]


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
