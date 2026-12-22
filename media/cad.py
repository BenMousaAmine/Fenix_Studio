import argparse
import json
import math
import runpy
import sys
from pathlib import Path

import numpy as np
from build123d import Compound, Unit, export_gltf, import_step

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "kit" / "cad"))

from cad_textures import bake

AXES = {"x": 0, "z": 1, "y": 2}
SHARP = math.radians(60)
TOUCH = 0.3
CLASH = 0.05


def bounds(shape):
    box = shape.bounding_box()
    low = [box.min.X / 1000, box.min.Z / 1000, -box.max.Y / 1000]
    high = [box.max.X / 1000, box.max.Z / 1000, -box.min.Y / 1000]
    return [round(v, 6) for v in low], [round(v, 6) for v in high]


def point(v):
    return [round(v[0] / 1000, 6), round(v[2] / 1000, 6), round(-v[1] / 1000, 6)]


def rigged(module, groups):
    joints = {}
    for group, joint in module.get("JOINTS", {}).items():
        if group not in groups or joint["parent"] not in groups:
            sys.exit(f"JOINTS: {group} -> {joint['parent']}: both must be groups of parts ({', '.join(sorted(groups))})")
        joints[group] = {"parent": joint["parent"], "at": point(joint["at"])}
    for group in joints:
        seen, step = {group}, joints[group]["parent"]
        while step in joints:
            if step in seen:
                sys.exit(f"JOINTS: {group} hangs from itself")
            seen.add(step)
            step = joints[step]["parent"]
    poses = {}
    for name, pose in module.get("POSES", {}).items():
        turns = {}
        for group, (x, y, z) in pose.get("turns", {}).items():
            if group not in groups:
                sys.exit(f"POSES.{name}: {group} is not a group of parts")
            turns[group] = [x, z, -y]
        poses[name] = {"turns": turns, "lift": round(pose.get("lift", 0) / 1000, 6)}
    return joints, poses


def creases(shape):
    _, triangles = shape.tessellate(0.05, 0.3)
    owners = {}
    for face in shape.faces():
        for edge in face.edges():
            middle = edge.position_at(0.5)
            key = (round(middle.X, 3), round(middle.Y, 3), round(middle.Z, 3), round(edge.length, 3))
            owners.setdefault(key, []).append((face, middle, edge.length))
    sharp = soft = 0.0
    for found in owners.values():
        if len(found) != 2:
            continue
        (one, middle, length), (other, _, _) = found
        try:
            angle = math.acos(max(-1.0, min(1.0, one.normal_at(middle).dot(other.normal_at(middle)))))
        except Exception:
            continue
        if angle > SHARP:
            sharp += length
        else:
            soft += length
    return len(triangles), sharp, soft


def texture(part, low, high, out, colors):
    surface = part.get("surface")
    if not surface:
        return None
    if isinstance(surface, str):
        surface = {"kind": surface}
    size = [high[i] - low[i] for i in range(3)]
    wrap = bool(surface.get("wrap", False))
    axis = AXES[surface["axis"]] if "axis" in surface else (int(np.argmax(size)) if wrap else int(np.argmin(size)))
    if wrap:
        others = [size[i] for i in range(3) if i != axis]
        aspect = math.pi * (others[0] + others[1]) / 2 / max(size[axis], 1e-9)
    else:
        u, v = {0: (2, 1), 1: (0, 2), 2: (0, 1)}[axis]
        aspect = size[u] / max(size[v], 1e-9)
    color = colors.get(part["material"], "#8a9099")
    image = bake(surface["kind"], color, min(8, max(0.125, aspect)), surface.get("text"), sum(map(ord, part["name"])))
    (out / "textures").mkdir(exist_ok=True)
    image.save(out / "textures" / f"{part['name']}.png")
    return {"file": f"textures/{part['name']}.png", "axis": axis, "wrap": wrap, "kind": surface["kind"]}


def contacts(parts):
    boxes = [part["shape"].bounding_box() for part in parts]
    near = lambda a, b: all(getattr(a.min, k) - TOUCH <= getattr(b.max, k) and getattr(b.min, k) - TOUCH <= getattr(a.max, k) for k in "XYZ")
    clashing, touched = [], set()
    for i in range(len(parts)):
        for j in range(i + 1, len(parts)):
            if not near(boxes[i], boxes[j]):
                continue
            one, other = parts[i]["shape"], parts[j]["shape"]
            try:
                shared = (one & other).volume
            except Exception:
                shared = 0
            if shared <= 0 and one.distance(other) > TOUCH:
                continue
            touched.update((i, j))
            if shared > CLASH * min(one.volume, other.volume):
                clashing.append([parts[i]["name"], parts[j]["name"], round(shared / min(one.volume, other.volume), 3)])
    floating = [parts[i]["name"] for i in range(len(parts)) if i not in touched] if len(parts) > 1 else []
    return clashing, floating


def imported(path):
    root = import_step(str(path))
    solids = list(root.solids())
    if not solids:
        sys.exit(f"{path} holds no solid")
    names = {}
    parts = []
    for k, solid in enumerate(sorted(solids, key=lambda item: -item.volume)):
        base = (getattr(solid, "label", "") or f"part_{k + 1}").lower().replace(" ", "_")
        names[base] = names.get(base, 0) + 1
        parts.append({"name": base if names[base] == 1 else f"{base}_{names[base]}", "shape": solid, "material": "plastic_grey"})
    return {"NAME": Path(path).stem, "parts": lambda params: parts}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("script")
    parser.add_argument("--out", required=True)
    parser.add_argument("--params", default="{}")
    parser.add_argument("--colors", default="{}")
    args = parser.parse_args()

    source = Path(args.script)
    module = imported(source) if source.suffix.lower() in (".step", ".stp") else runpy.run_path(args.script)
    if "parts" not in module:
        sys.exit(f"{args.script} must define parts(params) returning a list of dicts with name, shape and material")
    parts = module["parts"](json.loads(args.params))
    colors = json.loads(args.colors)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    names = set()
    children = []
    manifest = []
    triangles = sharp = soft = 0
    for part in parts:
        name = part["name"]
        if name in names:
            sys.exit(f"duplicate part name {name}")
        names.add(name)
        shape = part["shape"]
        if shape.volume <= 0:
            sys.exit(f"part {name} has no volume")
        shape.label = name
        children.append(shape)
        low, high = bounds(shape)
        count, hard, eased = creases(shape)
        triangles += count
        sharp += hard
        soft += eased
        entry = {"name": name, "group": part.get("group", name), "material": part["material"], "min": low, "max": high}
        mapped = texture(part, low, high, out, colors)
        if mapped:
            entry["texture"] = mapped
        manifest.append(entry)
    clashing, floating = contacts(parts)
    root = Compound(children=children)
    root.label = module.get("NAME", source.stem)
    ok = export_gltf(root, str(out / "model.glb"), unit=Unit.MM, binary=True, linear_deflection=0.08, angular_deflection=0.3)
    if not ok:
        sys.exit("glTF export failed")
    gate = {
        "triangles": triangles,
        "eased": round(soft / (sharp + soft), 3) if sharp + soft > 0 else 0,
        "materials": len({part["material"] for part in parts}),
        "surfaces": len([entry for entry in manifest if "texture" in entry]),
        "clashing": clashing,
        "floating": floating,
    }
    joints, poses = rigged(module, {entry["group"] for entry in manifest})
    rig = {**({"joints": joints} if joints else {}), **({"poses": poses} if poses else {})}
    (out / "parts.json").write_text(json.dumps({"name": root.label, "unit": "m", "parts": manifest, **rig, "gate": gate}, indent=1) + "\n")
    print(json.dumps({"parts": len(manifest), "groups": len({p["group"] for p in manifest}), "gate": gate}))


main()
