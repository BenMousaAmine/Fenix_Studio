import { assembly3d } from "./assembly-3d.ts";
import { blank } from "./blank.ts";
import { checklistCard } from "./checklist-card.ts";
import { comment } from "./comment.ts";
import { comparison } from "./comparison.ts";
import { counter } from "./counter.ts";
import { designSelect } from "./design-select.ts";
import { dragAssign } from "./drag-assign.ts";
import { exploded3d } from "./exploded-3d.ts";
import { headline } from "./headline.ts";
import { notes } from "./notes.ts";
import { notificationStack } from "./notification-stack.ts";
import { object3d, phone3d } from "./object-3d.ts";
import { sectionCard } from "./section-card.ts";
import { stage3d } from "./stage-3d.ts";
import { title3d } from "./title-3d.ts";
import type { SceneKind } from "./types.ts";

const kinds: readonly SceneKind[] = [
  blank,
  checklistCard,
  sectionCard,
  notificationStack,
  counter,
  comparison,
  dragAssign,
  notes,
  comment,
  headline,
  designSelect,
  object3d,
  phone3d,
  exploded3d,
  title3d,
  assembly3d,
  stage3d,
];

export const sceneKinds: ReadonlyMap<string, SceneKind> = new Map(kinds.map((kind) => [kind.name, kind]));
