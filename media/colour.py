import cv2
import numpy as np

LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)
PIVOT = 0.45
SKIN_HUE = 54.0


def to_lab(rgb):
    shape = rgb.shape
    flat = np.clip(rgb, 0, 1).astype(np.float32).reshape(-1, 1, 3)
    return cv2.cvtColor(flat, cv2.COLOR_RGB2LAB).reshape(shape)


def hue(lab):
    return float(np.degrees(np.arctan2(lab[..., 2], lab[..., 1])))


def balance(temperature, tint):
    gains = np.exp(np.array([0.26 * temperature, -0.16 * tint, -0.34 * temperature], np.float64))
    return (gains / float(gains @ LUMA)).astype(np.float32)


def graded(rgb, grade, extra=0.0):
    light = np.power(np.clip(rgb, 0, 1), 2.4) * balance(grade["temperature"], grade["tint"]) * 2 ** (grade["exposure"] + extra)
    peak = light.max(axis=-1, keepdims=True)
    knee = 0.62 - 0.22 * grade["highlights"]
    roof = max(1.02, 2 ** (grade["exposure"] + extra) * float(balance(grade["temperature"], grade["tint"]).max()))
    slope = (roof - knee) / (0.97 - knee)
    reach = np.clip((peak - knee) / (roof - knee), 0, 1)
    soft = knee + (0.97 - knee) * reach * slope / (1 + reach * (slope - 1))
    light = light * np.where(peak > knee, soft / np.maximum(peak, 1e-6), 1)
    value = np.power(np.clip(light, 0, 1), 1 / 2.4)
    flat = (value @ LUMA)[..., None]
    grey = flat + grade["contrast"] * 4 * flat * (1 - flat) * (flat - PIVOT)
    value = value * grey / np.maximum(flat, 1e-4)
    return np.clip(grey + (value - grey) * grade["saturation"], 0, 1)


def skin_of(frame, box):
    top, bottom, left, right, eyes, mouth = box
    width = right - left
    patch = frame[int(eyes + 0.1 * (mouth - eyes)) : int(mouth), int(left + 0.22 * width) : int(right - 0.22 * width)]
    if patch.size < 300:
        return None
    pixels = patch.reshape(-1, 3)
    lab = to_lab(pixels)
    angle = np.degrees(np.arctan2(lab[:, 2], lab[:, 1]))
    chroma = np.hypot(lab[:, 1], lab[:, 2])
    good = (lab[:, 0] > 20) & (lab[:, 0] < 97) & (angle > 10) & (angle < 95) & (chroma > 6)
    return np.median(pixels[good], axis=0) if good.sum() > 100 else None


def wall_of(frame, box):
    small = cv2.resize(frame, (180, 320), interpolation=cv2.INTER_AREA)
    if box is not None:
        sx, sy = 180 / frame.shape[1], 320 / frame.shape[0]
        small[int(box[0] * sy) : int(box[1] * sy), int(box[2] * sx) : int(box[3] * sx)] = 0
    lab = to_lab(small.reshape(-1, 3))
    pale = (lab[:, 0] > 70) & (np.hypot(lab[:, 1], lab[:, 2]) < 34)
    return np.median(small.reshape(-1, 3)[pale], axis=0) if pale.mean() > 0.08 else None


def frames_at(path, times):
    clip = cv2.VideoCapture(str(path))
    fps = clip.get(cv2.CAP_PROP_FPS) or 30
    found = {}
    for index in sorted({int(round(t * fps)) for t in times}):
        clip.set(cv2.CAP_PROP_POS_FRAMES, index)
        ok, frame = clip.read()
        if ok:
            found[index / fps] = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    return found


def nearest_box(track, time):
    rows = [row for row in track["samples"] if len(row) == 7]
    if not rows:
        return None
    best = min(rows, key=lambda row: abs(row[0] - time))
    return best[1:] if abs(best[0] - time) < 0.5 else None
