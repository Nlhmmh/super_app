type BrightnessPort = {
  read: () => Promise<number>;
  write: (brightness: number) => Promise<void>;
};

/** Serialize native writes so a completed adjustment cannot overwrite a restore. */
export function createScreenLightBrightness(port: BrightnessPort) {
  let original: number | null = null;
  let generation = 0;
  let pending = Promise.resolve();

  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = pending.then(operation);
    pending = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  }

  async function restore() {
    if (original === null) return;
    await port.write(original);
    original = null;
  }

  return {
    readCurrent: () => enqueue(port.read),
    start(brightness: number, canRun: () => boolean): Promise<boolean> {
      const attempt = ++generation;
      const current = () => attempt === generation && canRun();
      return enqueue(async () => {
        if (!current()) return false;
        await restore();
        const baseline = await port.read();
        if (!current()) return false;
        if (!Number.isFinite(baseline))
          throw new Error("Could not read original brightness.");
        original = baseline;
        try {
          await port.write(brightness);
        } catch (error) {
          try {
            await restore();
          } catch (restoreError) {
            throw new AggregateError(
              [error, restoreError],
              "Could not enable or restore brightness.",
            );
          }
          throw error;
        }
        if (current()) return true;
        // A newer request has its own restore queued, so leave it in control.
        if (attempt === generation) await restore();
        return false;
      });
    },
    change(brightness: number): Promise<void> {
      const attempt = generation;
      return enqueue(async () => {
        if (attempt === generation && original !== null)
          await port.write(brightness);
      });
    },
    stop(): Promise<void> {
      generation++;
      return enqueue(restore);
    },
  };
}
