import type { ViewingItem } from "@/lib/viewing-status/model";

export type PlaybackAction = "watch" | "resume" | "next" | "watch-again" | "none";

export type PlaybackPresentation = {
  action: PlaybackAction;
  href: string;
  label: string;
  progressRatio: number | null;
  remainingSeconds: number | null;
  episodeLabel: string | null;
  episodeTitle: string | null;
  seriesLabel: string | null;
  caughtUp: boolean;
};

export type ViewingCardItem = ViewingItem & {
  backdropPath: string | null;
  stillPath: string | null;
  playback: PlaybackPresentation;
};

export type TitlePlaybackCta = {
  href: string;
  label: string;
  hint: string | null;
};
