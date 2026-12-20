export const CATEGORIES = ["fenix", "3d", "transition", "text", "overlay", "captions", "background", "data", "ui", "effect"] as const;
export type Category = (typeof CATEGORIES)[number];

export interface LocalizedText {
  readonly en: string;
  readonly it?: string | undefined;
  readonly fr?: string | undefined;
}

export interface CatalogItem {
  readonly id: string;
  readonly source: "fenix" | "hyperframes";
  readonly type: "scene" | "block" | "component";
  readonly name: string;
  readonly title: LocalizedText;
  readonly description: LocalizedText;
  readonly tags: readonly string[];
  readonly categories: readonly string[];
  readonly orientation: "vertical" | "horizontal" | "square" | "any";
  readonly duration: number | null;
  readonly preview: { readonly video?: string | undefined; readonly poster?: string | undefined };
}
