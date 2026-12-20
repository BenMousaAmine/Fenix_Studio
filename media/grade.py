import argparse
import json
from pathlib import Path

import numpy as np

from colour import SKIN_HUE, frames_at, graded, hue, nearest_box, skin_of, to_lab, wall_of

SIZE = 33
EASY = 7.0
LIGHT = (52.0, 74.0)
CHROMA = (16.0, 30.0)
DRIFT = 0.4
KEYS = ("exposure", "temperature", "tint", "highlights", "contrast", "saturation", "vignette", "sharpen")
PLAIN = {"exposure": 0.0, "temperature": 0.0, "tint": 0.0, "highlights": 0.0, "contrast": 0.0, "saturation": 1.0, "vignette": 0.0, "sharpen": 0.0}


def look_of(colour):
    lab = to_lab(colour[None])[0]
    return float(lab[0]), hue(lab), float(np.hypot(lab[1], lab[2]))


def white_balance(skin, wall):
    best, chosen = None, (0.0, 0.0)
    for temperature in np.arange(-1, 1.01, 0.05):
        for tint in np.arange(-0.6, 0.61, 0.1):
            grade = {**PLAIN, "temperature": float(temperature), "tint": float(tint)}
            cost = 0.05 * temperature**2 + 0.3 * tint**2
            if skin is not None:
                _, angle, chroma = look_of(graded(skin, grade))
                cost += 2 * (max(0.0, abs(angle - SKIN_HUE) - EASY) / 8) ** 2 + 2 * (max(0.0, chroma - CHROMA[1]) / 8) ** 2
            if wall is not None:
                lab = to_lab(graded(wall, grade)[None])[0]
                cost += 0.35 * (max(0.0, float(np.hypot(lab[1], lab[2] - 4)) - 3) / 10) ** 2
            if best is None or cost < best:
                best, chosen = cost, (float(temperature), float(tint))
    return chosen


def towards(value, low, high):
    return low - value if value < low else high - value if value > high else 0.0


def light_step(skin, grade, change):
    if skin is None or change == 0:
        return 0.0
    steps = np.arange(-1.2, 1.21, 0.05)
    target = look_of(graded(skin, grade))[0] + change
    return float(min(steps, key=lambda step: abs(look_of(graded(skin, {**grade, "exposure": float(step)}))[0] - target)))


def describe(frames, track, grade, extras):
    blown, lights, hues, depths = [], [], [], []
    for (time, frame), extra in zip(frames.items(), extras):
        seen = graded(frame[::3, ::3], grade, extra)
        blown.append(float((seen.max(axis=2) >= 0.985).mean()))
        box = nearest_box(track, time)
        skin = skin_of(frame, box) if box else None
        if skin is not None:
            light, angle, chroma = look_of(graded(skin, grade, extra))
            lights.append(light)
            hues.append(angle)
            depths.append(chroma)
    if not lights:
        return {"blown": float(np.median(blown))}
    return {"blown": float(np.median(blown)), "skin_light": float(np.median(lights)), "skin_hue": float(np.median(hues)), "skin_chroma": float(np.median(depths)), "skin_spread": float((max(lights) - min(lights)) / np.median(lights))}


def merge(auto, adjust):
    return {key: float(adjust.get(key, auto[key])) for key in KEYS}


def automatic(frames, track, sharpness):
    skins = [skin for time, frame in frames.items() if (box := nearest_box(track, time)) and (skin := skin_of(frame, box)) is not None]
    walls = [wall for time, frame in frames.items() if (wall := wall_of(frame, nearest_box(track, time))) is not None]
    skin = np.median(skins, axis=0) if skins else None
    wall = np.median(walls, axis=0) if walls else None
    grade = dict(PLAIN)
    grade["temperature"], grade["tint"] = white_balance(skin, wall)
    sample = np.concatenate([frame[::8, ::8].reshape(-1, 3) for frame in frames.values()])
    over = float((graded(sample, grade).max(axis=1) >= 0.97).mean())
    grade["highlights"] = float(np.clip(over / 0.12, 0, 1))
    if skin is not None:
        grade["exposure"] = light_step(skin, grade, towards(look_of(graded(skin, grade))[0], *LIGHT))
    lightness = to_lab(graded(sample, grade))[:, 0]
    grade["contrast"] = float(np.clip((82 - (np.percentile(lightness, 95) - np.percentile(lightness, 5))) / 60, 0.06, 0.32))
    if skin is not None:
        _, _, chroma = look_of(graded(skin, grade))
        grade["saturation"] = float(np.clip((chroma + towards(chroma, *CHROMA)) / max(chroma, 1), 0.82, 1.18))
    grade["vignette"] = 0.16
    grade["sharpen"] = 0.25 if sharpness is None else float(np.clip(0.75 - sharpness / 900, 0.15, 0.7))
    return {key: round(value, 3) for key, value in grade.items()}


def cube(path, grade, extra):
    axis = np.linspace(0, 1, SIZE, dtype=np.float32)
    b, g, r = np.meshgrid(axis, axis, axis, indexing="ij")
    out = graded(np.stack([r, g, b], -1).reshape(-1, 3), grade, extra)
    with open(path, "w", encoding="utf-8") as handle:
        handle.write(f'TITLE "fenix grade"\nLUT_3D_SIZE {SIZE}\n')
        np.savetxt(handle, out, fmt="%.6f")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("job")
    job = json.loads(Path(ap.parse_args().job).read_text())
    track, spans, fps = job["face"], job["keeps"], job["fps"]
    times, owners = [], []
    for index, (start, end) in enumerate(spans):
        for share in (0.2, 0.5, 0.8) if len(spans) < 6 else (0.3, 0.7):
            times.append((start + (end - start) * share) / fps)
            owners.append(index)
    frames = frames_at(job["master"], times)
    seen = list(frames)
    part = [min(range(len(times)), key=lambda k: abs(times[k] - time)) for time in seen]
    auto = automatic(frames, track, job.get("sharpness"))
    grade = merge(auto, job.get("adjust", {}))
    lights = {}
    for time, k in zip(seen, part):
        box = nearest_box(track, time)
        skin = skin_of(frames[time], box) if box else None
        if skin is not None:
            lights.setdefault(owners[k], []).append(skin)
    everyone = [skin for group in lights.values() for skin in group]
    steps = [0.0] * len(spans)
    if everyone:
        middle = look_of(graded(np.median(everyone, axis=0), grade))[0]
        for index, group in lights.items():
            own = np.median(group, axis=0)
            change = middle - look_of(graded(own, grade))[0]
            options = np.arange(-DRIFT, DRIFT + 0.01, 0.02)
            steps[index] = round(float(min(options, key=lambda step: abs(look_of(graded(own, grade, float(step)))[0] - middle))) if abs(change) > 0.3 else 0.0, 3)
    out = Path(job["out"])
    out.mkdir(parents=True, exist_ok=True)
    for index, step in enumerate(steps):
        cube(out / f"grade-{index:02d}.cube", grade, step)
    extras = [steps[owners[k]] for k in part]
    print(json.dumps({"auto": auto, "steps": steps, "before": describe(frames, track, PLAIN, [0.0] * len(seen)), "after": describe(frames, track, grade, extras)}))


if __name__ == "__main__":
    main()
