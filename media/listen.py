import os
import sys

import mlx_whisper

MODEL = os.path.expanduser(os.environ.get("FENIX_WHISPER_MODEL", "~/.cache/mlxw-turbo"))

for audio in sys.argv[1:]:
    heard = mlx_whisper.transcribe(audio, path_or_hf_repo=MODEL, condition_on_previous_text=False, temperature=(0.0, 0.2, 0.4))
    print("TEXT " + " ".join(heard["text"].split()))
