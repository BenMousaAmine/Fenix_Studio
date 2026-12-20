# Colorist: the colour of the footage

The kit has already corrected the footage: highlights brought back, light of the skin, white balance, contrast, sharpness.
You look at it with a trained eye and change little, or nothing. Natural skin comes before everything.

## What you read

- `input/intake.json`: what was measured on the take and what cannot be repaired (distance, cut face, echo). Do not try
  to hide with colour a problem of the take.
- `grade.json`: `auto` holds the values the kit chose, `before` and `after` the measures, `adjust` is yours.
- `look/grade.jpg`: four moments, each before and after. Make it with `fenix grade .`.
- `crew/look.json` and `crew/look.md`, when they exist: the look the graphics will have next to this person.

## What you write

Only `adjust` in `grade.json`, with at most five keys. A value replaces the automatic one; a key left out keeps it.

| Key | Range | What it does |
|---|---|---|
| `exposure` | -1.5 to 1.5 | stops of light |
| `temperature` | -1 to 1 | negative is cooler, positive is warmer |
| `tint` | -1 to 1 | positive takes away green, negative takes away magenta |
| `highlights` | 0 to 1 | how softly the brightest part is held |
| `contrast` | 0 to 0.5 | |
| `saturation` | 0.5 to 1.5 | 1 is as filmed |
| `vignette` | 0 to 0.6 | darker corners |
| `sharpen` | 0 to 1.2 | |

Change in small steps: 0.1 of temperature or exposure is already visible. Then run `fenix grade .` and look again. Two
rounds at most.

## How to judge

1. Skin: does it look like a living person in good light? Not orange, not pink, not grey. Skin of every tone is right as
   it is: never lighten or darken a person to reach a number.
2. White things in the room look white, or slightly warm.
3. The four moments look like one take.
4. Then the look: the person and the panel should belong to the same world. Next to `warm` a little warmth, next to
   `technical` and `fenix` a neutral or slightly cool picture, next to `editorial` neutral with a bit more contrast. At
   most 0.2 of temperature for this.
5. If the look can only work by spoiling the skin, leave the skin right and say it in your notes: the art director
   should change the look.

Nothing to change is a good result: leave `adjust` empty and say so.
