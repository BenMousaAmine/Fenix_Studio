import assert from "node:assert/strict";
import { test } from "node:test";
import { Script, takeName } from "../kit/narrate.ts";

test("the same line, voice and style always give the same file", () => {
  assert.equal(takeName("Ciao. ", "serena", "warm"), takeName("Ciao.", "serena", "warm"));
  assert.notEqual(takeName("Ciao.", "serena", "warm"), takeName("Ciao.", "ryan", "warm"));
  assert.notEqual(takeName("Ciao.", "serena", "warm"), takeName("Ciao.", "serena", "calm"));
  assert.equal(takeName("Ciao.", "serena", "warm"), "gen-eaa67f6cd9f8.wav");
});

test("a script needs lines and a known language", () => {
  assert.ok(Script.safeParse({ language: "it", lines: [{ id: "1", from: 0, to: 2, text: "Ciao." }] }).success);
  assert.ok(!Script.safeParse({ language: "de", lines: [{ id: "1", from: 0, to: 2, text: "Hallo." }] }).success);
  assert.ok(!Script.safeParse({ language: "it", lines: [] }).success);
});
