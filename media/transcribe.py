import argparse
import json
import os
import unicodedata
import wave
from pathlib import Path

import mlx_whisper
import numpy as np

MODEL = os.path.expanduser(os.environ.get("FENIX_WHISPER_MODEL", "~/.cache/mlxw-turbo"))
HALLUCINATIONS = (
    "grazie", "grazie a tutti", "grazie per la visione", "sottotitoli", "amara", "iscriviti", "a presto",
    "thank you", "thanks for watching", "you",
)
DECODE = dict(condition_on_previous_text=False, temperature=(0.0, 0.2, 0.4), no_speech_threshold=0.6, compression_ratio_threshold=2.2)
STEP = 0.02
GAP = 0.4
PAUSE = 0.1
MIN_CHUNK = 0.25
LEAD = 0.1
TAIL = 0.12
PAD = 0.05


def load(path: Path) -> tuple[np.ndarray, int]:
    with wave.open(str(path)) as w:
        if w.getnchannels() != 1 or w.getsampwidth() != 2:
            raise SystemExit(f"{path} must be 16-bit mono")
        sr = w.getframerate()
        x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
    return x, sr


def energy(x: np.ndarray, sr: int) -> np.ndarray:
    n = int(STEP * sr)
    k = len(x) // n
    frames = x[: k * n].reshape(k, n)
    return 20 * np.log10(np.sqrt((frames ** 2).mean(axis=1)) + 1e-9)


def silences(db: np.ndarray, thr: float, min_len: float) -> list[tuple[float, float]]:
    out = []
    start = None
    for i, v in enumerate(db):
        if v < thr and start is None:
            start = i
        elif v >= thr and start is not None:
            if (i - start) * STEP >= min_len:
                out.append((start * STEP, i * STEP))
            start = None
    if start is not None and (len(db) - start) * STEP >= min_len:
        out.append((start * STEP, len(db) * STEP))
    return out


def chunks(gaps: list[tuple[float, float]], dur: float) -> list[tuple[float, float]]:
    out = []
    cur = 0.0
    for a, b in gaps:
        if a > cur:
            out.append((cur, a))
        cur = b
    if dur > cur:
        out.append((cur, dur))
    return out


def norm(word: str) -> str:
    plain = unicodedata.normalize("NFD", word.lower())
    return "".join(c for c in plain if c.isalnum())


def distance(a: str, b: str) -> int:
    row = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        prev, row[0] = row[0], i
        for j, cb in enumerate(b, 1):
            prev, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, prev + (ca != cb))
    return row[-1]


def similar(a: str, b: str) -> bool:
    if a == b:
        return True
    if not a or not b or a[0] != b[0]:
        return False
    return distance(a, b) <= (1 if max(len(a), len(b)) < 6 else 2)


def repeated(left: list[str], right: list[str]) -> int:
    for n in range(min(len(left), 6), 0, -1):
        tail = left[-n:]
        if n < 2 and n < len(left):
            continue
        if not any(similar(tail[0], w) for w in right[:2]):
            continue
        window = right[: n + 2]
        pos = 0
        for w in tail:
            while pos < len(window) and not similar(w, window[pos]):
                pos += 1
            if pos == len(window):
                break
            pos += 1
        else:
            return n
    return 0


def is_noise(text: str) -> bool:
    t = text.lower().strip(" .,!?…")
    return t == "" or any(t == h or t.startswith(h + " ") for h in HALLUCINATIONS)


def transcribe(x: np.ndarray, sr: int, a: float, b: float, lang: str) -> tuple[str, list[dict]]:
    lo = max(0.0, a - PAD)
    chunk = x[int(lo * sr): int(min(len(x) / sr, b + PAD) * sr)]
    r = mlx_whisper.transcribe(chunk, path_or_hf_repo=MODEL, language=lang, word_timestamps=True, **DECODE)
    words = [
        {"word": w["word"].strip(), "start": round(lo + w["start"], 3), "end": round(lo + w["end"], 3),
         "probability": round(float(w.get("probability", 1.0)), 3)}
        for seg in r["segments"]
        for w in seg.get("words", [])
        if w["word"].strip()
    ]
    return r["text"].strip(), words


def cut_before(kept: dict, first: dict, pauses: list[tuple[float, float]]) -> float:
    options = [p for p in pauses if p[0] > kept["start"] and p[0] < first["end"] + 0.3]
    if not options:
        return first["start"]
    a, b = min(options, key=lambda p: abs(p[1] - first["start"]))
    return a + min(TAIL, (b - a) / 2)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--out", required=True)
    ap.add_argument("--lang", default="it")
    args = ap.parse_args()
    x, sr = load(Path(args.audio))
    dur = len(x) / sr
    db = energy(x, sr)
    p10, p90 = float(np.percentile(db, 10)), float(np.percentile(db, 90))
    thr = min(-30.0, max(-48.0, (p10 + p90) / 2))
    pauses = silences(db, thr, PAUSE)
    parts = []
    for a, b in chunks([p for p in pauses if p[1] - p[0] >= GAP], dur):
        if b - a < MIN_CHUNK:
            parts.append({"start": a, "end": b, "text": "", "status": "short", "words": []})
            continue
        text, words = transcribe(x, sr, a, b, args.lang)
        parts.append({"start": a, "end": b, "text": text, "status": "noise" if is_noise(text) else "keep", "words": words})
    live = [p for p in parts if p["status"] == "keep"]
    for left, right in zip(live, live[1:]):
        n = repeated([norm(w["word"]) for w in left["words"]], [norm(w["word"]) for w in right["words"]])
        if n == 0:
            continue
        if n == len(left["words"]):
            left["status"] = "restart"
            continue
        cut = cut_before(left["words"][-n - 1], left["words"][-n], pauses)
        left["status"] = "trimmed"
        left["cut"] = cut
        left["dropped"] = " ".join(w["word"] for w in left["words"][-n:])
        for w in left["words"][:-n]:
            w["end"] = round(min(w["end"], cut), 3)
        for w in left["words"][-n:]:
            w["start"] = round(max(w["start"], cut), 3)
            w["end"] = round(max(w["end"], w["start"]), 3)
    keeps = []
    for p in parts:
        if p["status"] not in ("keep", "trimmed"):
            continue
        a = max(0.0, p["start"] - LEAD)
        b = p["cut"] if p["status"] == "trimmed" else min(dur, p["end"] + TAIL)
        if keeps and a <= keeps[-1][1]:
            keeps[-1][1] = b
        else:
            keeps.append([a, b])
    out = {
        "duration": round(dur, 3),
        "threshold_db": round(thr, 1),
        "language": args.lang,
        "chunks": [
            {k: (round(v, 3) if isinstance(v, float) else v) for k, v in p.items() if k != "words"} for p in parts
        ],
        "keeps": [[round(a, 3), round(b, 3)] for a, b in keeps],
        "words": [w for p in parts for w in p["words"]],
    }
    Path(args.out).write_text(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
