import assert from "node:assert/strict";
import test from "node:test";
import {
measureSpeed,
SpeedTestInterrupted,
type SpeedTestUpdate,
} from "../services/speed-test/measureSpeed.ts";

function successfulRequest(input: RequestInfo | URL) {
  const url = new URL(String(input));
  const bytes = Number(url.searchParams.get("bytes") ?? 0);
  return Promise.resolve(new Response(new Uint8Array(bytes)));
}

test("speed test reports all stages and measures a fresh run after cancellation", async () => {
  const controller = new AbortController();
  let finishResponse: (response: Response) => void = () => {};
  const updates: SpeedTestUpdate[] = [];
  const cancelled = measureSpeed({
    signal: controller.signal,
    onUpdate: (event) => updates.push(event),
    request: () =>
      new Promise<Response>((resolve) => {
        finishResponse = resolve;
      }),
  });
  controller.abort();
  await assert.rejects(
    cancelled,
    (error) =>
      error instanceof SpeedTestInterrupted && error.reason === "cancelled",
  );
  finishResponse(new Response());
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(updates, [{ stage: "latency" }]);

  const logs: SpeedTestUpdate[] = [];
  let time = 0;
  const result = await measureSpeed({
    signal: new AbortController().signal,
    request: successfulRequest,
    now: () => (time += 20),
    onUpdate: (event) => logs.push(event),
  });
  assert.deepEqual(result, {
    latencyMs: 20,
    jitterMs: 0,
    downloadMbps: 80,
    uploadMbps: 200,
  });
  assert.deepEqual(
    logs.filter((event) => "stage" in event),
    [{ stage: "latency" }, { stage: "download" }, { stage: "upload" }],
  );
});

test("a stalled request times out even if the transport does not reject on abort", async () => {
  let transportSignal: AbortSignal | undefined;
  await assert.rejects(
    measureSpeed({
      signal: new AbortController().signal,
      timeoutMs: 5,
      request: (_input, options) => {
        transportSignal = options?.signal ?? undefined;
        return new Promise<Response>(() => {});
      },
    }),
    (error) =>
      error instanceof SpeedTestInterrupted && error.reason === "timeout",
  );
  assert.equal(transportSignal?.aborted, true);
});
