import "server-only";
import { prefetchTitleRules } from "@/lib/content/rules";
import { titleHref, watchEpisodeHref, watchMovieHref, watchShowHref } from "@/lib/media-routes";
import { getMovieDetails, getSeasonDetails, getTvShowDetails } from "@/lib/tmdb/details";
import { getTitleViewingStatus, getViewingRows } from "@/lib/viewing-status/queries";
import type { ViewingStatus } from "@/lib/viewing-status/model";
import { getWatchlistAccess } from "@/lib/watchlist/access";
import { getWatchlistMetadata } from "@/lib/watchlist/metadata";
import type { MediaReference } from "@/types/media";
import type { PlaybackPresentation, TitlePlaybackCta, ViewingCardItem } from "./card-model";
import {
  episodeCode,
  hasUnfinishedPlayback,
  playbackRatio,
  remainingPlaybackSeconds,
  type PlaybackProgress,
} from "./model";
import { getUserProgressRows, latestUnfinishedEpisode } from "./queries";
import { getShowProgressSummary } from "./show";

export type { PlaybackPresentation, TitlePlaybackCta, ViewingCardItem };

const EMPTY_PLAYBACK: PlaybackPresentation = {
  action: "watch",
  href: "/",
  label: "Watch Now",
  progressRatio: null,
  remainingSeconds: null,
  episodeLabel: null,
  episodeTitle: null,
  seriesLabel: null,
  caughtUp: false,
};

function latestProgressAt(rows: PlaybackProgress[], fallback: string): string {
  return rows.reduce((latest, row) => (row.updatedAt > latest ? row.updatedAt : latest), fallback);
}

function moviePresentation(
  tmdbId: number,
  status: ViewingStatus,
  progress: PlaybackProgress | null,
): PlaybackPresentation {
  const href = watchMovieHref(tmdbId);
  if (status === "completed" || progress?.completed) {
    return { ...EMPTY_PLAYBACK, action: "watch-again", href, label: "Watch Again" };
  }
  if (hasUnfinishedPlayback(progress)) {
    return {
      ...EMPTY_PLAYBACK,
      action: "resume",
      href,
      label: "Resume",
      progressRatio: playbackRatio(progress),
      remainingSeconds: remainingPlaybackSeconds(progress),
    };
  }
  return { ...EMPTY_PLAYBACK, href, label: "Watch Now" };
}

async function episodeTitle(showId: number, seasonNumber: number, episodeNumber: number) {
  const season = await getSeasonDetails(showId, seasonNumber);
  const episode = season?.episodes.find((item) => item.episodeNumber === episodeNumber);
  return { title: episode?.name ?? null, stillPath: episode?.stillPath ?? null };
}

async function showPresentation(
  tmdbId: number,
  status: ViewingStatus,
  rows: PlaybackProgress[],
): Promise<{ playback: PlaybackPresentation; stillPath: string | null; backdropPath: string | null }> {
  const show = await getTvShowDetails(tmdbId);
  const backdropPath = show?.backdropPath ?? null;
  if (!show) {
    return {
      backdropPath,
      stillPath: null,
      playback: {
        ...EMPTY_PLAYBACK,
        href: status === "completed" ? watchShowHref(tmdbId) : titleHref({ mediaType: "tv", tmdbId }),
        label: status === "completed" ? "Watch Again" : "Watch Now",
        action: status === "completed" ? "watch-again" : "watch",
      },
    };
  }

  const summary = await getShowProgressSummary(show);
  const seriesLabel =
    summary.requiredCount > 0
      ? `${summary.watchedRequiredCount} of ${summary.requiredCount} episodes watched`
      : null;

  if (status === "completed" || summary.completed) {
    return {
      backdropPath,
      stillPath: null,
      playback: {
        ...EMPTY_PLAYBACK,
        action: "watch-again",
        href: watchShowHref(tmdbId),
        label: "Watch Again",
        seriesLabel,
      },
    };
  }

  if (summary.caughtUp) {
    return {
      backdropPath,
      stillPath: null,
      playback: {
        ...EMPTY_PLAYBACK,
        action: "none",
        href: titleHref(show),
        label: "Caught Up",
        seriesLabel,
        caughtUp: true,
      },
    };
  }

  const unfinished = latestUnfinishedEpisode(rows);
  if (unfinished) {
    const progress =
      rows.find(
        (row) =>
          row.seasonNumber === unfinished.seasonNumber && row.episodeNumber === unfinished.episodeNumber,
      ) ?? null;
    const episode = await episodeTitle(tmdbId, unfinished.seasonNumber, unfinished.episodeNumber);
    const unfinishedPlayback = hasUnfinishedPlayback(progress);
    return {
      backdropPath,
      stillPath: episode.stillPath,
      playback: {
        ...EMPTY_PLAYBACK,
        action: "resume",
        href: watchEpisodeHref(tmdbId, unfinished.seasonNumber, unfinished.episodeNumber),
        label: "Resume",
        progressRatio: unfinishedPlayback ? playbackRatio(progress) : null,
        remainingSeconds: unfinishedPlayback ? remainingPlaybackSeconds(progress) : null,
        episodeLabel: episodeCode(unfinished.seasonNumber, unfinished.episodeNumber),
        episodeTitle: episode.title,
        seriesLabel,
      },
    };
  }

  const started = rows.some((row) => row.completed || row.positionSeconds > 0);
  if (summary.nextUnwatched && started) {
    const next = summary.nextUnwatched;
    const episode = await episodeTitle(tmdbId, next.seasonNumber, next.episodeNumber);
    return {
      backdropPath,
      stillPath: episode.stillPath,
      playback: {
        ...EMPTY_PLAYBACK,
        action: "next",
        href: watchEpisodeHref(tmdbId, next.seasonNumber, next.episodeNumber),
        label: "Next Episode",
        episodeLabel: episodeCode(next.seasonNumber, next.episodeNumber),
        episodeTitle: episode.title,
        seriesLabel,
      },
    };
  }

  return {
    backdropPath,
    stillPath: null,
    playback: {
      ...EMPTY_PLAYBACK,
      href: watchShowHref(tmdbId),
      label: "Watch Now",
      seriesLabel,
    },
  };
}

async function loadCardItems(
  rows: {
    id: string;
    tmdb_id: number;
    media_type: "movie" | "tv";
    status: ViewingStatus;
    updated_at: string;
    created_at: string;
  }[],
  progressRows: PlaybackProgress[],
): Promise<ViewingCardItem[]> {
  const items = new Array<ViewingCardItem>(rows.length);
  let nextIndex = 0;
  prefetchTitleRules(rows.map((row) => ({ tmdbId: row.tmdb_id, mediaType: row.media_type })));

  async function loadOne() {
    while (nextIndex < rows.length) {
      const index = nextIndex++;
      const row = rows[index];
      const ref = { tmdbId: row.tmdb_id, mediaType: row.media_type };
      let metadata = null;
      try {
        metadata = await getWatchlistMetadata(ref);
      } catch {
        /* Keep the clearable entry. */
      }

      const titleProgress = progressRows.filter(
        (item) => item.tmdbId === row.tmdb_id && item.mediaType === row.media_type,
      );
      const movieProgress = titleProgress.find((item) => item.mediaType === "movie") ?? null;
      const show =
        row.media_type === "tv"
          ? await showPresentation(row.tmdb_id, row.status, titleProgress)
          : {
              backdropPath: (await getMovieDetails(row.tmdb_id))?.backdropPath ?? null,
              stillPath: null,
              playback: moviePresentation(row.tmdb_id, row.status, movieProgress),
            };

      items[index] = {
        ...ref,
        title: `Unavailable title #${row.tmdb_id}`,
        year: null,
        posterPath: null,
        tmdbRating: null,
        ...metadata,
        entryId: row.id,
        status: row.status,
        updatedAt: latestProgressAt(titleProgress, row.updated_at),
        addedAt: latestProgressAt(titleProgress, row.updated_at),
        unavailable: !metadata,
        backdropPath: show.backdropPath,
        stillPath: show.stillPath,
        playback: show.playback,
      };
    }
  }

  await Promise.all(Array.from({ length: Math.min(8, rows.length) }, () => loadOne()));
  return items;
}

function isCompletedCard(item: ViewingCardItem): boolean {
  return item.status === "completed" || item.playback.action === "watch-again";
}

export async function getViewingLibrary(
  collection: "watching" | "completed",
): Promise<{ ok: boolean; items: ViewingCardItem[] }> {
  const [status, progress] = await Promise.all([getViewingRows(), getUserProgressRows()]);
  if (!status.ok) return { ok: false, items: [] };
  const items = await loadCardItems(status.rows, progress ?? []);
  return {
    ok: true,
    items: items.filter((item) => (collection === "completed" ? isCompletedCard(item) : !isCompletedCard(item))),
  };
}

export async function getContinueWatching(limit = 20): Promise<ViewingCardItem[]> {
  try {
    const access = await getWatchlistAccess();
    if (access.status !== "member") return [];
    const result = await getViewingLibrary("watching");
    if (!result.ok) return [];
    return result.items
      .filter((item) => {
        if (item.playback.caughtUp || item.playback.action === "watch-again") return false;
        if (item.mediaType === "movie") return item.playback.action === "resume";
        return item.playback.action === "resume" || item.playback.action === "next";
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit);
  } catch {
    return [];
  }
}

export async function getTitlePlaybackCta(item: MediaReference): Promise<TitlePlaybackCta> {
  const viewing = await getTitleViewingStatus(item);
  const status = viewing.status;
  const progressRows = (await getUserProgressRows()) ?? [];

  if (item.mediaType === "movie") {
    const progress = progressRows.find((row) => row.mediaType === "movie" && row.tmdbId === item.tmdbId) ?? null;
    const playback = moviePresentation(item.tmdbId, status ?? "watching", progress);
    return { href: playback.href, label: playback.label, hint: null };
  }

  const rows = progressRows.filter((row) => row.mediaType === "tv" && row.tmdbId === item.tmdbId);
  if (!status && rows.length === 0) {
    return { href: watchShowHref(item.tmdbId), label: "Watch Now", hint: null };
  }

  const { playback } = await showPresentation(item.tmdbId, status ?? "watching", rows);
  if (playback.caughtUp) {
    return {
      href: watchShowHref(item.tmdbId),
      label: "Watch Now",
      hint: playback.seriesLabel ? `Caught up · ${playback.seriesLabel}` : "Caught up",
    };
  }

  const hint = [playback.episodeLabel, playback.episodeTitle].filter(Boolean).join(" · ") || playback.seriesLabel;
  return { href: playback.href, label: playback.label, hint };
}
