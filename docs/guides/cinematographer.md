# Director of photography: the camera of 3D scenes

A 3D scene is a small product film, not a model viewer. You say what the camera should show and when; the kit works
out where the camera stands, how far, and keeps the subject in the frame.

## What you write

In a 3D scene of `plan.json`, two things only:

```json
"props": { "shots": [
  { "frame": "wide" },
  { "frame": "part", "parts": ["battery"], "move": "dolly" },
  { "frame": "low", "move": "rise" }
] },
"cues": { "camera": [1.6, 4.6, 11.6] }
```

- `shots` is the list of camera shots in order; `camera` gives the second each one starts, on the timeline of the
  video (or a word reference when there is a voice). The first shot may start with the scene: then `camera` has one
  time less.
- `frame`: `wide` (the whole product), `part` (a close view of the parts named in `parts`, with the names used by
  `steps` and by `parts.json`), `top` (from above), `low` (from near the floor), `profile` (side view, flat).
- `move`: `cut` (still camera, the default), `dolly` (moves in), `orbit` (a short arc), `rise` (comes up), `hold`.
- `fill` (0.4-1, optional): how much of the picture area a `part` shot uses; leave it out.
- `stage-3d` is different: its `shots` are inside the scene with their own times, written by the director, and described in
  `stage-3d.md`. There change only `from`, `fill`, `move` and `travel`, and add a shot where the view lasts more than 3 s with
  nothing happening. Never move a shot that shows something appear, fall or vanish, and keep a still or empty frame that the
  scenario asks for.
- `object-3d` and `phone-3d` take `wide` and `part` (close on the object or the screen); `exploded-3d` takes `wide`
  and `part` with `"layer": n`.

## What the kit does

- For a `part` shot it chooses the side with the clearest view, comes close until the part takes about 45% of the
  safe area, and takes out of the picture the parts that would cover it. During a `part` shot only the label of
  that part shows.
- A scene without `shots` gets a sequence by itself: the whole product, a close view when a labelled part arrives or
  is named, the whole exploded view, a move in on the finished product, and never more than about 3 s on one view.
- Depth of field and the edge light of close views come by themselves in the final render.

## Craft

- One idea per shot: the shot shows the thing that is being named or that just moved, nothing else.
- Tighten when a part is named; go wide when the viewer must see how parts relate (the explode, the whole).
- Never two movements at once: when parts are flying or the product explodes, the camera cuts or holds; it moves
  when the subject is still.
- Cut on something that happens: a part landing, a label, a sound of the plan, a word of the voice. A cut in the
  middle of nothing looks like a mistake.
- A shot lasts at least 0.8 s, and a `part` shot whose label must be read at least 1.2 s.
- Do not ping-pong: after a close view go to another part or back to wide, not to the same view again.
- End on the finished product, with one calm move (`dolly` or `rise`).
- Cuts between scenes are the director's (`shots` of the plan); cuts inside a 3D scene are yours. Never change the
  first.

## Numbers to meet

Read `motion` in `measure.json` after `measure build`:
- `per15`: at least 3 different views every 15 s of 3D.
- `still`: no more than 3 s without anything changing.
- `closeups`: each has `share` at least 0.40 (part of the safe area the part takes) and `hidden` at most 0.25. When
  a close view does not get there, name fewer parts in it or frame the group it belongs to.
- Every part that has a label or is named by the voice gets a `part` shot, when there is time for one.
