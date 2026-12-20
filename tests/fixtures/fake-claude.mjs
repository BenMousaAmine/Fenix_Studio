#!/usr/bin/env node
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const value = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : null);
const message = value("-p") ?? "";
const say = (line) => console.log(JSON.stringify(line));
const usage = { input_tokens: 10, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000, output_tokens: 5 };

let task = {};
try {
  task = JSON.parse(message);
} catch {
  task = {};
}

appendFileSync("calls.jsonl", `${JSON.stringify({ message, model: value("--model"), system: value("--system-prompt"), tools: value("--tools"), resume: value("--resume") })}\n`);
say({ type: "system", subtype: "init", session_id: `fake-${process.pid}` });
if (task.mark) writeFileSync(task.mark, "");
if (task.wait) {
  const until = Date.now() + 5000;
  while (!existsSync(task.wait)) {
    if (Date.now() > until) process.exit(1);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}
if (task.write) writeFileSync(task.write, `${value("--model")}\n`);
if (task.requests) {
  mkdirSync("crew", { recursive: true });
  writeFileSync(path.join("crew", "requests.json"), JSON.stringify(task.requests));
}
if (existsSync("fake.json")) {
  const rules = JSON.parse(readFileSync("fake.json", "utf8"));
  const index = rules.findIndex((rule) => message.includes(rule.match));
  if (index >= 0) {
    const used = rules[index];
    if (used.once) rules.splice(index, 1);
    for (const [name, content] of Object.entries(used.files ?? {})) writeFileSync(name, typeof content === "string" ? content : JSON.stringify(content));
    task = { ...task, text: used.text ?? task.text };
    writeFileSync("fake.json", JSON.stringify(rules));
  }
}
const text = task.text ?? "ok";
say({ type: "assistant", message: { content: [{ type: "text", text }], usage } });
say({ type: "result", subtype: task.fail ? "error" : "success", is_error: Boolean(task.fail), result: text, usage, total_cost_usd: 0.01 });
process.exit(task.fail ? 1 : 0);
