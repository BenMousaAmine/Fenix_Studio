# Fenix Studio

Fenix Studio turns a raw talking-head recording, or just an idea, into a finished vertical video with motion graphics,
3D scenes, captions and sound.

The AI never writes HTML or animation code. It writes one JSON file, the plan: which shot, which scene, which text, on
which word. The kit checks the plan, builds it, measures the frames and renders the video.

![Frames of the drone example](examples/drone/preview.jpg)

## What it does

- **Footage**: HDR to SDR, transcription, false starts and noise removed, face tracking, speaker cutout.
- **Scenes**: titles, counters, checklists, comparisons, notifications, phones and 3D assemblies, animated on the spoken word.
- **3D models**: written as build123d scripts or imported from STEP and GLB, with exploded views and automatic camera work.
- **Two 3D qualities**: Three.js for previews and fast renders, Blender (EEVEE or Cycles) for the final finish.
- **Checks**: text size, empty space, subject size and close-ups are measured on the real frames against fixed standards.
- **Studio**: a local web app (English, Italian, French) where a crew of Claude sessions writes, directs, shoots and reviews.

## Requirements

- Node.js 24 or later
- FFmpeg
- macOS on Apple Silicon for transcription and generated voices, which use MLX. It is the only platform tested so far.
- [Claude Code](https://claude.com/claude-code), signed in, for the crew in Studio
- Optional: Blender, for the final 3D finish

## Quick start

```sh
git clone https://github.com/BenMousaAmine/Fenix_Studio.git
cd Fenix_Studio
npm install
npm run fenix -- build examples/drone/plan.json
npm run fenix -- render examples/drone/build --output drone.mp4
```

This example needs no footage, sound or Python.

## Studio

```sh
cd studio
npm install
npm run dev
```

Open http://localhost:3200. Your videos stay on your computer in `projects/`, which git ignores. What you ask the crew
to do is sent to Claude through Claude Code.

## Commands

Run them with `npm run fenix -- <command>`.

| Command | What it does |
|---|---|
| `prepare <video> --out <dir>` | Cuts and transcribes a recording |
| `build <plan.json>` | Checks the plan and builds the video project |
| `check <build>` | Looks for errors in the build and in its frames |
| `look <build>` | Makes one picture with the main frames |
| `measure <build>`, `review <build> --out <file>` | Measure the frames and list the defects |
| `render <build>` | Renders the video |
| `finish <plan.json> --quality eevee\|cycles` | Renders the 3D scenes in Blender |
| `export <plan.json> --out <dir>` | Exports for Reels, TikTok and Shorts |
| `cad <model> --out <dir>` | Makes a 3D model from a script, a STEP or a GLB file |

The plan format is described in [docs/plan-guide.md](docs/plan-guide.md), the scenes in
[docs/guides/scenes.md](docs/guides/scenes.md).

## Python environments

Each group of tools runs in its own virtual environment, so you only install what you use.

| Used for | Packages | Default path | Variable |
|---|---|---|---|
| Faces, HDR, `look`, `measure`, `check` | `numpy`, `opencv-python` | `~/.venvs/media` | `FENIX_PYTHON_MEDIA` |
| Transcription | `mlx-whisper` | `~/.venvs/mlxw` | `FENIX_PYTHON_WHISPER` |
| Speaker cutout | `torch`, `torchvision`, `transformers`, `timm`, `einops`, `kornia`, `opencv-python-headless` | `~/.venvs/fenix-matte` | `FENIX_PYTHON_MATTE` |
| 3D models | `build123d`, `pillow` | `~/.venvs/fenix-cad` | `FENIX_PYTHON_CAD` |
| Generated voices | `mlx-audio` | `~/.venvs/fenix-voice` | `FENIX_PYTHON_VOICE` |

The variables point to the Python executable of the environment. Transcription and voices also need their model on disk:
`FENIX_WHISPER_MODEL` (default `~/.cache/mlxw-turbo`) and `FENIX_VOICE_MODEL` (default
`~/.cache/fenix-voice/qwen3-tts-1.7b-custom`).

## Music and sound effects

The audio files are not in this repository, because their licence does not allow sharing them. `library/music/manifest.json`
and `library/sfx/manifest.json` list each file with its source on Mixkit: download them into the same folders, or point
`FENIX_LIBRARY` to your own library with the same structure. A plan that uses a missing sound does not build.

## Repository

| Folder | Content |
|---|---|
| `kit/` | Plan format, compiler, scenes, measures, export, command line |
| `media/` | Python tools for footage, voice, 3D models and Blender |
| `studio/` | The web app, built with Next.js |
| `library/` | Lists of music and sound effects |
| `docs/` | Plan guide and the guides each member of the crew reads |
| `examples/` | Sample plans |
| `tests/` | `npm test` |

## Status

Version 0.1, under active development. The plan format can still change.

## Third-party work

Rendering uses [HyperFrames](https://www.npmjs.com/package/hyperframes) (Apache-2.0) and
[Three.js](https://threejs.org) (MIT). Code adapted from other projects, models and voices are credited in
[media/NOTICE](media/NOTICE). Font licences are in `kit/assets/fonts/`, the origin of the studio light in
`kit/assets/hdri/MANIFEST.json`.

## License

Copyright (C) 2026 Amine Ben Moussa.

Fenix Studio is free software under the [GNU Affero General Public License, version 3](LICENSE). If you distribute a
modified version, or let people use one over a network, you must share its source code under the same license.
Third-party parts keep their own licenses.
