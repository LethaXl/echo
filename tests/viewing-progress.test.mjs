import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import ts from "typescript";
import { ProgressQueue } from "../src/lib/viewing-progress/save-queue.ts";
import {
  reachedCompletion, resumePosition, validProgressSave,
  PROGRESS_SAVE_INTERVAL_MS, WATCH_START_SECONDS,
} from "../src/lib/viewing-progress/model.ts";

function snapshot(positionSeconds) {
  return {
    tmdbId: 550, mediaType: "movie", seasonNumber: null, episodeNumber: null,
    positionSeconds, durationSeconds: 1000, completed: reachedCompletion(positionSeconds, 1000),
  };
}

test("one completion through credits, pause and exit, then a new replay cycle", async () => {
  const sent = [];
  const queue = new ProgressQueue(async input => { sent.push(input); return true; });
  assert.equal(WATCH_START_SECONDS, 1);
  assert.equal(PROGRESS_SAVE_INTERVAL_MS, 15000);
  for (const position of [1, 16, 949, 950, 951, 966, 999, 1000, 1000, 1, 950]) {
    queue.save(snapshot(position));
    await settle();
  }
  assert.deepEqual(sent.map(x => x.positionSeconds), [1, 16, 949, 950, 1, 950]);
  assert.equal(resumePosition(sent[2], 1000), 949);
  assert.equal(resumePosition(sent[3], 1000), 0);
});

test("one in flight, latest pending wins even on a backwards seek", async () => {
  const sent = [];
  let release;
  const queue = new ProgressQueue(input => {
    sent.push(input);
    return new Promise(resolve => { release = resolve; });
  });
  for (const position of [1, 16, 30, 10, 10]) queue.save(snapshot(position));
  assert.equal(sent.length, 1);
  release(true);
  await settle();
  assert.deepEqual(sent.map(x => x.positionSeconds), [1, 10]);
  assert.ok(sent[0].clientUpdatedAt < sent[1].clientUpdatedAt);
  queue.save(snapshot(11));
  queue.save(snapshot(10));
  release(true);
  await settle();
  queue.save(snapshot(10));
  assert.equal(sent.length, 2);
});

test("failed acknowledgement retries only on demand with original timestamp", async () => {
  const sent = [];
  const queue = new ProgressQueue(async input => {
    sent.push(input);
    if (sent.length === 1) throw new Error("offline");
    return sent.length > 2;
  });
  queue.save(snapshot(950));
  await settle();
  assert.equal(sent.length, 1);
  queue.retry();
  await settle();
  assert.equal(sent.length, 2);
  queue.save(snapshot(999));
  await settle();
  queue.retry();
  queue.save(snapshot(1000));
  assert.equal(sent.length, 3);
  assert.equal(new Set(sent.map(x => x.clientUpdatedAt)).size, 1);
});

test("a failed checkpoint does not displace newer pending completion", async () => {
  const sent = [];
  const queue = new ProgressQueue(async input => { sent.push(input); return input.completed; });
  queue.save(snapshot(940));
  queue.save(snapshot(950));
  await settle();
  queue.retry();
  assert.deepEqual(sent.map(x => x.completed), [false, true]);
});

test("only valid movie and episode saves pass validation", () => {
  const valid = { ...snapshot(10), clientUpdatedAt: new Date().toISOString() };
  assert.equal(validProgressSave(valid), true);
  assert.equal(validProgressSave({ ...valid, mediaType: "tv", seasonNumber: 0, episodeNumber: 1 }), true);
  for (const value of [null, [], {}, { ...valid, positionSeconds: 1001 },
    { ...valid, clientUpdatedAt: null }, { ...valid, mediaType: "tv" }]) {
    assert.equal(validProgressSave(value), false);
  }
});

// Structural guardrails complement the production browser measurements.
function source(path) {
  return readFileSync(new URL("../src/" + path, import.meta.url), "utf8");
}

test("checkpoints use JSON without a Server Action or route invalidation", () => {
  const hook = source("components/viewer/useViewingProgress.ts");
  assert.match(hook, /fetch\(["']\/api\/viewing-progress["']/);
  assert.doesNotMatch(hook, /viewing-progress\/actions|router\.refresh/);
  const server = source("lib/viewing-progress/actions.ts") + source("app/api/viewing-progress/route.ts");
  assert.match(server, /import ["']server-only["']/);
  assert.doesNotMatch(server, /revalidatePath|["']use server["']/);
});

test("high-volume links cannot prefetch on viewport entry or rotation", () => {
  for (const name of ["media/MediaCard", "home/CinematicHero", "details/SeasonGrid",
    "details/EpisodeList", "viewer/SimulatedPlayer", "viewing-status/ViewingLibraryCard", "NavLink"]) {
    const path = "components/" + name + ".tsx";
    const file = ts.createSourceFile(path, source(path), ts.ScriptTarget.Latest);
    let links = 0;
    function inspect(node) {
      if ((ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) &&
          ["Link", "ButtonLink"].includes(node.tagName.getText(file))) {
        links++;
        const prop = node.attributes.properties.find(attr =>
          ts.isJsxAttribute(attr) && attr.name.getText(file) === "prefetch");
        assert.equal(prop?.initializer?.expression?.kind, ts.SyntaxKind.FalseKeyword, path);
      }
      ts.forEachChild(node, inspect);
    }
    inspect(file);
    assert.ok(links > 0, path);
  }
});
