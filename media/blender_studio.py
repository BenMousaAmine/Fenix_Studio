import math

import bpy
from mathutils import Vector


def to_blender(v):
    return Vector((v[0], -v[2], v[1]))


def linear(hex_value):
    c = [int(hex_value[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c)


def prepare(width, height):
    scene = bpy.context.scene
    scene.render.resolution_x = width
    scene.render.resolution_y = height
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = "PNG"
    scene.render.image_settings.color_mode = "RGBA"
    scene.view_settings.view_transform = "Khronos PBR Neutral"
    return scene


def surfaces(finishes):
    materials = {}
    for key, finish in finishes.items():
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
    return materials


def paint(obj, mapped, base, root):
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
    material = base.copy()
    nodes = material.node_tree.nodes
    image = nodes.new("ShaderNodeTexImage")
    image.image = bpy.data.images.load(f"{root}/{mapped['url']}")
    image.extension = "REPEAT"
    material.node_tree.links.new(image.outputs["Color"], nodes["Principled BSDF"].inputs["Base Color"])
    return material


def light(scene, data, size):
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


def engine(scene, quality, samples):
    if quality == "cycles":
        prefs = bpy.context.preferences.addons["cycles"].preferences
        prefs.compute_device_type = "METAL"
        prefs.get_devices()
        for device in prefs.devices:
            device.use = device.type == "METAL"
        scene.render.engine = "CYCLES"
        scene.cycles.device = "GPU"
        scene.cycles.samples = int(samples or 128)
        scene.cycles.use_adaptive_sampling = False
        scene.cycles.use_denoising = True
        scene.cycles.denoiser = "OPENIMAGEDENOISE"
        scene.cycles.denoising_use_gpu = True
        scene.cycles.seed = 7
    else:
        scene.render.engine = "BLENDER_EEVEE"
        scene.eevee.taa_render_samples = int(samples or 64)
        scene.eevee.use_raytracing = True


def curves(obj):
    action = obj.animation_data.action
    if hasattr(action, "fcurves"):
        return list(action.fcurves)
    slot = obj.animation_data.action_slot
    return [curve for layer in action.layers for strip in layer.strips for curve in strip.channelbag(slot).fcurves]
