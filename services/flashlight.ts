export type SosPulse = { on: boolean; durationMs: number };

export function createSosPattern(unitMs = 100): SosPulse[] {
  if (!Number.isFinite(unitMs) || unitMs <= 0) {
    throw new RangeError("SOS timing unit must be a positive number.");
  }

  const pattern: SosPulse[] = [];
  const letters = ["...", "---", "..."];
  letters.forEach((letter, letterIndex) => {
    [...letter].forEach((symbol, symbolIndex) => {
      pattern.push({ on: true, durationMs: unitMs * (symbol === "." ? 1 : 3) });
      if (symbolIndex < letter.length - 1) {
        pattern.push({ on: false, durationMs: unitMs });
      }
    });
    if (letterIndex < letters.length - 1) {
      pattern.push({ on: false, durationMs: unitMs * 3 });
    }
  });
  pattern.push({ on: false, durationMs: unitMs * 7 });
  return pattern;
}

export function remainingTimeSeconds(
  deadline: number,
  now = Date.now(),
): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function getAutoOffDeadline(
  durationSeconds: number,
  now = Date.now(),
): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    throw new RangeError("Flashlight duration must be a positive number.");
  }
  return now + durationSeconds * 1000;
}

/** A permission or battery check can finish after its start request was stopped. */
export function createFlashlightStartGate() {
  let generation = 0;
  return {
    begin: () => ++generation,
    isCurrent: (attempt: number) => attempt === generation,
    invalidate: () => {
      generation++;
    },
  };
}
