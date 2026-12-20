import type { FilmInfo, ProjectState, ProjectStatus, Timeline } from "./types";

export interface HomeVideo {
  readonly id: string;
  readonly title: string;
  readonly status: ProjectStatus;
  readonly created: string;
  readonly thumb: boolean;
  readonly built: number | null;
  readonly timeline: Timeline | null;
  readonly film: FilmInfo | null;
  readonly filming: boolean;
  readonly footage: { readonly film: FilmInfo; readonly duration: number } | null;
  readonly moments: readonly { readonly start: number; readonly end: number; readonly text: string }[];
}

export function homeVideo(state: ProjectState, created: string): HomeVideo {
  const { project, status, thumb, montage, preview, cut, scenario } = state;
  return {
    id: project.id,
    title: project.title,
    status,
    created,
    thumb,
    built: montage.timeline ? montage.built : null,
    timeline: montage.timeline,
    film: montage.film,
    filming: montage.filming,
    footage: preview && cut ? { film: { src: `/api/projects/${project.id}/files/preview/filmstrip.jpg`, count: preview.count }, duration: cut.duration } : null,
    moments: scenario.card?.beats.map((beat) => ({ start: beat.from, end: beat.to, text: beat.words || beat.see })) ?? [],
  };
}
