import "server-only";
import { getViewingRows } from "@/lib/viewing-status/queries";
import { getTvShowDetails } from "@/lib/tmdb/details";
import {
  completedEpisodeSet,
  getEpisodeProgress,
  getMovieProgress,
  getRecentlyWatched,
  getShowProgressRows,
  getUserProgressRows,
} from "./queries";
import {
  getShowProgressSummary,
  getShowProgressSummaryById,
  isSeasonComplete,
  listRequiredEpisodes,
} from "./show";
import type { PlaybackProgress, ShowProgressSummary } from "./model";
import type { MediaReference } from "@/types/media";

export type TitleProgressState = MediaReference & {
  status: "watching" | "completed" | "caught_up";
  progress: PlaybackProgress | null;
  show: ShowProgressSummary | null;
  updatedAt: string;
};

/** Movies with a Watching status, including titles marked manually. */
export async function getWatchingMovies(): Promise<MediaReference[]> {
  const result = await getViewingRows();
  if (!result.ok) return [];
  return result.rows
    .filter((row) => row.media_type === "movie" && row.status === "watching")
    .map((row) => ({ tmdbId: row.tmdb_id, mediaType: "movie" as const }));
}

export async function getCompletedMovies(): Promise<MediaReference[]> {
  const result = await getViewingRows();
  if (!result.ok) return [];
  return result.rows
    .filter((row) => row.media_type === "movie" && row.status === "completed")
    .map((row) => ({ tmdbId: row.tmdb_id, mediaType: "movie" as const }));
}

async function showStates(): Promise<TitleProgressState[]> {
  const [status, progress] = await Promise.all([getViewingRows(), getUserProgressRows()]);
  if (!status.ok) return [];
  const latestByShow = new Map<number, PlaybackProgress>();
  for (const row of progress ?? []) {
    if (row.mediaType !== "tv") continue;
    const current = latestByShow.get(row.tmdbId);
    if (!current || row.updatedAt > current.updatedAt) latestByShow.set(row.tmdbId, row);
  }

  const states: TitleProgressState[] = [];
  for (const row of status.rows.filter((item) => item.media_type === "tv")) {
    const show = await getTvShowDetails(row.tmdb_id);
    const summary = show ? await getShowProgressSummary(show) : null;
    const caughtUp = Boolean(summary?.caughtUp) && row.status !== "completed";
    states.push({
      tmdbId: row.tmdb_id,
      mediaType: "tv",
      status: row.status === "completed" || summary?.completed ? "completed" : caughtUp ? "caught_up" : "watching",
      progress: latestByShow.get(row.tmdb_id) ?? null,
      show: summary,
      updatedAt: row.updated_at,
    });
  }
  return states;
}

export async function getWatchingShows(): Promise<TitleProgressState[]> {
  return (await showStates()).filter((item) => item.status === "watching");
}

export async function getCompletedShows(): Promise<TitleProgressState[]> {
  return (await showStates()).filter((item) => item.status === "completed");
}

export async function getCaughtUpShows(): Promise<TitleProgressState[]> {
  return (await showStates()).filter((item) => item.status === "caught_up");
}

export async function getRecentlyWatchedTitles(limit = 20) {
  const rows = await getRecentlyWatched(Math.max(limit * 5, 20));
  const seen = new Set<string>();
  const titles: PlaybackProgress[] = [];
  for (const row of rows) {
    const key = `${row.mediaType}-${row.tmdbId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    titles.push(row);
    if (titles.length >= limit) break;
  }
  return titles;
}

export async function getSavedPlaybackPosition(
  tmdbId: number,
  mediaType: "movie" | "tv",
  seasonNumber?: number,
  episodeNumber?: number,
) {
  if (mediaType === "movie") return getMovieProgress(tmdbId);
  if (seasonNumber === undefined || episodeNumber === undefined) return null;
  return getEpisodeProgress(tmdbId, seasonNumber, episodeNumber);
}

export async function getEpisodeCompletionStatus(
  tmdbId: number,
  seasonNumber: number,
  episodeNumber: number,
) {
  const progress = await getEpisodeProgress(tmdbId, seasonNumber, episodeNumber);
  return {
    progress,
    completed: Boolean(progress?.completed),
  };
}

export async function getShowViewingProgress(tmdbId: number) {
  return getShowProgressSummaryById(tmdbId);
}

export { getContinueWatching, getTitlePlaybackCta, getViewingLibrary } from "./cards";
export type { TitlePlaybackCta, ViewingCardItem } from "./card-model";

export async function getSeasonCompletion(tmdbId: number, seasonNumber: number) {
  const show = await getTvShowDetails(tmdbId);
  if (!show) return { completed: false, requiredCount: 0, completedCount: 0 };
  const [required, rows] = await Promise.all([listRequiredEpisodes(show), getShowProgressRows(tmdbId)]);
  const completed = completedEpisodeSet(rows);
  const seasonRequired = required.filter((episode) => episode.seasonNumber === seasonNumber);
  return {
    completed: isSeasonComplete(seasonNumber, required, completed),
    requiredCount: seasonRequired.length,
    completedCount: seasonRequired.filter((episode) =>
      completed.has(`${episode.seasonNumber}-${episode.episodeNumber}`),
    ).length,
  };
}
