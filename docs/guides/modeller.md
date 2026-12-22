# Modeller: building the 3D model

A model is a build123d script, `models/<name>.py`, that the kit turns into a folder `models/<name>/` with the
geometry (`model.glb`), the list of parts (`parts.json`) and the baked textures. Millimetres, z up.

`scenario.json` has a `cast`: one model for each object in it, with the same name (`chair` is `models/chair.py`). An object that
is seen close and for long deserves detail; one that is seen small or in many copies needs a clear silhouette and 3 to 12 parts.
Objects of one cast belong to one world: the same hand, the same kind of edges and materials. What moves by itself (a lid, a
wheel, a clapper) is its own group. Front is towards -y.

## The script

```python
from build123d import Box, Cylinder, Pos, Rot
from lib import ON_FLOOR, chip, eased, fitted, knurled, pin_header, rounded_box, tube

NAME = "torch"


def parts(params):
    out = []

    def add(name, shape, material, group=None, surface=None):
        out.append({"name": name, "shape": shape, "material": material, "group": group or name, "surface": surface})

    add("body", tube(12, 10, 80) , "anodized_black", surface={"kind": "knurl", "wrap": True})
    add("battery", Pos(0, 0, 4) * eased(Cylinder(9, 65, align=ON_FLOOR), 1), "anodized_blue", surface={"kind": "label", "text": "18650\n3.7V 2600mAh", "wrap": True})
    return out
```

- `name`: what the part is, lowercase with underscores (`motor_fl`, `lens`). `group`: parts that move together share
  one (`motor_fl` for its bell, base and screws). The director labels and explodes groups.
- 10 to 40 parts for a product, fewer for a simple object. A part the video names must be its own part or group.
- Real size and proportions: look them up in the references or in what you know, and write them as numbers at the
  top of the script.

## Figures that act

A figure (a mannequin, a pawn with arms, a robot, an animal of wood) has joints and poses, at the top of the script:

```python
JOINTS = {"forearm_l": {"parent": "arm_l", "at": (-160, 0, 1180)}, "arm_l": {"parent": "chest", "at": (-150, 0, 1380)}}
POSES = {"sit": {"turns": {"thigh_l": (-90, 0, 0), "shin_l": (90, 0, 0)}, "lift": -420}, "step_a": {...}, "step_b": {...}}
```

- A joint hangs a group from another at a point in millimetres: the limb turns around it and carries what hangs from it.
- A pose turns groups by degrees around x, y, z of the script, and moves the whole figure
  down or up by `lift` millimetres. Give the ones the scenario needs (`sit`, `reach`, `look_up`, `fall`...) and `step_a` and
  `step_b` when it walks: two opposite steps. The figure faces -y: a negative turn around x swings a hanging limb forward
  (a thigh -90 to sit), a positive one backward (the shin +90 under the seat); around z it opens sideways, around y it turns.
- Each limb is its own group; the parts at a joint touch without passing through each other.
- `fenix look` shows the poses too: check that knees and elbows bend the right way and that a seated figure sits on its seat.

## Materials

`carbon`, `anodized_red`, `anodized_blue`, `anodized_black`, `aluminum`, `steel`, `brass`, `copper`, `plastic_black`,
`plastic_grey`, `plastic_white`, `gloss_white`, `rubber_black`, `rubber_orange`, `pcb_green`, `glass`. Any other colour:
`matte:#C96F4A`, `satin:#...`, `gloss:#...`, `metal:#...`. Different parts are made of different things: at least
three materials, and never one grey for everything.

## Surfaces: detail without geometry

`surface` paints a part with a texture baked once and shown the same in the preview and in the final render:
`{"kind": ..., "text": "...", "axis": "x" | "y" | "z", "wrap": True}`.

- `pcb`: traces, pads and white print on a board; `text` is the print (`"ESP32 DEVKIT V1"`).
- `label`: a printed band with `text` (a battery, a motor, a nameplate). Lines with `\n`.
- `brushed`: brushed metal, with `text` engraved darker when given.
- `knurl`: diamond knurling (grips, rings). `carbon`: woven carbon. `grain`: textured plastic, `text` printed on it.
- Without `wrap` the texture is laid flat, seen along `axis` (default: the thin side of the part, so a board gets
  it on its face). With `"wrap": True` it goes around `axis` (default: the long side), for cylinders.
- At least one part has a surface; put it where the camera will come close.

## Helpers (`from lib import ...`)

All in millimetres, standing on z = 0, centred on x and y. These signatures are exact and complete: do not open the
kit's source to check them, try the helper and read the error instead.
- `eased(shape, radius)`, `chamfered(shape, size)`: round or chamfer every edge that allows it.
- `rounded_box(length, width, height, radius)`, `tube(outer, inner, height)`.
- `knurled(radius, height, grooves=36)`, `grooved(radius, height, rings=4)`: real grooves on a cylinder.
- `screw(diameter=3, length=8, head="socket" | "hex" | "pan")`: the head sits on z = 0, the shank goes down.
- `with_holes(shape, columns, rows, pitch, diameter)`: a grid of holes through a plate.
- `fins(length, width, height, count=8)`: a heat sink.
- Electronics: `chip(length, width, height, pins)` returns `(body, legs)`; `shielded_module()` returns
  `(board, can)`; `capacitor(diameter, height)`; `smd(length, width, height)` returns `(body, ends)`;
  `button(size, height)` returns `(base, cap)`; `led(diameter, height)`; `usb_c()`, `usb_micro()`;
  `pin_header(pins, rows)` returns `(strip, metal)`.
- `fitted(host, *guests)`: the host with room cut for the guests (a board with holes for its pins, a body for its
  battery). Use it whenever one part goes into another.
- `raised_text(text, size, height)`, `engraved(shape, text, size, depth)`: real letters, for one big marking.
- `polar(shape, count, radius)`: copies around the z axis.

## What the kit checks

`fenix cad` fails, and you fix the script, when:
- two parts run through each other (more than 5% of the smaller one): cut room with `fitted`;
- a part touches nothing: it must rest on, screw into or fit another part;
- the model is over 400 000 triangles.

It tells you what to improve when fewer than a quarter of the edges are eased, there are fewer than three
materials, or no part has a surface. Meet all three.

## Looking

`fenix look models/<name>` shows the model from four sides and exploded. Ask of the picture:
- Would someone who is not told what it is name it at once? If not, the silhouette is wrong: fix proportions before
  detail.
- Is there something to look at in a close-up of each named part?
- Does anything look like a toy: plain cylinders and boxes, one colour, no edge eased, no writing?
