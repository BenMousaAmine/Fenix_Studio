import json
import os
import sys
import wave
import zlib
from pathlib import Path

import mlx.core as mx
import numpy as np
from mlx_audio.tts.utils import load

MODEL = os.path.expanduser(os.environ.get("FENIX_VOICE_MODEL", "~/.cache/fenix-voice/qwen3-tts-1.7b-custom"))
LANGUAGES = {"it": "italian", "en": "english", "fr": "french"}


def save(path, x, rate):
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())


def main():
    job = json.loads(Path(sys.argv[1]).read_text())
    if not Path(MODEL).exists():
        sys.exit(f"the voice model is missing in {MODEL}")
    model = load(Path(MODEL))
    speakers = {name.lower(): name for name in model.get_supported_speakers()}
    speaker = speakers.get(job["speaker"].lower())
    if speaker is None:
        sys.exit(f"unknown voice {job['speaker']}: use one of {', '.join(sorted(speakers))}")
    for line in job["lines"]:
        mx.random.seed(zlib.crc32(f"{speaker}|{line['text']}|{line.get('seed', 0)}".encode()))
        parts = [np.array(result.audio, dtype=np.float32).reshape(-1) for result in model.generate_custom_voice(
            text=line["text"], speaker=speaker, language=LANGUAGES[job["language"]], instruct=job.get("style") or None,
        )]
        audio = np.concatenate(parts) if parts else np.zeros(0, dtype=np.float32)
        if len(audio) < model.sample_rate // 5:
            sys.exit(f"nothing was said for: {line['text']}")
        save(line["out"], audio, model.sample_rate)
        print(f"SPOKE {line['out']} {len(audio) / model.sample_rate:.2f}", flush=True)


main()
