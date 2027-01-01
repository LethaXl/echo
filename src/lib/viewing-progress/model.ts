import type { MediaType } from "@/types/media";

export const WATCH_START_SECONDS = 1;
export const PROGRESS_SAVE_INTERVAL_MS = 15_000;
export const COMPLETION_RATIO = 0.95;

export type PlaybackProgress = {
  tmdbId: number;
  mediaType: MediaType;
  seasonNumber: number | null;
  episodeNumber: number | null;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  updatedAt: string;
};

export type ProgressSaveInput = {
  tmdbId: number;
  mediaType: MediaType;
  seasonNumber: number | null;
  episodeNumber: number | null;
  positionSeconds: number;
  durationSeconds: number;
  completed: boolean;
  clientUpdatedAt: string;
};

export type EpisodeRef = {
  seasonNumber: number;
  episodeNumber: number;
};

export type ShowProgressSummary = {
  tmdbId: number;
  watching: boolean;
  completed: boolean;
  caughtUp: boolean;
  finishedShow: boolean;
  completedEpisodes: EpisodeRef[];
  nextUnwatched: EpisodeRef | null;
  resumeEpisode: EpisodeRef | null;
  watchedRequiredCount: number;
  requiredCount: number;
};

export function reachedCompletion(positionSeconds: number, durationSeconds: number): boolean {
  return durationSeconds > 0 && positionSeconds / durationSeconds >= COMPLETION_RATIO;
}

/** Completed titles restart at the beginning; unfinished titles resume in place. */
export function resumePosition(progress: PlaybackProgress | null, durationSeconds: number): number {
  if (!progress || progress.completed || reachedCompletion(progress.positionSeconds, progress.durationSeconds)) {
    return 0;
  }
  return Math.min(durationSeconds, Math.max(0, progress.positionSeconds));
}

export function hasUnfinishedPlayback(progress: PlaybackProgress | null): progress is PlaybackProgress {
  return Boolean(
    progress &&
      !progress.completed &&
      progress.durationSeconds > 0 &&
      progress.positionSeconds > 0 &&
      !reachedCompletion(progress.positionSeconds, progress.durationSeconds),
  );
}

export function playbackRatio(progress: PlaybackProgress): number {
  if (progress.durationSeconds <= 0) return 0;
  return Math.min(1, Math.max(0, progress.positionSeconds / progress.durationSeconds));
}

export function remainingPlaybackSeconds(progress: PlaybackProgress): number {
  return Math.max(0, progress.durationSeconds - progress.positionSeconds);
}

export function episodeCode(seasonNumber: number, episodeNumber: number): string {
  return `S${seasonNumber} E${episodeNumber}`;
}

export function validProgressSave(value: unknown): value is ProgressSaveInput {
  if (!value || typeof value !== "object") return false;
  const input = value as ProgressSaveInput;
  if (!Number.isInteger(input.tmdbId) || input.tmdbId <= 0) return false;
  if (input.mediaType !== "movie" && input.mediaType !== "tv") return false;
  if (!Number.isInteger(input.positionSeconds) || input.positionSeconds < 0) return false;
  if (!Number.isInteger(input.durationSeconds) || input.durationSeconds <= 0) return false;
  if (input.positionSeconds > input.durationSeconds) return false;
  if (typeof input.completed !== "boolean") return false;
  if (typeof input.clientUpdatedAt !== "string" || Number.isNaN(Date.parse(input.clientUpdatedAt))) return false;
  if (input.mediaType === "movie") {
    return input.seasonNumber === null && input.episodeNumber === null;
  }
  return (
    Number.isInteger(input.seasonNumber) &&
    (input.seasonNumber ?? -1) >= 0 &&
    Number.isInteger(input.episodeNumber) &&
    (input.episodeNumber ?? 0) > 0
  );
}
