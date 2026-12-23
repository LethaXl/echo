import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { getWatchlistAccess } from "@/lib/watchlist/access";
import type { MediaType } from "@/types/media";
import type { EpisodeRef, PlaybackProgress } from "./model";

type ProgressRow = {
  tmdb_id: number;
  media_type: MediaType;
  season_number: number | null;
  episode_number: number | null;
  position_seconds: number;
  duration_seconds: number;
  completed: boolean;
  updated_at: string;
};

const PROGRESS_COLUMNS =
  "tmdb_id,media_type,season_number,episode_number,position_seconds,duration_seconds,completed,updated_at";

function toProgress(row: ProgressRow): PlaybackProgress {
  return {
    tmdbId: row.tmdb_id,
    mediaType: row.media_type,
    seasonNumber: row.season_number,
    episodeNumber: row.episode_number,
    positionSeconds: row.position_seconds,
    durationSeconds: row.duration_seconds,
    completed: row.completed,
    updatedAt: row.updated_at,
  };
}

async function memberClient() {
  const access = await getWatchlistAccess();
  if (access.status !== "member") return null;
  return { db: await createClient(), userId: access.userId };
}

export const getUserProgressRows = cache(async (): Promise<PlaybackProgress[] | null> => {
  try {
    const member = await memberClient();
    if (!member) return null;
    const rows: ProgressRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const { data, error } = await member.db
        .from("viewing_progress")
        .select(PROGRESS_COLUMNS)
        .eq("user_id", member.userId)
        .order("updated_at", { ascending: false })
        .order("tmdb_id")
        .range(offset, offset + 499);
      if (error) return null;
      rows.push(...((data ?? []) as ProgressRow[]));
      if (!data || data.length < 500) break;
    }
    return rows.map(toProgress);
  } catch {
    return null;
  }
});

export async function getMovieProgress(tmdbId: number): Promise<PlaybackProgress | null> {
  try {
    const member = await memberClient();
    if (!member) return null;
    const { data, error } = await member.db
      .from("viewing_progress")
      .select(PROGRESS_COLUMNS)
      .eq("user_id", member.userId)
      .eq("media_type", "movie")
      .eq("tmdb_id", tmdbId)
      .maybeSingle<ProgressRow>();
    return error || !data ? null : toProgress(data);
  } catch {
    return null;
  }
}

export async function getEpisodeProgress(
  tmdbId: number,
  seasonNumber: number,
  episodeNumber: number,
): Promise<PlaybackProgress | null> {
  try {
    const member = await memberClient();
    if (!member) return null;
    const { data, error } = await member.db
      .from("viewing_progress")
      .select(PROGRESS_COLUMNS)
      .eq("user_id", member.userId)
      .eq("media_type", "tv")
      .eq("tmdb_id", tmdbId)
      .eq("season_number", seasonNumber)
      .eq("episode_number", episodeNumber)
      .maybeSingle<ProgressRow>();
    return error || !data ? null : toProgress(data);
  } catch {
    return null;
  }
}

export async function getShowProgressRows(tmdbId: number): Promise<PlaybackProgress[]> {
  const rows = await getUserProgressRows();
  return rows?.filter((row) => row.mediaType === "tv" && row.tmdbId === tmdbId) ?? [];
}

export async function getRecentlyWatched(limit = 20): Promise<PlaybackProgress[]> {
  const rows = await getUserProgressRows();
  return rows?.slice(0, limit) ?? [];
}

export function completedEpisodeSet(rows: PlaybackProgress[]): Set<string> {
  return new Set(
    rows
      .filter((row) => row.completed && row.seasonNumber !== null && row.episodeNumber !== null)
      .map((row) => `${row.seasonNumber}-${row.episodeNumber}`),
  );
}

export function latestUnfinishedEpisode(rows: PlaybackProgress[]): EpisodeRef | null {
  const unfinished = rows
    .filter(
      (row) =>
        row.mediaType === "tv" &&
        !row.completed &&
        row.seasonNumber !== null &&
        row.seasonNumber > 0 &&
        row.episodeNumber !== null &&
        row.positionSeconds > 0,
    )
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  return unfinished && unfinished.seasonNumber !== null && unfinished.episodeNumber !== null
    ? { seasonNumber: unfinished.seasonNumber, episodeNumber: unfinished.episodeNumber }
    : null;
}
