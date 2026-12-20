# Director: videos without footage

- No `input`, `"hold": 0`, only `full` shots: `{ "at": T, "layout": "full", "scene": "id" }`. Every time counts from the
  start of the video (cues too: they are not relative to the scene). Without a voice: no `captions`, plain seconds, and
  `"duration"` is the whole length.
- With a narrating voice: `"narration": { "audio": "voice/voice.wav", "words": "voice/words.json" }` and no `duration`
  (the voice sets the length). Word references work as with footage: read the words in `voice/transcript.txt` (each
  word is `index:word@start`) and the times of each beat in `voice/timing.json`. Things appear on the word that names
  them. Captions are `{ "words": [first, last], "text": "...", "tone": "concept" }`, in order, never sharing a word, 1-3
  words each, for what is said, except where the same words are already on screen; keep titles and labels few, the
  voice does the telling.
- Without a voice the story is told by titles and labels. Keep them short and in the language of the brief; one idea at
  a time, on screen at least 1.2 s.
- Open with movement in the first half second (a `title-3d` with `in` at 0.1-0.2, about 2 s), then show the subject.
- Something must happen at least every 2.5-3 s (a part arrives, a label, a highlight, an explode, a new shot).
- Give the subject most of the time. With `assembly-3d`: steps about 0.6-0.8 s apart, the explode 1-1.5 s after the last
  step, 3-4.5 s open so the labels can be read, then `assemble` and 1.5-2 s on the finished product.
- End on one clear line (the point, or what to do next), in the last scene or a short closing scene of 1.5-2.5 s.
- Music always (it is the only sound bed), plus a sound on what lands, opens or closes.

## The camera

The camera inside a 3D scene is not yours: leave `shots` and the `camera` cue of 3D scenes to the director of
photography, who works after you. What helps the camera is yours: give every labelled part about 1 s before the
next label, so there is time for a close view of it.
Labels of a 3D product are shown a few at a time when all together would cover it.

## 3D models

A model is a folder with `model.glb`, `parts.json` (name, group, material and size of each part) and its textures. The
modeller builds the models of a video in `models/` before you start; you only use them. Read `models/<name>/parts.json`
for the names: `steps` and camera shots take group or part names, and `*` matches many (`motor_*`).

Built in: `fenix:drone`, a 5-inch racing quadcopter. Its groups: `frame_bottom`, `skids`, `frame_top`, `standoffs`,
`screws`, `arm_fl` `arm_fr` `arm_rl` `arm_rr` (`arm_*`), `motor_fl` ... (`motor_*`), `prop_fl` ... (`prop_*`), `esc`,
`flight_controller`, `battery`, `battery_strap`, `power_lead`, `gps`, `camera`, `action_camera`, `video_transmitter`,
`antenna`, `receiver`.

When a model is missing, or a part the story names is not in it, ask the modeller: write `crew/requests.json` as
`[{ "to": "modeller", "ask": "what is needed, complete in itself" }]` and finish your turn.
