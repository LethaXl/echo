import "server-only";
import { cache } from "react";
import { getSeasonDetails, getTvShowDetails } from "@/lib/tmdb/details";
import {
  isEpisodeAvailable,
  numberedSeasons,
  todayCalendarDate,
} from "@/lib/viewer/episodes";
import type { TvShowDetails } from "@/types/media";
import {
  completedEpisodeSet,
  getShowProgressRows,
  latestUnfinishedEpisode,
} from "./queries";
import type { EpisodeRef, ShowProgressSummary } from "./model";

const FINISHED_STATUSES = new Set(["Ended", "Canceled"]);

export type RequiredEpisode = EpisodeRef & { seasonNumber: number; episodeNumber: number };

/** Released, visible, numbered episodes. Specials and unaired episodes are left out. */
export async function listRequiredEpisodes(show: TvShowDetails): Promise<RequiredEpisode[]> {
  const today = todayCalendarDate();
  const seasons = await Promise.all(
    numberedSeasons(show.seasons).map(async (seasonNumber) => ({
      seasonNumber,
      season: await getSeasonDetails(show.tmdbId, seasonNumber),
    })),
  );
  const required: RequiredEpisode[] = [];
  for (const { seasonNumber, season } of seasons) {
    if (!season) continue;
    for (const episode of season.episodes) {
      if (!isEpisodeAvailable(episode, today)) continue;
      required.push({ seasonNumber, episodeNumber: episode.episodeNumber });
    }
  }
  return required;
}

export function isSeasonComplete(
  seasonNumber: number,
  required: RequiredEpisode[],
  completed: Set<string>,
): boolean {
  const episodes = required.filter((episode) => episode.seasonNumber === seasonNumber);
  return episodes.length > 0 && episodes.every((episode) => completed.has(`${episode.seasonNumber}-${episode.episodeNumber}`));
}

export const getShowProgressSummary = cache(async (show: TvShowDetails): Promise<ShowProgressSummary> => {
  const [rows, required] = await Promise.all([getShowProgressRows(show.tmdbId), listRequiredEpisodes(show)]);
  const completed = completedEpisodeSet(rows);
  const watchedRequiredCount = required.filter((episode) =>
    completed.has(`${episode.seasonNumber}-${episode.episodeNumber}`),
  ).length;
  const nextUnwatched =
    required.find((episode) => !completed.has(`${episode.seasonNumber}-${episode.episodeNumber}`)) ?? null;
  const finishedShow = show.status !== null && FINISHED_STATUSES.has(show.status);
  const allRequiredWatched = required.length > 0 && watchedRequiredCount === required.length;
  const completedShow = finishedShow && allRequiredWatched;
  const caughtUp = !finishedShow && allRequiredWatched;
  const resumeEpisode = latestUnfinishedEpisode(rows) ?? nextUnwatched;

  return {
    tmdbId: show.tmdbId,
    watching: rows.length > 0 && !completedShow,
    completed: completedShow,
    caughtUp,
    finishedShow,
    completedEpisodes: rows
      .filter((row) => row.completed && row.seasonNumber !== null && row.episodeNumber !== null)
      .map((row) => ({ seasonNumber: row.seasonNumber!, episodeNumber: row.episodeNumber! })),
    nextUnwatched,
    resumeEpisode: completedShow ? required[0] ?? null : resumeEpisode,
    watchedRequiredCount,
    requiredCount: required.length,
  };
});

export async function getShowProgressSummaryById(tmdbId: number): Promise<ShowProgressSummary | null> {
  const show = await getTvShowDetails(tmdbId);
  return show ? getShowProgressSummary(show) : null;
}

export async function getResumeEpisode(show: TvShowDetails): Promise<EpisodeRef | null> {
  const summary = await getShowProgressSummary(show);
  return summary.resumeEpisode;
}
