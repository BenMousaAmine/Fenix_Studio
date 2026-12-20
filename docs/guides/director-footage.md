# Director: videos with footage

## Transcript and cut

`input/transcript.txt` is all you need of the voice: each word is `index:word@start` (seconds on the cut timeline), `~`
marks an uncertain word, `[t]` ends each line with the time its last word ends. `cut.json` lists the pieces kept from
the raw video and what was dropped (false starts, noise). The cut is changed by the person in Studio, not by you.

## Shots

- `{ "at": T, "layout": "split", "scene": "id" }`: scene in a top panel, speaker below (speaker still visible).
- `{ "at": T, "layout": "full", "scene": "id" }`: scene fills the screen, speaker hidden.
- `{ "at": T, "layout": "speaker", "zoom": 1.08, "push": 0.025 }`: speaker only; `zoom` 1-1.5, `push` 0-0.2 is a slow
  push-in over the shot.
- `{ "at": T, "layout": "behind", "scene": "id", "zoom": 1.05 }`: the speaker in front of a full scene, which sits
  between the wall and the speaker (a 3D title behind the head). Needs `"person": "input/person.webm"` in `input`; use
  it only when that file exists.

## Captions

`{ "words": [first, last], "text": "...", "tone": "concept" }`, in order, never sharing a word. Timing, position,
uppercase and size are automatic. `text` replaces what is shown: use it to fix transcript errors (numbers as digits,
wrong words, missing punctuation). Words marked `~` are uncertain: fix them only when the meaning makes the right word
obvious; never invent content you cannot infer. Words not covered by a caption show nothing.

## Craft

- Hook: a split scene from frame 0; the first cut at 0.6-1.0 s.
- Shots of 1.1-1.4 s on average; full scenes short (about 0.6-1.5 s); the speaker on screen (split or speaker
  shots) about 80% of the time.
- One visual idea per spoken idea; animate on the word that says it (cue = word reference).
- Captions of 1-3 words; tone only on key words.
- End on a call to action (e.g. `comment` with chips) while the speaker asks the question.
