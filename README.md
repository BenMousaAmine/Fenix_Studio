<div align="center">

# Fenix Studio

**Record yourself talking. Get back an edited vertical video.**

Fenix Studio cuts the silences, writes the captions and puts every graphic on the word that needs it.
No camera? It makes the whole video in 3D.

[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-2ee6d6)](LICENSE)
![Node.js 24+](https://img.shields.io/badge/node-24%2B-43853d)
![Status: early](https://img.shields.io/badge/status-early%2C%20moving%20fast-f59e0b)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-a78bfa)](#contributing)

<img src="docs/media/hero.webp" alt="Left: a raw take with silences and a false start marked in red. Center: the same take edited, with captions and graphics. Right: a 3D video of a drone coming apart." width="900">

[Try it](#try-it) · [Your own footage](#edit-your-own-footage) · [3D videos](#no-footage-go-3d) · [Studio](#studio) · [Contribute](#contributing)

</div>

Every frame above comes from the examples in this repository. The presenter is drawn and the voice is generated, so you
can rebuild it yourself. The kit found the silences on its own; the false start took one edit in `cut.json`.

## Why it is different

Many AI video tools give you a file you cannot change. Others let the AI write animation code, and every video is a new
gamble. Here Claude writes **one JSON file, the plan**, and the kit does the rest.

```json
{ "at": { "word": 6, "text": "Long" }, "layout": "split", "scene": "list" }
```

*When I say "Long", show the checklist above me.*

- **You can change anything.** A shot, a caption or a title is one line. No timeline to rebuild.
- **It follows your voice.** Times are words, not seconds. Cut a sentence and the graphics move with it.
- **It checks its own work.** Text too small, a graphic off screen, a subject too tiny: the kit measures the real frames
  and refuses to pass them.
- **It runs on your computer.** Your recordings are not uploaded to a video service. Claude reads the transcript and
  looks at still frames.

## Try it

You need [Node.js 24+](https://nodejs.org) and [FFmpeg](https://ffmpeg.org).

```sh
git clone https://github.com/BenMousaAmine/Fenix_Studio.git
cd Fenix_Studio
npm install

npm run fenix -- build examples/talking-head/plan.json
npm run fenix -- render examples/talking-head/build --output talking-head.mp4
```

Now open `examples/talking-head/plan.json`, change a title, and build again.

## Edit your own footage

```sh
npm run fenix -- prepare my-video.mov --out projects/my-video --lang en
```

`prepare` turns a phone recording into something ready to edit:

| Step | What happens |
|---|---|
| **Colour** | iPhone HDR becomes clean SDR |
| **Cut** | Silences, noise and repeated starts are proposed as cuts. `cut.json` lists them, so you can change any of them |
| **Words** | Each word gets its exact time |
| **Face** | Tracked, so captions and graphics stay off it |
| **Cutout** | With `--matte`, titles can go behind your head |

Then you, or Claude, choose the shots:

| On screen | Good for |
|---|---|
| **You, with a slow zoom** | Opening lines, opinions |
| **You below, graphics above** | Checklists, counters, notifications, notes, comments |
| **Graphics full screen** | Chapters, comparisons, big statements |
| **You in front of a 3D title** | The line people should remember |

Transcription uses MLX, so this step needs a Mac with Apple Silicon and the [Python tools](#python-tools).

![Frames of the talking-head example](examples/talking-head/preview.jpg)

## No footage? Go 3D

Describe a product and see it open up, piece by piece, with close-ups and labels. Models are written as code or imported
from STEP and GLB files. Three.js draws the preview, Blender can render the final version from the same plan.

```sh
npm run fenix -- build examples/drone/plan.json
npm run fenix -- render examples/drone/build --output drone.mp4
```

## Studio

Prefer a window to a terminal? Studio is a local web app, in English, Italian and French.

<img src="docs/media/studio.webp" alt="Studio editing a 3D video of a hammer drill: the director's work on the left, the video in the center, the choice behind each shot on the right, the timeline with real frames below" width="900">

Describe the video and a small crew gets to work: a writer, a director, a 3D modeller, a director of photography and a
critic who watches the result and sends it back if it is not good enough. You talk to them in chat, comment on a frame,
and export for Reels, TikTok and Shorts.

```sh
cd studio
npm install
npm run dev
```

Open http://localhost:3200. The crew runs on [Claude Code](https://claude.com/claude-code), which must be installed and
signed in.

## How it works

```mermaid
flowchart LR
  A[Your recording] --> B[prepare<br>cut, words, face]
  I[An idea] --> C
  B --> C[plan.json<br>written by you or Claude]
  C --> D[build]
  D --> E{check<br>real frames}
  E -- defects --> C
  E -- passed --> F[Reels, TikTok, Shorts]
```

<details>
<summary><b>All commands</b></summary>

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

</details>

<details>
<summary><b id="python-tools">Python tools</b></summary>

The examples need no Python. The other tools each use their own virtual environment, so you install only what you need.

| Used for | Packages | Default path | Variable |
|---|---|---|---|
| Faces, HDR, `look`, `measure`, `check` | `numpy`, `opencv-python` | `~/.venvs/media` | `FENIX_PYTHON_MEDIA` |
| Transcription | `mlx-whisper` | `~/.venvs/mlxw` | `FENIX_PYTHON_WHISPER` |
| Speaker cutout | `torch`, `torchvision`, `transformers`, `timm`, `einops`, `kornia`, `opencv-python-headless` | `~/.venvs/fenix-matte` | `FENIX_PYTHON_MATTE` |
| 3D models | `build123d`, `pillow` | `~/.venvs/fenix-cad` | `FENIX_PYTHON_CAD` |
| Generated voices | `mlx-audio` | `~/.venvs/fenix-voice` | `FENIX_PYTHON_VOICE` |

Each variable points to the Python executable of the environment. Transcription and voices also need their model on disk:
`FENIX_WHISPER_MODEL` (default `~/.cache/mlxw-turbo`) and `FENIX_VOICE_MODEL` (default
`~/.cache/fenix-voice/qwen3-tts-1.7b-custom`).

</details>

<details>
<summary><b>Music and sound effects</b></summary>

The audio files are not in this repository, because their licence does not allow sharing them.
`library/music/manifest.json` and `library/sfx/manifest.json` list each file with its source on Mixkit: download them into
the same folders, or point `FENIX_LIBRARY` to your own library with the same structure. A plan that uses a missing sound
does not build.

</details>

<details>
<summary><b>What is in each folder</b></summary>

| Folder | Content |
|---|---|
| `kit/` | Plan format, compiler, scenes, measures, export, command line |
| `media/` | Python tools for footage, voice, 3D models and Blender |
| `studio/` | The web app, built with Next.js |
| `library/` | Lists of music and sound effects |
| `docs/` | [Plan guide](docs/plan-guide.md), [list of scenes](docs/guides/scenes.md) and the guides the crew reads |
| `examples/` | Sample plans |
| `tests/` | Run them with `npm test` |

</details>

## Contributing

Fenix Studio is young, at version 0.1, and the plan format can still change. This is a good moment to shape it. Help is
most useful here:

- **Linux and Windows.** Transcription and voices run only on Apple Silicon today. A second engine would open the project
  to everyone.
- **Sounds that can be shared.** Music and effects under CC0 or a similar licence, so that examples have audio from the
  first run.
- **New scenes.** Each scene is one file in `kit/scenes/` with an entry in `kit/catalog/fenix.ts`.
- **Setup.** One command that prepares the Python tools.
- **Your videos.** Made something? Open an issue and show it, with the plan if you can.

Found a bug or have an idea? [Open an issue](https://github.com/BenMousaAmine/Fenix_Studio/issues). Before a pull request,
run `npm run typecheck` and `npm test`.

If this is useful to you, a star helps other people find it.

## License

Copyright (C) 2026 Amine Ben Moussa.

Fenix Studio is free software under the [GNU Affero General Public License, version 3](LICENSE). If you distribute a
modified version, or let people use one over a network, you must share its source code under the same license.

Built on [HyperFrames](https://www.npmjs.com/package/hyperframes) (Apache-2.0) and [Three.js](https://threejs.org) (MIT).
Third-party parts keep their own licenses: see [media/NOTICE](media/NOTICE), `kit/assets/fonts/` and
`kit/assets/hdri/MANIFEST.json`.
