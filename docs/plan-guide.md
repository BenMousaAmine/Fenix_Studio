# Writing a Fenix Studio plan

You edit a talking-head reel by writing one JSON file, `plan.json`. The kit does the rest: framing, panel size, safe
areas, caption timing, audio mix. Do not write HTML, CSS or code.

## Workflow

1. `npm run fenix -- prepare <video> --out <project>` makes `<project>/input/` and `<project>/cut.json`.
2. Read `<project>/input/transcript.txt` and `cut.json`. The transcript is all you need: each word is
   `index:word@start` (seconds on the cut timeline), `~` marks an uncertain word, `[t]` ends each line with the time
   its last word ends. `cut.json` lists the pieces kept from the raw video and what was dropped (false starts, noise).
   To change the cut, edit `cut.json` and run prepare again: word numbers and times change, so re-read the transcript.
   `prepare` also judges the take (`input/intake.json`: distance, light, echo, what to film again) and corrects its colour
   (`grade.json`). `fenix grade <project>` applies the `adjust` values of `grade.json` again and draws `look/grade.jpg`,
   before and after.
   `script.json` beside `cut.json` (`text`: what the person meant to say, `fixes`, `refused`) corrects the words and keeps
   their times; `fenix words <project>` applies it again without touching the video, and writes `input/corrections.json`.
3. Write `<project>/plan.json` once, completely.
4. `npm run fenix -- build <project>/plan.json` checks the plan and builds `<project>/build`. Every error names its
   path in the plan. Fix errors with small edits to `plan.json`, not by rewriting the file, and build again.
5. `npm run fenix -- check <project>/build` must say `passed` (0 errors). It also measures the frames: a text under
   its minimum size (`standards/label_small`, `caption_small`, `title_small`) or a subject too small in a full shot
   (`standards/subject_small`) is an error, named by its words or its shot. Each finding ends with where it is:
   `[compositions/scene-<id>.html <element> overflow <side> <px>]` for scene `<id>`, `compositions/captions.html` for
   captions. Warnings `craft/line_unread`, `lint/*` and `layout/container_overflow` can be ignored; fix the others
   when they are about your content (usually: shorter text).
6. `npm run fenix -- look <project>/build` makes one picture with up to 12 frames of the video, each with its time (every
   shot, and what appears): open it and look. `--at 4.2,4.8` shows those moments, up to 3 of them large. `look models/<name>`
   shows a model from four sides and exploded, with the names of its parts.
7. `npm run fenix -- review <project>/build --out <project>/review.json` measures the frames (`measure.json`: size of the
   subject, empty bands, text sizes, views of the 3D subject, face of the speaker) and writes the defects against the
   standards in `kit/standards.ts`, each with the department that owns it. `fenix measure <build>` gives the measures alone.
8. `npm run fenix -- render <project>/build --output <project>/renders/<name>.mp4`.
9. `npm run fenix -- export <project>/plan.json --out <project>/renders [--each]` makes the files to publish: the 3D finished in
   Blender, at least 8 Mbps, a fine grain against bands, the mix at -14 LUFS. Every file is measured (`verify-<target>.json`) and
   refused when something is wrong; beside it are the cover and the text to publish. `fenix verify <file> [--build <dir>]` does
   only the measuring. `--product` refuses sounds without a licence to resell.

## Skeleton

```json
{
 "version": 1,
 "title": "Short title",
 "input": { "video": "input/plate.mp4", "voice": "input/voice.wav", "words": "input/words.json", "face": "input/face.json" },
 "music": { "track": "brainiac", "level": -11 },
 "scenes": { "hook": { "use": "checklist-card", "props": {}, "cues": {} } },
 "shots": [ { "at": 0, "layout": "split", "scene": "hook" } ],
 "captions": [ { "words": [0, 1] } ],
 "sfx": [ { "sound": "pop-1", "at": { "word": 3 }, "volume": 0.4 } ]
}
```

Without a speaker video, leave out `input` and give `"duration"` in seconds: the video is only scenes, music and sound
(captions, word references, speaker and behind shots need a transcript and a video). See "Videos without footage".

`"look"` (optional) is the identity of the whole video: type, background, cards, captions, motion, 3D studio, grain.
`{ "preset": "warm" }` picks one of four:

- `fenix`: white interface in daylight, round cards, one blue. Software, services, how-to.
- `editorial`: printed magazine, Bodoni on the left, flat. Opinions, stories, people.
- `technical`: graphite data sheet, tall capitals, amber. Products, electronics.
- `warm`: ochre paper, cream cut-outs, chunky letters. Food, plants, crafts, home.

No scene takes a `color` of its own with a preset: `fenix check` fails. `mode` (`dark` or `light`), `background` and
`accent` (`#RRGGBB`) retouch the preset, or the dark blue and teal house look when there is none; the kit keeps the text
readable. When the scenario gives a look, copy it as it is.

`"cover"` (optional, a time) is the frame shown before the video plays: one where a title is complete and readable. Leave it
out and the kit takes the first title. `"finish"` (`raster`, `eevee` or `cycles`) forces how the 3D is rendered at export. `fenix specimen <preset>` shows every scene in
a preset; a new one is a file in `kit/theme/looks/`.

Optional: `"hold": 1` (seconds the last frame stays after the voice, default 1; use 2 when the video ends on a
question so the call to action stays readable), `"platforms": ["reels", "tiktok",
"shorts"]` (default all three; only `["reels"]` lets graphics grow to Reels size), `"fps": 30`.

## Times

Every time is seconds on the cut timeline, or a word reference: `{ "word": 12, "text": "poco", "edge": "start",
"offset": -0.06 }`. `text` is optional and is checked against the transcript (case and punctuation ignored), `edge` is
`start` (default) or `end`, `offset` is seconds. Prefer word references: they follow the voice.

## Shots

A list in time order; the first starts at 0; each lasts until the next one.

The layouts are `split` and `card` (scene on top, speaker below; on a card the speaker is cut out in front of the look's
background), `full` and `inset` (scene on the whole screen, without the speaker or with the speaker in a small circle),
`speaker`, `lower` (speaker with a `title` and a `note`), `behind` (speaker in front of a full scene). When to use each one
and their fields are in `docs/guides/director-footage.md`.

- The speaker is cut out by the build, only for the seconds that `card` and `behind` shots need, into
  `input/person.webm`. `prepare --matte` does the whole video at once; `input.person` names a file made elsewhere.
  `input/person.json` holds the quality of the edges: over the limits in `kit/cutout.ts` a `card` becomes a `split`.
- `"transition"` on a shot: `cut` (default), `look` (the move of the look), `zoom`, `whip`, `push`, `wipe`, `flash`. `push`
  and `wipe` move the graphic that arrives or leaves; with no graphic on either side they become a `zoom`.
- `"punch": true` in the plan: the camera moves closer on captions with a tone, in two sizes, less when the face is near, and
  brings a face on one side back towards the middle.
- `"captionStyle"` in the plan: `label` (default), `look`, `active`, `kinetic`, `subtitle`.

A scene is either for `split` and `card` or for `full` and `inset`, never both; a scene shown `behind` is only for that. One scene can be shown by several shots (return to the
same card later): its clock runs from its first shot to the end of its last shot and it keeps animating off screen.
Every cue must fall inside that span.

## Scenes

`scenes` maps an id (lowercase, digits, dashes) to `{ "use": kind, "props": {...}, "cues": {...} }`. The scene kinds, with
their props and cues, are listed in `docs/guides/scenes.md`. That list is generated from the catalog
(`kit/catalog/fenix.ts`) by `npm run fenix -- guides`: change the catalog, never the list.

In Studio each department reads its own short guide in `docs/guides/` (`writer.md`, `director.md`,
`cinematographer.md`, `critic.md`, `analyst.md`, `builder.md`) instead of this file. Cuts between scenes are the
`shots` of the plan; cuts inside a 3D scene are the `shots` prop of that scene with its `camera` cue.

## 3D models

A model is a folder with `model.glb` (one mesh per part, named), `parts.json` (name, group, material, size and
texture of each part, plus the results of the checks) and `textures/`. Make one with
`node <kit>/cli.ts cad models/<name>.py --out models/<name>` from a build123d script, or import one with the same
command from a `.step` or `.glb` file (check its licence first and write it next to the model). The script, the
materials, the baked surfaces (`pcb`, `label`, `brushed`, `knurl`, `carbon`, `grain`), the helper library
(`kit/cad/lib`) and the checks are described in `docs/guides/modeller.md`.

`fenix cad` fails when two parts run through each other, when a part touches nothing, or when the model is over
400 000 triangles, and says what to improve when few edges are eased, there are fewer than three materials or no
surface detail. `fenix look models/<name>` shows the model from four sides and exploded.

Built-in models: `fenix:drone`, a 5-inch racing quadcopter (groups in `docs/guides/director.md`).

The preview and `fenix render` draw the 3D with Three.js. `fenix finish <plan.json> --quality eevee|cycles` renders
the same motion in Blender, with the same textures and studio reflections, and puts it in the build; then render as
usual. Export picks the quality on its own.

## Captions

`{ "words": [first, last], "text": "...", "tone": "concept" }`, in order, never sharing a word. Timing, position,
uppercase and size are automatic. `text` replaces what is shown: use it to fix transcript errors (numbers as digits,
wrong words, missing punctuation). Words marked `~` are uncertain: fix them only when the meaning makes the right word
obvious; never invent content you cannot infer. Words not covered by a caption show nothing.

## Sound

`sfx`: `{ "sound", "at", "volume" (default 0.4), "duration" (seconds, to cut it short) }`. Sounds and their lengths
(s): ding-1 0.89, impact-2 1.2, marker-scribble 0.54, pencil-write 1.87, pop-1 0.22, pop-2 0.05, pop-3 0.14,
send-swoosh 0.64, tech-keyboard-burst 2.0, tech-notification-2 0.4, tech-ui-confirm 1.0, tick-1 0.2, typing-1 2.5,
whoosh-cine 0.31, wood-hit 0.24. Music: `brainiac`, `level` dB under the voice (-11 is right).

## Decisions and ideas (Studio)

In Studio the director keeps two more files next to `plan.json`:

- `decisions.json`: one object per shot, in order:
  `{ "shot": 0, "at": 0.0, "what": "what the viewer sees", "why": "why it serves the message", "alternatives": ["fenix/title-3d", "fenix/headline"] }`.
  Studio shows it on the timeline; `alternatives` are other catalog scenes that could work there (`[]` for speaker shots).
- `concepts.json`, only when asked for ideas: three objects
  `{ "id": "a", "title", "idea", "why", "music", "beats": [{ "at": 0, "scene": "fenix/object-3d" | "speaker", "text" }] }`
  with 5-8 beats each. The ideas differ in structure and look; the plan is written only after one is chosen.

## Craft

- Hook: a split scene from frame 0; the first cut at 0.6-1.0 s.
- Shots of 1.1-1.4 s on average; full scenes short (about 0.6-1.5 s); the speaker on screen (split or speaker
  shots) about 80% of the time.
- One visual idea per spoken idea; animate on the word that says it (cue = word reference).
- Captions of 1-3 words; tone only on key words.
- A sound only where something visible happens (a card lands, a tick, a stamp, typing), volume 0.25-0.5.
- End on a call to action (e.g. `comment` with chips) while the speaker asks the question.

## Videos without footage

- No `input`, `"hold": 0`, only `full` shots, every time from the start of the video (cues too: they are not relative to
  the scene). Without a voice: no `captions`, plain seconds, and `duration` is the whole length.
- With a narrating voice: `"narration": { "audio": "voice/voice.wav", "words": "voice/words.json" }` and no `duration`
  (the voice sets the length). Word references work as with footage: read the words in `voice/transcript.txt` and the
  times of each beat in `voice/timing.json`. Things appear on the word that names them. Captions of 1-3 words for what
  is said, except where the same words are already on screen; keep titles and labels few, the voice does the telling.
- Without a voice the story is told by titles and labels. Keep them short and in the language of the brief; one idea at
  a time, on screen at least 1.2 s.
- Open with movement in the first half second (a `title-3d` with `in` at 0.1-0.2, about 2 s), then show the subject.
- Something must happen at least every 2.5-3 s (a part arrives, a label, a highlight, an explode, a new shot).
- Give the subject most of the time. With `assembly-3d`: steps about 0.6-0.8 s apart, the explode 1-1.5 s after the last
  step, 3-4.5 s open so the labels can be read, then `assemble` and 1.5-2 s on the finished product.
- End on one clear line (the point, or what to do next), in the last scene or a short closing scene of 1.5-2.5 s.
- Music always (it is the only sound bed), plus a sound on what lands, opens or closes.
