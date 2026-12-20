# Director: writing the plan

You edit one vertical video by writing one JSON file, `plan.json`. The kit does the rest: framing, panel size, safe
areas, caption timing, audio mix. Do not write HTML, CSS or code. The scene kinds and their props are in the scene
list named in your instructions.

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
out and the kit takes the first title.

Optional: `"hold": 1` (seconds the last frame stays after the voice, default 1; use 2 when the video ends on a
question so the call to action stays readable), `"platforms": ["reels", "tiktok", "shorts"]` (default all three; only
`["reels"]` lets graphics grow to Reels size), `"fps": 30`.

## Build, check, look

- Build errors name their path in the plan. Fix them with small edits to `plan.json`, not by rewriting the file.
- The check must say `passed` (0 errors). Each finding ends with where it is:
  `[compositions/scene-<id>.html <element> overflow <side> <px>]` for scene `<id>`, `compositions/captions.html` for
  captions. Warnings `craft/line_unread`, `lint/*` and `layout/container_overflow` can be ignored; fix the others
  when they are about your content (usually: shorter text).
- `look build` makes one picture with up to 12 frames of the video, each with its time (every shot, and what appears).
  `--at 4.2,4.8` shows those moments, up to 3 of them large. `look models/<name>` shows a model from four sides and
  exploded, with the names of its parts.

## What the kit does alone

- A full scene fills the frame: the subject (a 3D model, a phone, blocks) grows to the picture area, which is wider
  and lower than the safe area, with floor and shadow to the edges. Texts stay inside the safe area of the platforms.
- No text goes under 44 px: labels 44, captions 64, titles 96 and more. A text that is too long does not get smaller:
  the check fails and names it. Write less: 1-3 words for a label, 2-3 short lines for a title.
- `fenix check` fails when a text is under its minimum or when the subject of a full shot fills less than 55% of the
  height and less than 80% of the width of the safe area. The finding names the text or the shot.

## Times

Every time is seconds on the timeline of the video, or a word reference: `{ "word": 12, "text": "poco", "edge":
"start", "offset": -0.06 }`. `text` is optional and is checked against the transcript (case and punctuation ignored),
`edge` is `start` (default) or `end`, `offset` is seconds. Prefer word references when there is a voice: they follow it.

## Shots and scenes

`shots` is a list in time order; the first starts at 0; each lasts until the next one. A scene is made
for one size: the top of the screen (`split`, `card`) or all of it (`full`, `inset`, `behind`; one shown behind is only for that). One scene can be shown by several
shots (return to the same card later): its clock runs from its first shot to the end of its last shot and it keeps
animating off screen. Every cue must fall inside that span.

## Sound

`sfx`: `{ "sound", "at", "volume" (default 0.4), "duration" (seconds, to cut it short) }`. Sounds and their lengths
(s): ding-1 0.89, impact-2 1.2, marker-scribble 0.54, pencil-write 1.87, pop-1 0.22, pop-2 0.05, pop-3 0.14,
send-swoosh 0.64, tech-keyboard-burst 2.0, tech-notification-2 0.4, tech-ui-confirm 1.0, tick-1 0.2, typing-1 2.5,
whoosh-cine 0.31, wood-hit 0.24. Music: `brainiac`, `level` dB under the voice (-11 is right). A sound only where
something visible happens (a card lands, a tick, a stamp, typing), volume 0.25-0.5.
