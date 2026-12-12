const TEST_URL = "https://speed.cloudflare.com";
const DOWNLOAD_BYTES = 200_000;
const UPLOAD_BYTES = 500_000;

export type SpeedTestStage = "latency" | "download" | "upload";
export type SpeedTestMeasurement = {
  downloadMbps: number;
  uploadMbps: number | null;
  latencyMs: number;
  jitterMs: number;
};

export type SpeedTestUpdate =
  | { stage: SpeedTestStage }
  | { progress: number; sample?: number }
  | { latencyMs: number; jitterMs: number }
  | { downloadMbps: number }
  | { uploadMbps: number | null };

export class SpeedTestInterrupted extends Error {
  readonly reason: "cancelled" | "timeout";

  constructor(reason: "cancelled" | "timeout") {
    super(reason);
    this.reason = reason;
  }
}

function average(values: number[]) {
  return values.length
    ? values.reduce((total, value) => total + value, 0) / values.length
    : 0;
}

type Options = {
  signal: AbortSignal;
  onUpdate?: (update: SpeedTestUpdate) => void;
  request?: typeof fetch;
  now?: () => number;
  timeoutMs?: number;
};

export async function measureSpeed({
  signal,
  onUpdate,
  request = fetch,
  now = Date.now,
  timeoutMs = 60_000,
}: Options): Promise<SpeedTestMeasurement> {
  if (signal.aborted) throw new SpeedTestInterrupted("cancelled");

  const controller = new AbortController();
  let interruption: SpeedTestInterrupted | undefined;
  let rejectInterrupted: (error: SpeedTestInterrupted) => void = () => {};
  const interrupted = new Promise<never>((_, reject) => {
    rejectInterrupted = reject;
  });

  const stop = (reason: "cancelled" | "timeout") => {
    if (interruption) return;
    interruption = new SpeedTestInterrupted(reason);
    rejectInterrupted(interruption);
    controller.abort();
  };

  const cancel = () => stop("cancelled");
  signal.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(() => stop("timeout"), timeoutMs);
  const emit = (event: SpeedTestUpdate) => {
    if (!controller.signal.aborted) onUpdate?.(event);
  };

  const read = async (
    path: string,
    stage: SpeedTestStage,
    body?: Uint8Array<ArrayBuffer>,
  ) => {
    if (interruption) throw interruption;
    const start = now();
    const response = await request(`${TEST_URL}${path}`, {
      signal: controller.signal,
      method: body ? "POST" : "GET",
      body,
      headers: body
        ? {
            "Cache-Control": "no-cache",
            "Content-Type": "application/octet-stream",
          }
        : { "Cache-Control": "no-cache" },
    });
    if (!response.ok)
      throw new Error(`${stage} test failed: ${response.status}`);
    const data = await response.arrayBuffer();
    if (interruption) throw interruption;
    return { bytes: data.byteLength, elapsed: now() - start };
  };

  const run = async () => {
    emit({ stage: "latency" });
    const latencies: number[] = [];
    for (let index = 0; index < 5; index++) {
      const { elapsed } = await read(
        `/__down?bytes=0&cache=${now()}-${index}`,
        "latency",
      );
      latencies.push(elapsed);
      emit({ progress: (index + 1) / 12 });
    }
    const latencyMs = average(latencies);
    const jitterMs = average(
      latencies
        .slice(1)
        .map((value, index) => Math.abs(value - latencies[index])),
    );
    emit({ latencyMs, jitterMs });

    emit({ stage: "download" });
    const downloads: number[] = [];
    for (let index = 0; index < 5; index++) {
      const { bytes, elapsed } = await read(
        `/__down?bytes=${DOWNLOAD_BYTES}&cache=${now()}-${index}`,
        "download",
      );
      const sample = (bytes * 8) / (Math.max(1, elapsed) * 1000);
      downloads.push(sample);
      emit({ progress: (6 + index) / 12, sample });
    }
    const downloadMbps = average(downloads);
    emit({ downloadMbps });

    emit({ stage: "upload" });
    let uploadMbps: number | null = null;
    const payload = new Uint8Array(UPLOAD_BYTES);
    try {
      const uploads: number[] = [];
      for (let index = 0; index < 2; index++) {
        const { elapsed } = await read("/__up", "upload", payload);
        const sample = (payload.byteLength * 8) / (Math.max(1, elapsed) * 1000);
        uploads.push(sample);
        emit({ progress: (11 + index) / 12, sample });
      }
      uploadMbps = average(uploads);
    } catch (error) {
      if (interruption) throw interruption;
      console.error("Speed-test upload measurement failed:", error);
    }
    emit({ uploadMbps });

    return { latencyMs, jitterMs, downloadMbps, uploadMbps };
  };

  try {
    return await Promise.race([interrupted, run()]);
  } finally {
    clearTimeout(timeout);
    signal.removeEventListener("abort", cancel);
  }
}
