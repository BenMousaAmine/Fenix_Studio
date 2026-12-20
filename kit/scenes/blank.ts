import { z } from "zod";
import { defineScene } from "./types.ts";

export const blank = defineScene({
  name: "blank",
  slots: ["panel", "full"],
  props: z.strictObject({}),
  cues: {},
  box: () => ({ width: 1, height: 1, textHeight: 0 }),
  render: () => ({ css: "", html: "", script: "" }),
});
