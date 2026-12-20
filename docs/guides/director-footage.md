# Director: videos with footage

## Transcript and cut

`input/transcript.txt` is all you need of the voice: each word is `index:word@start` (seconds on the cut timeline), `~`
marks an uncertain word, `[t]` ends each line with the time its last word ends. The person has already corrected the words
in Studio. `cut.json` lists the pieces kept and what was dropped; the person changes the cut, not you.

## The shape of the video

1. **Hook** (0-1.5 s): the strongest claim, with a graphic on screen from frame 0 and the first cut at 0.6-1.0 s.
2. **Promise**: what the viewer takes home (a number, a list, a before and after).
3. **Points**: one at a time, each opened by the same kind of shot, so the viewer can count them.
4. **Close**: the invitation (e.g. `comment` with chips) while the speaker asks the question.

One visual idea per spoken idea, on the word that says it. When a sentence is an opinion, a feeling or a pause, show the
face and nothing else: a graphic there takes strength away.

## Shots

`{ "at": T, "layout": "...", ... }`. Vary them: at least three layouts besides `speaker`, never the same one three times
in a row.

| layout | what it shows | use it for |
|---|---|---|
| `speaker` | the person; `zoom` 1-1.5, `push` 0-0.2 (slow push-in) | opinions, questions, the line between two graphics |
| `split` | scene in a top panel, the person below | an explanation that needs both |
| `card` | scene on a floating card, the person cut out in front of the look's background | the hook, a list, a number to remember |
| `full` | scene on the whole screen, voice only | the title of a point, a comparison, a 3D object; 0.6-1.5 s |
| `inset` | full scene, the person in a small circle at the bottom left | a long explanation on a graphic; keep that corner of the scene empty |
| `lower` | the person with a `title` (and `note`) on a bar | a name, a key point, a source |
| `behind` | the person in front of a full scene | one big word or a 3D title behind the head |

`card` and `behind` need nothing from you: the kit cuts the speaker out (the first build takes a minute or two). When the
cut-out is rough or the face too close, a `card` becomes a `split` and the build says so. `card` and `split` take the same
scenes, `full` and `inset` too.

`"punch": true` at the top of the plan leaves the camera on the person to the kit: closer on every caption with a tone, and a
face that sits on one side comes back towards the middle as far as the footage allows (it needs `zoom` 1.08 or more).
Always set it, unless the video is calm on purpose. Do not add shots to do the same by hand.

## Transitions

A cut is the rule. `"transition": "look"` on the shot that opens a new part uses the move of the look; name one only for
an exception: `zoom`, `whip` (energy), `push`, `wipe` (change of subject), `flash` (a surprise, once). At least four shots
between two of them, or the check fails.

## Captions

`{ "words": [first, last], "text": "...", "tone": "concept" }`, in order, never sharing a word. Set `"captionStyle": "look"`
at the top of the plan: the look decides (the spoken word lit up, one big word at a time, or calm lines). `active`,
`kinetic`, `subtitle` and `label` force one. Timing, place, capitals and size are automatic. `text` replaces what is shown:
numbers as digits, a wrong word marked `~` when the meaning makes the right one obvious; never invent. Words outside
every caption show nothing.

1-3 words each. `tone` (`concept` an idea, `loss` a problem, `payoff` a result) only on the word that carries the sentence,
about one caption in four: it also moves the camera.

## Objects in 3D

A product or an object to take apart: read `director-3d.md` and the 3D scenes in `scenes-3d.md` first, and only then.

## Measures

Shots of 1.1-1.4 s on average, none over 3 s. The person on screen about 80% of the time.
