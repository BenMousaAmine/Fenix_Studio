import argparse
import difflib
import json
import os
import unicodedata
import wave
from pathlib import Path

import mlx_whisper
import numpy as np

MODEL = os.path.expanduser(os.environ.get("FENIX_WHISPER_MODEL", "~/.cache/mlxw-turbo"))
RATE = 48000
STEP = 0.01
LEAD = 0.12
TAIL = 0.28
LEVEL = -20.0
PEAK = 0.89
LONGEST = 0.3


def load(path):
    with wave.open(str(path)) as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2 or w.getframerate() != RATE:
            raise SystemExit(f"{path} must be 16-bit mono at {RATE} Hz")
        return np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768


def save(path, x):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def levels(x):
    n = int(STEP * RATE)
    k = len(x) // n
    frames = x[: k * n].reshape(k, n)
    return 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1)) + 1e-9)


def clean(x, name):
    db = levels(x)
    if len(db) < 10 or db.max() < -50:
        raise SystemExit(f"{name}: nothing can be heard")
    floor = np.percentile(db, 10)
    threshold = max(floor + 10, db.max() - 38) if floor < db.max() - 20 else db.max() - 30
    loud = np.where(db > threshold)[0]
    runs = [i for i in loud if (db[max(0, i - 3): i + 4] > threshold).sum() >= 4]
    if not runs:
        raise SystemExit(f"{name}: no speech found")
    n = int(STEP * RATE)
    a = max(0, runs[0] * n - int(0.06 * RATE))
    b = min(len(x), (runs[-1] + 1) * n + int(0.12 * RATE))
    y = x[a:b].copy()
    active = db[loud]
    gain = 10 ** ((LEVEL - 10 * np.log10(np.mean(10 ** (active / 10)))) / 20)
    y *= min(gain, PEAK / max(float(np.abs(y).max()), 1e-6))
    ramp = int(0.02 * RATE)
    y[:ramp] *= np.linspace(0, 1, ramp)
    y[-ramp:] *= np.linspace(1, 0, ramp)
    return y


def tighten(x):
    db = levels(x)
    n = int(STEP * RATE)
    quiet = db < max(db.max() - 34, -52)
    ramp = int(0.01 * RATE)
    out = []
    at = 0
    i = 0
    while i < len(quiet):
        if not quiet[i]:
            i += 1
            continue
        j = i
        while j < len(quiet) and quiet[j]:
            j += 1
        if i > 0 and j < len(quiet) and (j - i) * STEP > LONGEST:
            keep = int(LONGEST / 2 * RATE)
            left = x[at: i * n + keep].copy()
            left[-ramp:] *= np.linspace(1, 0, ramp)
            out.append(left)
            at = j * n - keep
            x[at: at + ramp] *= np.linspace(0, 1, ramp)
        i = j
    out.append(x[at:])
    return np.concatenate(out)


def norm(word):
    plain = unicodedata.normalize("NFD", word.lower())
    return "".join(c for c in plain if c.isalnum())


def hear(x, language, hint):
    kernel = np.ones(RATE // 16000, dtype=np.float32) / (RATE // 16000)
    thin = np.convolve(x, kernel, mode="same")[:: RATE // 16000].astype(np.float32)
    result = mlx_whisper.transcribe(
        thin, path_or_hf_repo=MODEL, language=language, word_timestamps=True, initial_prompt=hint,
        condition_on_previous_text=False, temperature=(0.0, 0.2, 0.4),
    )
    return [(w["word"].strip(), float(w["start"]), float(w["end"])) for seg in result["segments"] for w in seg.get("words", []) if w["word"].strip()]


def align(text, heard, seconds):
    tokens = [token for token in text.split() if norm(token)]
    a = [norm(token) for token in tokens]
    b = [norm(word) for word, _, _ in heard]
    times = [None] * len(tokens)
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == "equal" or (op == "replace" and i2 - i1 == j2 - j1):
            for k in range(i2 - i1):
                times[i1 + k] = (heard[j1 + k][1], heard[j1 + k][2])
        elif op == "replace":
            lo, hi = heard[j1][1], heard[j2 - 1][2]
            sizes = np.cumsum([0] + [max(1, len(w)) for w in a[i1:i2]])
            for k in range(i2 - i1):
                times[i1 + k] = (lo + (hi - lo) * sizes[k] / sizes[-1], lo + (hi - lo) * sizes[k + 1] / sizes[-1])
    i = 0
    while i < len(times):
        if times[i] is not None:
            i += 1
            continue
        j = i
        while j < len(times) and times[j] is None:
            j += 1
        lo = times[i - 1][1] if i > 0 else 0.0
        hi = times[j][0] if j < len(times) else seconds
        sizes = np.cumsum([0] + [max(1, len(w)) for w in a[i:j]])
        for k in range(j - i):
            times[i + k] = (lo + (hi - lo) * sizes[k] / sizes[-1], lo + (hi - lo) * sizes[k + 1] / sizes[-1])
        i = j
    out = []
    last = 0.0
    for token, (start, end) in zip(tokens, times):
        start = min(max(start, last), seconds)
        end = min(max(end, start + 0.04), seconds)
        out.append({"word": token, "start": start, "end": end})
        last = start
    matched = sum(1 for word in a if word in set(b)) / max(1, len(a))
    return out, matched


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("script")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    source = Path(args.script)
    script = json.loads(source.read_text())
    language = script["language"]
    lines = script["lines"]
    spoken = [line for line in lines if line["text"].strip()]
    timed = []
    segments = []
    doubts = []

    if script.get("whole"):
        text = " ".join(line["text"].strip() for line in spoken)
        voice = clean(load(source.parent / script["whole"]), "the recording")
        seconds = len(voice) / RATE
        words, matched = align(text, hear(voice, language, text), seconds)
        if matched < 0.7:
            doubts.append({"line": "all", "matched": round(matched, 2)})
        track = np.concatenate([np.zeros(int(LEAD * RATE), dtype=np.float32), voice])
        for word in words:
            word["start"] += LEAD
            word["end"] += LEAD
        at = 0
        groups = []
        for line in spoken:
            count = sum(1 for token in line["text"].split() if norm(token))
            groups.append((line, words[at: at + count]))
            at += count
        starts = {line["id"]: group[0]["start"] for line, group in groups if group}
        ends = {line["id"]: group[-1]["end"] for line, group in groups if group}
        total = max(LEAD + seconds + TAIL, 0)
        cursor = 0.0
        for index, line in enumerate(lines):
            following = [starts[item["id"]] for item in lines[index + 1:] if item["id"] in starts]
            end = max(cursor + 0.2, following[0] - LEAD) if following else total
            if line["id"] not in starts and following:
                end = cursor + 0.2
            timed.append({"id": line["id"], "from": cursor, "to": end, "start": starts.get(line["id"]), "end": ends.get(line["id"])})
            cursor = end
        segments = [{"text": line["text"].strip(), "words": group} for line, group in groups if group]
        length = total
        track = np.concatenate([track, np.zeros(max(0, int(total * RATE) - len(track)), dtype=np.float32)])
    else:
        pieces = []
        cursor = 0.0
        for line in lines:
            planned = max(0.2, float(line["to"]) - float(line["from"]))
            text = line["text"].strip()
            if not text:
                timed.append({"id": line["id"], "from": cursor, "to": cursor + planned, "start": None, "end": None})
                cursor += planned
                continue
            voice = clean(load(source.parent / line["take"]), f"line {line['id']}")
            if script.get("speaker"):
                voice = tighten(voice)
            seconds = len(voice) / RATE
            words, matched = align(text, hear(voice, language, text), seconds)
            if matched < 0.7:
                doubts.append({"line": line["id"], "matched": round(matched, 2)})
            start = cursor + LEAD
            for word in words:
                word["start"] += start
                word["end"] += start
            pieces.append((start, voice))
            segments.append({"text": text, "words": words})
            span = max(planned, LEAD + seconds + TAIL)
            timed.append({"id": line["id"], "from": cursor, "to": cursor + span, "start": start, "end": start + seconds})
            cursor += span
        length = cursor
        track = np.zeros(int(round(length * RATE)), dtype=np.float32)
        for start, voice in pieces:
            a = int(round(start * RATE))
            b = min(len(track), a + len(voice))
            track[a:b] += voice[: b - a]

    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    save(out / "voice.wav", track)
    for segment in segments:
        for word in segment["words"]:
            word["start"] = round(word["start"], 3)
            word["end"] = round(word["end"], 3)
        segment["start"] = segment["words"][0]["start"]
        segment["end"] = segment["words"][-1]["end"]
    (out / "words.json").write_text(json.dumps({"language": language, "text": " ".join(s["text"] for s in segments), "segments": segments}, ensure_ascii=False, indent=1) + "\n")
    tidy = [{key: (round(value, 3) if isinstance(value, float) else value) for key, value in item.items()} for item in timed]
    (out / "timing.json").write_text(json.dumps({"duration": round(length, 3), "lines": tidy}, indent=1) + "\n")
    print(json.dumps({"duration": round(length, 3), "words": sum(len(s["words"]) for s in segments), "doubts": doubts}))


main()
