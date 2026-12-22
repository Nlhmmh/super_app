import assert from "node:assert/strict";
import test from "node:test";

import type { AudioTrack } from "../contexts/AudioPlayerContext";
import {
  buildPlaybackSession,
  createPlaybackSessionWriter,
  createRestorePlan,
  getRestorePosition,
  isCountableListenStatus,
  MAX_SESSION_QUEUE,
  parsePlaybackSession,
  parseRememberSessionPreference,
  serializePlaybackSession,
  toSessionTrack,
  type PlaybackSession,
  type SessionTrack,
} from "../services/music/playbackSession.ts";

const music = (n: number, extra: Partial<AudioTrack> = {}): AudioTrack => ({
  kind: "music",
  id: `asset-${n}`,
  uri: `file:///music/track-${n}.mp3`,
  filename: `track-${n}.mp3`,
  title: `Track ${n}`,
  duration: 200,
  ...extra,
});

const baseInput = (queue: AudioTrack[], currentIndex: number) => ({
  queue,
  originalQueue: queue,
  currentIndex,
  positionSeconds: 42,
  durationSeconds: 200,
  shuffle: false,
  repeat: "all" as const,
  now: 1_000,
});

const sessionOf = (queue: AudioTrack[], currentIndex: number): PlaybackSession => {
  const session = buildPlaybackSession(baseInput(queue, currentIndex));
  assert.ok(session);
  return session;
};

const radio: AudioTrack = {
  kind: "radio",
  uri: "https://stream.example/radio",
  title: "Radio",
  station: { stationuuid: "s1" } as AudioTrack["station"],
};

test("session round-trips through serialization with stable IDs", () => {
  const session = sessionOf([music(1), music(2), music(3)], 1);
  const parsed = parsePlaybackSession(serializePlaybackSession(session));
  assert.deepEqual(parsed, session);
  assert.equal(parsed?.tracks[parsed.queue[parsed.currentIndex]].id, "asset-2");
  assert.equal(parsed?.positionSeconds, 42);
  assert.equal(parsed?.repeat, "all");
  assert.equal(parsed?.playbackRate, null);
});

test("radio is never remembered as a music session", () => {
  assert.equal(toSessionTrack(radio), null);
  assert.equal(buildPlaybackSession(baseInput([radio], 0)), null);
  assert.equal(buildPlaybackSession(baseInput([], 0)), null);
});

test("duplicate queue entries share one stored track and keep order", () => {
  const a = music(1);
  const b = music(2);
  const session = sessionOf([a, b, a], 2);
  assert.equal(session.tracks.length, 2);
  assert.deepEqual(session.queue, [0, 1, 0]);
  assert.equal(session.currentIndex, 2);
});

test("long queues are windowed around the current track", () => {
  const queue = Array.from({ length: MAX_SESSION_QUEUE + 300 }, (_, i) => music(i));
  const session = sessionOf(queue, 650);
  assert.equal(session.queue.length, MAX_SESSION_QUEUE);
  assert.equal(session.tracks[session.queue[session.currentIndex]].uri, queue[650].uri);
});

test("corrupted, old or inconsistent data is discarded", () => {
  const valid = sessionOf([music(1), music(2)], 0);
  const mutate = (patch: Record<string, unknown>) =>
    JSON.stringify({ ...valid, ...patch });
  assert.equal(parsePlaybackSession(null), null);
  assert.equal(parsePlaybackSession("{not json"), null);
  assert.equal(parsePlaybackSession("[]"), null);
  assert.equal(parsePlaybackSession(mutate({ version: 0 })), null);
  assert.equal(parsePlaybackSession(mutate({ tracks: [] })), null);
  assert.equal(parsePlaybackSession(mutate({ queue: [0, 7] })), null);
  assert.equal(parsePlaybackSession(mutate({ currentIndex: 5 })), null);
  assert.equal(parsePlaybackSession(mutate({ repeat: "forever" })), null);
  assert.equal(parsePlaybackSession(mutate({ shuffle: "yes" })), null);
  assert.equal(
    parsePlaybackSession(mutate({ tracks: [valid.tracks[0], valid.tracks[0]] })),
    null,
  );
  assert.equal(parsePlaybackSession(mutate({ tracks: [radio, valid.tracks[1]] })), null);
  // Invalid numeric fields fall back safely instead of failing the session.
  assert.equal(parsePlaybackSession(mutate({ positionSeconds: -5 }))?.positionSeconds, 0);
});

test("restore position clamps finished and invalid positions", () => {
  assert.equal(getRestorePosition(42, 200), 42);
  assert.equal(getRestorePosition(199.5, 200), 0);
  assert.equal(getRestorePosition(250, 200), 0);
  assert.equal(getRestorePosition(-3, 200), 0);
  assert.equal(getRestorePosition(Number.NaN, 200), 0);
  assert.equal(getRestorePosition(42, 0), 42);
});

const resolveAll = (session: PlaybackSession, missing: string[] = []) =>
  session.tracks.map((track): SessionTrack | null =>
    missing.includes(track.uri) ? null : track,
  );

test("restore plan keeps queue, current track and position", () => {
  const session = { ...sessionOf([music(1), music(2), music(3)], 1), shuffle: true };
  const plan = createRestorePlan(session, resolveAll(session));
  assert.ok(plan);
  assert.deepEqual(plan.queue.map((t) => t.id), ["asset-1", "asset-2", "asset-3"]);
  assert.equal(plan.currentIndex, 1);
  assert.equal(plan.positionSeconds, 42);
  assert.equal(plan.shuffle, true);
  assert.equal(plan.currentReplaced, false);
});

test("deleted tracks are removed and order is preserved", () => {
  const session = sessionOf([music(1), music(2), music(3), music(4)], 2);
  const plan = createRestorePlan(session, resolveAll(session, [music(2).uri]));
  assert.ok(plan);
  assert.deepEqual(plan.queue.map((t) => t.id), ["asset-1", "asset-3", "asset-4"]);
  assert.equal(plan.queue[plan.currentIndex].id, "asset-3");
  assert.equal(plan.positionSeconds, 42);
  assert.deepEqual(plan.originalQueue.map((t) => t.id), ["asset-1", "asset-3", "asset-4"]);
});

test("a deleted current track is replaced by the next, else previous, from 0:00", () => {
  const session = { ...sessionOf([music(1), music(2), music(3)], 1), repeat: "single" as const };
  const next = createRestorePlan(session, resolveAll(session, [music(2).uri]));
  assert.equal(next?.queue[next.currentIndex].id, "asset-3");
  assert.equal(next?.positionSeconds, 0);
  assert.equal(next?.currentReplaced, true);
  assert.equal(next?.repeat, "none");

  const previous = createRestorePlan(
    session,
    resolveAll(session, [music(2).uri, music(3).uri]),
  );
  assert.equal(previous?.queue[previous.currentIndex].id, "asset-1");
  assert.equal(previous?.positionSeconds, 0);
});

test("a renamed track resolves by stable id to its new uri", () => {
  const session = sessionOf([music(1), music(2)], 1);
  const renamed: SessionTrack = {
    ...session.tracks[1],
    uri: "file:///music/renamed.mp3",
    filename: "renamed.mp3",
  };
  const plan = createRestorePlan(session, [session.tracks[0], renamed]);
  assert.equal(plan?.queue[plan.currentIndex].uri, "file:///music/renamed.mp3");
  assert.equal(plan?.queue[plan.currentIndex].id, "asset-2");
  assert.equal(plan?.positionSeconds, 42);
});

test("a naturally completed track is not restored at its end", () => {
  const session = { ...sessionOf([music(1)], 0), positionSeconds: 200 };
  assert.equal(createRestorePlan(session, resolveAll(session))?.positionSeconds, 0);
});

test("nothing is restored when every track is unavailable", () => {
  const session = sessionOf([music(1), music(2)], 0);
  assert.equal(
    createRestorePlan(session, resolveAll(session, [music(1).uri, music(2).uri])),
    null,
  );
});

test("writer serializes writes so only the latest snapshot lands last", async () => {
  const written: string[] = [];
  const releases: (() => void)[] = [];
  const writer = createPlaybackSessionWriter({
    write: (raw) =>
      new Promise<void>((resolve) => {
        releases.push(() => {
          written.push(raw);
          resolve();
        });
      }),
    remove: async () => {
      written.push("REMOVED");
    },
  });
  const at = (position: number) => ({ ...sessionOf([music(1)], 0), positionSeconds: position });
  void writer.save(at(1));
  await Promise.resolve();
  await Promise.resolve();
  void writer.save(at(2));
  void writer.save(at(3));
  const done = writer.flush();
  while (releases.length > 0 || written.length < 2) {
    const release = releases.shift();
    if (release) release();
    await new Promise((resolve) => setImmediate(resolve));
  }
  await done;
  assert.deepEqual(
    written.map((raw) => parsePlaybackSession(raw)?.positionSeconds),
    [1, 3],
  );
});

test("a clear after a save always wins", async () => {
  const log: string[] = [];
  const writer = createPlaybackSessionWriter({
    write: async () => {
      log.push("write");
    },
    remove: async () => {
      log.push("remove");
    },
  });
  void writer.save(sessionOf([music(1)], 0));
  void writer.clear();
  await writer.flush();
  assert.deepEqual(log, ["remove"]);
  void writer.save(sessionOf([music(1)], 0));
  await writer.flush();
  assert.deepEqual(log, ["remove", "write"]);
});

test("writer reports storage failures and keeps working", async () => {
  const errors: unknown[] = [];
  let fail = true;
  const log: string[] = [];
  const writer = createPlaybackSessionWriter(
    {
      write: async () => {
        if (fail) throw new Error("disk full");
        log.push("write");
      },
      remove: async () => undefined,
    },
    (error) => errors.push(error),
  );
  await writer.save(sessionOf([music(1)], 0));
  fail = false;
  await writer.save(sessionOf([music(1)], 0));
  assert.equal(errors.length, 1);
  assert.deepEqual(log, ["write"]);
});

test("remember-session preference defaults to on", () => {
  assert.equal(parseRememberSessionPreference(null), true);
  assert.equal(parseRememberSessionPreference("true"), true);
  assert.equal(parseRememberSessionPreference("garbage"), true);
  assert.equal(parseRememberSessionPreference("false"), false);
});

test("a restored paused session never counts as a play or listening time", () => {
  const track = music(1);
  const paused = { playing: false, isLoaded: true, didJustFinish: false };
  assert.equal(isCountableListenStatus(track, paused), false);
  assert.equal(
    isCountableListenStatus(track, { ...paused, isLoaded: false }),
    false,
  );
  assert.equal(isCountableListenStatus(radio, { ...paused, playing: true }), false);
  assert.equal(isCountableListenStatus(null, { ...paused, playing: true }), false);
  assert.equal(isCountableListenStatus(track, { ...paused, playing: true }), true);
});
