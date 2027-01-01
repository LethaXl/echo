import "server-only";

import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { lookUpSubscription } from "@/lib/subscriptions/queries";
import { getTvShowDetails } from "@/lib/tmdb/details";
import { getTitleViewingStatus } from "@/lib/viewing-status/queries";
import type { ViewingStatus } from "@/lib/viewing-status/model";
import { getShowProgressSummary } from "./show";
import { validProgressSave, type ProgressSaveInput } from "./model";

const MISSING_PROGRESS_CODES = new Set(["PGRST202", "PGRST205", "42883", "42P01"]);

async function upsertViewingStatus(tmdbId: number, mediaType: "movie" | "tv", status: ViewingStatus) {
  const db = await createClient();
  const user = await getCurrentUser();
  if (!user) throw new Error("Missing session");
  const { error } = await db.from("viewing_status").upsert(
    { user_id: user.id, tmdb_id: tmdbId, media_type: mediaType, status },
    { onConflict: "user_id,tmdb_id,media_type" },
  );
  if (error) throw error;
}

async function syncTitleStatus(input: ProgressSaveInput) {
  if (input.mediaType === "movie") {
    await upsertViewingStatus(input.tmdbId, "movie", input.completed ? "completed" : "watching");
    return;
  }

  // Position-only saves keep the show Watching without reloading every season from TMDB.
  if (!input.completed) {
    const current = await getTitleViewingStatus({ tmdbId: input.tmdbId, mediaType: "tv" });
    if (!current.ok) throw new Error("Viewing status unavailable");
    if (current.status !== "watching") await upsertViewingStatus(input.tmdbId, "tv", "watching");
    return;
  }

  const show = await getTvShowDetails(input.tmdbId);
  if (!show) {
    await upsertViewingStatus(input.tmdbId, "tv", "watching");
    return;
  }

  const summary = await getShowProgressSummary(show);
  // Ongoing shows that are fully caught up stay Watching in the existing status UI.
  await upsertViewingStatus(input.tmdbId, "tv", summary.completed ? "completed" : "watching");
}

export async function savePlaybackProgress(input: unknown) {
  if (!validProgressSave(input)) return { ok: false, ignored: false };
  if (!isSupabaseConfigured()) return { ok: false, ignored: false };

  try {
    const user = await getCurrentUser();
    if (!user) return { ok: false, ignored: false };
    const lookup = await lookUpSubscription(user.id);
    if (!lookup.ok || !lookup.subscription) return { ok: false, ignored: false };

    const db = await createClient();
    const { data, error } = await db.rpc("save_viewing_progress", {
      p_tmdb_id: input.tmdbId,
      p_media_type: input.mediaType,
      p_season_number: input.seasonNumber,
      p_episode_number: input.episodeNumber,
      p_position_seconds: input.positionSeconds,
      p_duration_seconds: input.durationSeconds,
      p_completed: input.completed,
      p_client_updated_at: input.clientUpdatedAt,
    });

    if (error) {
      if (error.code && MISSING_PROGRESS_CODES.has(error.code)) return { ok: false, ignored: false };
      return { ok: false, ignored: false };
    }

    // A stale request returns false and must not change viewing status.
    if (data === false) return { ok: true, ignored: true };

    if (data !== true) return { ok: false, ignored: false };
    await syncTitleStatus(input);
    return { ok: true, ignored: false };
  } catch {
    return { ok: false, ignored: false };
  }
}
