import json
import sys
import wave
from pathlib import Path

import cv2
import numpy as np

RATE = 16000
REACH = 0.5
FRAMES = 6
SMALL = (90, 160)


def sound(path):
    with wave.open(str(path)) as handle:
        return np.frombuffer(handle.readframes(handle.getnframes()), np.int16).astype(np.float32) / 32768


def sound_lag(mix, voice):
    size = min(len(mix), len(voice))
    mix, voice = mix[:size] - mix[:size].mean(), voice[:size] - voice[:size].mean()
    span = 1 << int(np.ceil(np.log2(2 * size)))
    link = np.fft.irfft(np.fft.rfft(mix, span) * np.conj(np.fft.rfft(voice, span)), span)
    reach = int(REACH * RATE)
    near = np.concatenate([link[-reach:], link[: reach + 1]])
    best = int(np.argmax(near)) - reach
    power = float(np.sqrt((mix**2).sum() * (voice**2).sum())) or 1.0
    return best / RATE, float(near.max()) / power


def movement(path, count):
    clip = cv2.VideoCapture(str(path))
    values, last = [], None
    while len(values) < count:
        ok, frame = clip.read()
        if not ok:
            break
        grey = cv2.resize(cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY), SMALL, interpolation=cv2.INTER_AREA).astype(np.float32)
        values.append(0.0 if last is None else float(np.abs(grey - last).mean()))
        last = grey
    return np.array(values, np.float32)


def picture_lag(final, plate, spans, fps):
    count = round(max(end for _, end in spans) * fps)
    seen, shot = movement(final, count), movement(plate, count + FRAMES)
    scores = {}
    for lag in range(-FRAMES, FRAMES + 1):
        left, right = [], []
        for start, end in spans:
            for k in range(round(start * fps) + 2, min(round(end * fps) - 1, len(seen))):
                if 0 < k - lag < len(shot):
                    left.append(seen[k])
                    right.append(shot[k - lag])
        if len(left) > 10:
            scores[lag] = float(np.corrcoef(left, right)[0, 1])
    best = max(scores, key=scores.get)
    return best, scores[best]


def main():
    job = json.loads(Path(sys.argv[1]).read_text())
    out = {}
    if job.get("mix") and job.get("voice"):
        out["sound_lag"], out["sound_match"] = sound_lag(sound(job["mix"]), sound(job["voice"]))
    if job.get("plate") and job.get("spans"):
        out["picture_lag"], out["picture_match"] = picture_lag(job["file"], job["plate"], job["spans"], job["fps"])
    print(json.dumps(out))


main()
