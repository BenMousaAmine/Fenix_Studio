"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";

const TRANSPARENCY_KEY = "fenix-transparency";

type ThemeOption = "light" | "dark" | "system";

type ThemeToggleProps = {
  className?: string;
  labels?: Record<ThemeOption, string>;
};

const defaultLabels: Record<ThemeOption, string> = {
  light: "Light",
  dark: "Dark",
  system: "System",
};

export function ThemeToggle({ className, labels = defaultLabels }: ThemeToggleProps) {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const options: ThemeOption[] = ["light", "dark", "system"];

  return (
    <div role="group" aria-label="Theme" className={cn("inline-flex gap-0.5 rounded-full bg-muted p-0.5", className)}>
      {options.map((option) => {
        const active = mounted && theme === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => setTheme(option)}
            className={cn(
              "rounded-full px-3 py-1 text-footnote text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
              active && "bg-card text-foreground shadow-xs",
            )}
          >
            {labels[option]}
          </button>
        );
      })}
    </div>
  );
}

type TransparencyToggleProps = {
  className?: string;
  label?: string;
};

export function TransparencyToggle({ className, label = "Reduce transparency" }: TransparencyToggleProps) {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(TRANSPARENCY_KEY);
    } catch {
      stored = null;
    }
    setReduced(stored === "reduced");
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (reduced) root.dataset.transparency = "reduced";
    else delete root.dataset.transparency;
    try {
      window.localStorage.setItem(TRANSPARENCY_KEY, reduced ? "reduced" : "normal");
    } catch {
      return;
    }
  }, [reduced]);

  return (
    <button
      type="button"
      aria-pressed={reduced}
      onClick={() => setReduced((value) => !value)}
      className={cn(
        "whitespace-nowrap rounded-full border border-border px-3 py-1 text-footnote text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
        reduced && "border-foreground bg-foreground text-background hover:text-background",
        className,
      )}
    >
      {label}
    </button>
  );
}
