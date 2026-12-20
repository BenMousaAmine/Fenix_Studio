"use client";

import { useEffect, useState } from "react";
import { Check, Undo2, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { wordKept, type Span } from "@/lib/cut";
import { useI18n } from "@/lib/i18n/client";
import type { CutState, ScriptState, WordCorrection, WordInfo } from "@/lib/types";
import { clock } from "./time";

type Draft = Pick<ScriptState, "text" | "fixes" | "refused">;

const AROUND = 3;
const same = (a: number, b: number): boolean => Math.abs(a - b) < 0.02;

function Question({ words, index, busy, onSeek, onAnswer }: { words: readonly WordInfo[]; index: number; busy: boolean; onSeek: (time: number) => void; onAnswer: (word: string) => void }) {
  const { t } = useI18n();
  const word = words[index]!;
  const [value, setValue] = useState(word.text);
  useEffect(() => setValue(word.text), [word.text]);
  const near = (from: number, to: number): string => words.slice(Math.max(0, from), to).map((item) => item.text).join(" ");
  return (
    <form
      className="flex flex-col gap-1.5 rounded-xl border border-border px-3 py-2"
      onSubmit={(event) => {
        event.preventDefault();
        onAnswer(value.trim());
      }}
    >
      <button type="button" className="rounded-sm text-left text-caption text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => onSeek(word.start)}>
        <span className="font-mono tabular-nums">{clock(word.start)}</span> {near(index - AROUND, index)} <b className="font-semibold text-foreground">{word.text}</b> {near(index + 1, index + 1 + AROUND)}
      </button>
      <span className="flex items-center gap-1.5">
        <Input size="sm" value={value} disabled={busy} aria-label={t.words.right} onChange={(event) => setValue(event.target.value)} />
        <Button type="submit" size="icon-sm" variant="secondary" disabled={busy} aria-label={t.words.confirm} title={t.words.confirm}>
          <Check />
        </Button>
      </span>
    </form>
  );
}

function CorrectionRow({ item, busy, onSeek, onToggle }: { item: WordCorrection; busy: boolean; onSeek: (time: number) => void; onToggle: () => void }) {
  const { t } = useI18n();
  const label = item.refused ? t.words.accept : t.words.refuse;
  return (
    <li className="flex items-center gap-2 text-caption">
      <button type="button" className="min-w-0 flex-1 rounded-sm text-left outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50" onClick={() => onSeek(item.at)}>
        {item.heard && <span className={item.refused ? "font-medium" : "text-muted-foreground line-through decoration-fenix-red-9"}>{item.heard}</span>}{" "}
        <span className={item.refused ? "text-muted-foreground line-through" : "font-medium"}>{item.written || "…"}</span>
      </button>
      <Button size="icon-sm" variant="ghost" disabled={busy} aria-label={label} title={label} onClick={onToggle}>
        {item.refused ? <Undo2 /> : <X />}
      </Button>
    </li>
  );
}

export function Words({ id, cut, keeps, chosen, disabled, onSeek, onChanged }: { id: string; cut: CutState; keeps: readonly Span[]; chosen: number | null; disabled: boolean; onSeek: (time: number) => void; onChanged: () => Promise<void> }) {
  const { t } = useI18n();
  const { script, words } = cut;
  const [text, setText] = useState(script.text);
  const [saving, setSaving] = useState(false);
  useEffect(() => setText(script.text), [script.text]);
  const busy = saving || disabled;
  const answered = (at: number): boolean => script.fixes.some((fix) => same(fix.at, at));
  const questions = script.text ? [] : words.flatMap((word, index) => (word.uncertain && wordKept(keeps, word) && !answered(word.start) ? [index] : []));
  const shown = chosen !== null && !questions.includes(chosen) ? [chosen, ...questions] : questions;

  const save = async (change: Partial<Draft>): Promise<void> => {
    setSaving(true);
    const draft: Draft = { text: script.text, fixes: script.fixes, refused: script.refused, ...change };
    const response = await fetch(`/api/projects/${id}/words`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(draft) });
    if (response.ok) await onChanged();
    else toast.error(t.words.failed);
    setSaving(false);
  };
  const answer = (index: number, word: string): void => {
    const at = words[index]!.start;
    void save({ fixes: [...script.fixes.filter((fix) => !same(fix.at, at)), { at, word }] });
  };
  const toggle = (item: WordCorrection): void => {
    if (item.by === "person") void save({ fixes: script.fixes.filter((fix) => !same(fix.at, item.at)) });
    else void save({ refused: item.refused ? script.refused.filter((at) => !same(at, item.at)) : [...script.refused, item.at] });
  };

  return (
    <details className="border-b border-border px-4 py-3" open={shown.length > 0 || script.corrections.length > 0}>
      <summary className="cursor-pointer rounded-sm text-body-sm font-semibold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        {t.words.title} {questions.length > 0 && <Badge variant="warning">{questions.length}</Badge>}
      </summary>
      <div className="flex flex-col gap-3 pt-2.5">
        {shown.length > 0 && (
          <div className="flex flex-col gap-2">
            {questions.length > 0 && <p className="text-caption text-muted-foreground">{t.words.ask}</p>}
            {shown.map((index) => (
              <Question key={index} words={words} index={index} busy={busy} onSeek={onSeek} onAnswer={(word) => answer(index, word)} />
            ))}
          </div>
        )}
        {script.corrections.length > 0 && (
          <ul className="flex flex-col gap-0.5" aria-label={t.words.corrected}>
            {script.corrections.map((item) => (
              <CorrectionRow key={`${item.at}-${item.written}`} item={item} busy={busy} onSeek={onSeek} onToggle={() => toggle(item)} />
            ))}
          </ul>
        )}
        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-medium">{t.words.script}</span>
          <Textarea className="max-h-40" value={text} disabled={busy} placeholder={t.words.hint} onChange={(event) => setText(event.target.value)} />
        </label>
        <Button size="sm" variant="secondary" disabled={busy || text.trim() === script.text} loading={saving} onClick={() => void save({ text: text.trim(), refused: [] })}>
          {t.words.use}
        </Button>
      </div>
    </details>
  );
}
