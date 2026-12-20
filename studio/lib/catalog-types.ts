export const CATEGORIES = ["look", "fenix", "3d", "transition", "text", "overlay", "captions", "background", "data", "ui", "effect"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface LocalizedText {
  readonly en: string;
  readonly it?: string | undefined;
  readonly fr?: string | undefined;
}

export interface CatalogItem {
  readonly id: string;
  readonly source: "fenix" | "hyperframes";
  readonly type: "look" | "scene" | "block" | "component";
  readonly name: string;
  readonly title: LocalizedText;
  readonly description: LocalizedText;
  readonly tags: readonly string[];
  readonly categories: readonly string[];
  readonly orientation: "vertical" | "horizontal" | "square" | "any";
  readonly duration: number | null;
  readonly preview: { readonly video?: string | undefined; readonly poster?: string | undefined };
  readonly look?: { readonly home: "dark" | "light"; readonly ground: Readonly<Record<"dark" | "light", string>>; readonly accent: Readonly<Record<"dark" | "light", string>>; readonly sheet: string } | undefined;
}
