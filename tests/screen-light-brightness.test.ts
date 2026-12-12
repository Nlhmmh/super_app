import assert from "node:assert/strict";
import test from "node:test";
import { createScreenLightBrightness } from "../services/screenLightBrightness.ts";

test("leaving during the brightness read prevents a late activation", async () => {
  let finishRead: (value: number) => void = () => {};
  const current = new Promise<number>((resolve) => {
    finishRead = resolve;
  });
  const writes: number[] = [];
  const session = createScreenLightBrightness({
    read: () => current,
    async write(value) {
      writes.push(value);
    },
  });
  const started = session.start(1, () => true);
  await Promise.resolve();
  await Promise.resolve();
  const stopped = session.stop();
  finishRead(0.4);

  assert.equal(await started, false);
  await stopped;
  assert.deepEqual(writes, []);
});

test("leaving during the native write restores the baseline after the write finishes", async () => {
  let finishWrite: () => void = () => {};
  let writeStarted: () => void = () => {};
  const began = new Promise<void>((resolve) => {
    writeStarted = resolve;
  });
  const pendingWrite = new Promise<void>((resolve) => {
    finishWrite = resolve;
  });
  const writes: number[] = [];
  const session = createScreenLightBrightness({
    async read() {
      return 0.35;
    },
    async write(value) {
      writes.push(value);
      if (value === 1) {
        writeStarted();
        await pendingWrite;
      }
    },
  });
  const started = session.start(1, () => true);
  await began;
  const stopped = session.stop();
  finishWrite();
  assert.equal(await started, false);
  await stopped;
  assert.deepEqual(writes, [1, 0.35]);
});

test("a failed restore retains the original brightness for retry", async () => {
  let restoreAttempts = 0;
  const session = createScreenLightBrightness({
    async read() {
      return 0.3;
    },
    async write(value) {
      if (value === 0.3 && ++restoreAttempts === 1)
        throw new Error("native write failed");
    },
  });
  assert.equal(await session.start(0.9, () => true), true);
  await assert.rejects(session.stop(), /native write failed/);
  await session.stop();
  assert.equal(restoreAttempts, 2);
});

test("a new screen waits for the previous screen's restore before reading or overriding brightness", async () => {
  let brightness = 0.2;
  let firstWriteStarted: () => void = () => {};
  let finishFirstWrite: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    firstWriteStarted = resolve;
  });
  const firstWrite = new Promise<void>((resolve) => {
    finishFirstWrite = resolve;
  });
  const writes: number[] = [];
  const session = createScreenLightBrightness({
    async read() {
      return brightness;
    },
    async write(value) {
      writes.push(value);
      if (value === 1) {
        firstWriteStarted();
        await firstWrite;
      }
      brightness = value;
    },
  });
  const first = session.start(1, () => true);
  await started;
  const stopFirst = session.stop();
  const baselineForNewScreen = session.readCurrent();
  const second = session.start(0.6, () => true);
  finishFirstWrite();
  assert.equal(await first, false);
  await stopFirst;
  assert.equal(await baselineForNewScreen, 0.2);
  assert.equal(await second, true);
  await session.stop();
  assert.deepEqual(writes, [1, 0.2, 0.6, 0.2]);
});
