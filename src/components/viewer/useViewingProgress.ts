"use client";

import { useEffect, useRef } from "react";
import { savePlaybackProgress } from "@/lib/viewing-progress/actions";
import {
  PROGRESS_SAVE_INTERVAL_MS,
  WATCH_START_SECONDS,
  reachedCompletion,
  type ProgressSaveInput,
} from "@/lib/viewing-progress/model";
import type { ViewerContent } from "@/lib/viewer/types";

type PlaybackSnapshot = {
  playing: boolean;
  position: number;
  exact: () => number;
};

function payload(
  content: ViewerContent,
  positionSeconds: number,
  completed: boolean,
): ProgressSaveInput {
  return {
    tmdbId: content.tmdbId,
    mediaType: content.mediaType,
    seasonNumber: content.episode?.seasonNumber ?? null,
    episodeNumber: content.episode?.episodeNumber ?? null,
    positionSeconds: Math.min(content.runtimeSeconds, Math.max(0, Math.round(positionSeconds))),
    durationSeconds: content.runtimeSeconds,
    completed,
    clientUpdatedAt: new Date().toISOString(),
  };
}

async function persist(input: ProgressSaveInput, keepalive: boolean) {
  if (keepalive) {
    try {
      await fetch("/api/viewing-progress", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        keepalive: true,
      });
      return;
    } catch {
      // Fall through to the server action if the beacon-style request cannot start.
    }
  }
  await savePlaybackProgress(input);
}

/** Saves resume points from the existing simulated player without writing on open. */
export default function useViewingProgress(content: ViewerContent, playback: PlaybackSnapshot) {
  const started = useRef(false);
  const playedMs = useRef(0);
  const lastPlayingAt = useRef<number | null>(null);
  const completed = useRef(false);
  const lastSavedAt = useRef(0);
  const playbackRef = useRef(playback);
  const contentRef = useRef(content);
  const saveRef = useRef<(force: boolean, keepalive: boolean) => void>(() => {});

  useEffect(() => {
    playbackRef.current = playback;
    contentRef.current = content;
    saveRef.current = (force, keepalive) => {
      if (!started.current) return;
      const current = contentRef.current;
      const exact = playbackRef.current.exact();
      if (reachedCompletion(exact, current.runtimeSeconds)) completed.current = true;
      const now = Date.now();
      if (!force && now - lastSavedAt.current < PROGRESS_SAVE_INTERVAL_MS) return;
      lastSavedAt.current = now;
      void persist(payload(current, exact, completed.current), keepalive);
    };
  });

  useEffect(() => {
    started.current = false;
    playedMs.current = 0;
    lastPlayingAt.current = null;
    completed.current = false;
    lastSavedAt.current = 0;
  }, [content.key]);

  useEffect(() => {
    if (playback.playing) {
      lastPlayingAt.current = performance.now();
      return;
    }
    if (lastPlayingAt.current !== null) {
      playedMs.current += performance.now() - lastPlayingAt.current;
      lastPlayingAt.current = null;
    }
    if (started.current) saveRef.current(true, false);
  }, [playback.playing]);

  useEffect(() => {
    if (!playback.playing) return;
    const timer = window.setInterval(() => {
      if (lastPlayingAt.current !== null) {
        playedMs.current += performance.now() - lastPlayingAt.current;
        lastPlayingAt.current = performance.now();
      }
      if (!started.current && playedMs.current >= WATCH_START_SECONDS * 1000) {
        started.current = true;
        saveRef.current(true, false);
        return;
      }
      saveRef.current(false, false);
    }, 250);
    return () => window.clearInterval(timer);
  }, [playback.playing, content.key]);

  useEffect(() => {
    if (playback.position === 0 && completed.current) completed.current = false;
    if (reachedCompletion(playback.position, content.runtimeSeconds) && started.current) {
      completed.current = true;
      saveRef.current(true, false);
    }
  }, [playback.position, content.runtimeSeconds]);

  useEffect(() => {
    const flush = () => saveRef.current(true, true);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      flush();
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [content.key]);
}
