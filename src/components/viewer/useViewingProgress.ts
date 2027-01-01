"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import {
  PROGRESS_SAVE_INTERVAL_MS,
  WATCH_START_SECONDS,
  reachedCompletion,
  type ProgressSaveInput,
} from "@/lib/viewing-progress/model";
import { ProgressQueue } from "@/lib/viewing-progress/save-queue";
import type { ViewerContent } from "@/lib/viewer/types";
import { progressSaved } from "./ProgressFreshness";

type PlaybackSnapshot = {
  playing: boolean;
  position: number;
  exact: () => number;
};

async function persist(input: ProgressSaveInput, key: string) {
  const response = await fetch("/api/viewing-progress", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    keepalive: true,
    redirect: "error",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) return false;
  const result = await response.json();
  if (result?.ok !== true || typeof result.ignored !== "boolean") return false;
  // A stale write is terminal too. Never retry it with a newer timestamp.
  if (!result.ignored) progressSaved("/" + input.mediaType + "/" + input.tmdbId, key);
  return true;
}

// SimulatedPlayer is keyed by movie/episode. Its queue can finish draining
// after unmount without reading playback state from the next episode.
export default function useViewingProgress(content: ViewerContent, playback: PlaybackSnapshot) {
  const [queue] = useState(() => new ProgressQueue((input) => persist(input, content.key)));
  const playedMs = useRef(0);
  const playingSince = useRef<number | null>(null);
  const completed = useRef(false);
  const lastCheckpoint = useRef<number | null>(null);

  const checkpoint = useEffectEvent((force: boolean) => {
    const now = performance.now();
    const elapsed = playedMs.current + (playingSince.current === null ? 0 : now - playingSince.current);
    if (elapsed < WATCH_START_SECONDS * 1000) return;

    const exact = playback.exact();
    const crossing = !completed.current && reachedCompletion(exact, content.runtimeSeconds);
    if (!force && !crossing && lastCheckpoint.current !== null &&
        now - lastCheckpoint.current < PROGRESS_SAVE_INTERVAL_MS) return;

    completed.current ||= crossing;
    lastCheckpoint.current = now;
    queue.save({
      tmdbId: content.tmdbId,
      mediaType: content.mediaType,
      seasonNumber: content.episode?.seasonNumber ?? null,
      episodeNumber: content.episode?.episodeNumber ?? null,
      positionSeconds: Math.min(content.runtimeSeconds, Math.max(0, Math.round(exact))),
      durationSeconds: content.runtimeSeconds,
      completed: completed.current,
    });
  });

  useEffect(() => {
    if (playback.position === 0 && completed.current) {
      completed.current = false;
      playedMs.current = 0;
      if (playingSince.current !== null) playingSince.current = performance.now();
      lastCheckpoint.current = null;
    }
    if (reachedCompletion(playback.position, content.runtimeSeconds) && !completed.current) {
      checkpoint(false);
    }
  }, [playback.position, content.runtimeSeconds]);

  useEffect(() => {
    if (!playback.playing) {
      checkpoint(true);
      return;
    }
    playingSince.current = performance.now();
    const timer = window.setInterval(() => checkpoint(false), 250);
    return () => {
      window.clearInterval(timer);
      if (playingSince.current !== null) playedMs.current += performance.now() - playingSince.current;
      playingSince.current = null;
    };
  }, [playback.playing]);

  useEffect(() => {
    const flush = () => checkpoint(true);
    const onHide = () => {
      if (document.hidden) flush();
    };
    const retry = () => queue.retry();
    window.addEventListener("online", retry);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      window.removeEventListener("online", retry);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [queue]);
}
