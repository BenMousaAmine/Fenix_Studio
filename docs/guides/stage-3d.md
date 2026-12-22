# The stage: `stage-3d`

A full scene where objects act. One `stage-3d` can hold the whole video: one world, many camera shots inside. Use several
only when the place changes. All times are seconds of the video, or word references.

```json
"scenes": { "game": { "use": "stage-3d", "props": {
  "actors": {
    "chair": { "model": "models/chair", "copies": { "count": 4, "as": "ring", "gap": 0.95 } },
    "us": { "model": "models/pawn", "size": 0.9 },
    "cube": { "shape": "box", "size": 0.42, "material": "metal:muted" }
  },
  "moves": [
    { "at": 0.1, "actor": "us", "do": "drop" },
    { "at": 3.6, "actor": "chair-2", "do": "vanish" },
    { "at": 9.6, "actor": "cube", "do": "drop", "on": "chair-1/seat" }
  ],
  "shots": [
    { "at": 0, "look": "all", "from": [25, 24], "move": "orbit" },
    { "at": 2.4, "look": ["chair-2", "us"], "move": "push" }
  ],
  "words": [ { "at": 3.7, "text": "Copernico:\nnon siamo al centro" }, { "at": 2.5, "text": "il centro", "as": "label", "on": "chair-2", "until": 3.6 } ]
} } }
```

## Actors

- `model`: a folder in `models/`, or `shape`: `box`, `sphere`, `cylinder`, `cone`, `ring`, `capsule`, only for what is
  really that simple. Never a shape in place of an object the scenario describes: ask the modeller.
- `size`: height in metres (of a shape also `[width, height, depth]`); left out, a model keeps its real size.
- `rides`: an actor or a part it stands on and moves with (chairs on a turning disc, a passenger in a cart); its `at` is
  still where it starts in the room.
- `at`: `[x, z]` on the floor (x right, z towards the viewer at angle 0) or `[x, y, z]`. `on`: the actor, or the part, it
  starts on. `turn`: degrees. Objects stand about 1 unit apart when they are about 1 m tall: keep the group close.
- `material` (shapes) and `paint` (models, `{ "seat": "satin:concept", "*": "matte:surface" }`): `matte`, `satin`, `gloss` or
  `metal`, with a colour of the look: `ink`, `muted`, `surface`, `edge`, `ground`, `concept`, `loss`, `payoff`.
- `copies`: `{ "count": 2-60, "as": "ring" | "row" | "grid" | "scatter", "gap": metres }`. They are called `chair-1`,
  `chair-2`...; `chair-*` is all of them. In a ring, 1 is the one towards the viewer, and all look outwards.
- A part of a model is an actor too: `bell/clapper`, with the group names of its `parts.json`.

## Moves

`{ "at", "actor": name or list, "do", "for": seconds, "each": seconds between one actor and the next, "curve" }`.

- `drop` (from above, lands), `rise` (from below), `appear` (`for` 0 = in one frame), `vanish` (same). An actor whose first
  move is one of the first three is not there before it. `drop` and `rise` take `to` or `on`.
- `move`: `to`, `by` or `on` an actor or part; `hop` makes it jump that high.
- `turn`: `degrees`, or `face` an actor. `tip`: falls over, `side` and `degrees`. `spin`: `speed` in turns a second, `axis`.
  `swing`: a pendulum, `degrees`, `speed`, `axis`. `shake`, `grow` (`scale`), `glow` (`strength`, 0 puts it out).
- `pose`: a figure takes one of the poses of its model (`fenix look models/<name>` shows them; `rest` is standing still).
  `move` with `"step": true` walks it there with its own steps.
- `curve`: `smooth`, `out`, `in`, `gravity`, `pop`, `linear`. Leave it out: each action has its own.
- Two moves on one actor at the same time work when they change different things (it moves and turns).

## Shots

`{ "at", "look": "all", actor, part or list, "from": [degrees around, degrees above], "fill", "move", "travel" }`.

- The kit finds the distance, so what is looked at fills `fill` of the free picture (0.86; 0.3-0.5 leaves it alone in the
  emptiness). Without `from` it picks the clearest side, different from the shot before.
- `from`: 0 is the front, 90 the right side; above 4-12 is at eye level and gives weight, 20-30 explains the place, 60-85 is
  a map. `move`: `push`, `pull`, `orbit`, `rise`, `follow`, `hold`. `travel`: seconds to glide there instead of cutting.
- Look at what is about to change a little before it changes. To make something disappear, do not cut: hold the frame.

## Words

`{ "at", "until", "text", "as": "title" | "line" | "label", "place": "top" | "middle" | "bottom", "on", "tone" }`. Without
`until` a word leaves when the next one comes. `\n` breaks a line. A `label` is tied to the actor in `on`.

## Place

`floor`: `look`, `ground` (a floor that fades in the distance), `shadow`, `none`. `light`: `look`, `low` (long shadows),
`night` (one lamp in the dark). `sun`: degrees where the light comes from.

## When the stage is not enough

Ask the `scene-builder` in `crew/requests.json`: it writes `scenes/<name>.ts`, and you use it with
`"use": "./scenes/<name>"`.
