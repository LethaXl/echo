"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

// In-memory only. A history restore may reuse a server tree created before a
// save. Normal forward navigations already render fresh dynamic data.
const rendered = new Map<string, { scope: string; dirty: boolean }>();
const changes = new EventTarget();
const channel = typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
  ? new BroadcastChannel("echo-progress")
  : null;

if (channel) {
  channel.onmessage = () => {
    // Never broadcast titles, user IDs or positions. Check another tab's
    // changes on return to it, without polling or interrupting a running player.
    for (const entry of rendered.values()) entry.dirty = true;
  };
}

export function progressSaved(title: string, player: string) {
  for (const entry of rendered.values()) {
    if (entry.scope === "cave" || entry.scope === title || entry.scope === player) entry.dirty = true;
  }
  changes.dispatchEvent(new Event("saved"));
  channel?.postMessage("saved");
}

export default function ProgressFreshness({ scope, viewer = false }: { scope: string; viewer?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    // Next shares a segment ID across query-only changes such as Cave tabs.
    const key = router.bfcacheId + ":" + scope + window.location.search;

    function check() {
      const dirty = rendered.get(key)?.dirty;
      rendered.delete(key);
      rendered.set(key, { scope, dirty: false });
      // Keep recent history only, even in a long-lived discovery session.
      if (rendered.size > 100) rendered.delete(rendered.keys().next().value!);
      if (dirty) router.refresh();
    }

    check();
    if (viewer) return;
    // An exit save can finish after the destination has already rendered.
    function visible() {
      if (!document.hidden) check();
    }
    changes.addEventListener("saved", check);
    document.addEventListener("visibilitychange", visible);
    window.addEventListener("pageshow", visible);
    return () => {
      changes.removeEventListener("saved", check);
      document.removeEventListener("visibilitychange", visible);
      window.removeEventListener("pageshow", visible);
    };
  }, [router, scope, viewer]);
  return null;
}
