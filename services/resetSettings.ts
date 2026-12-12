type ResetStep = { id: string; clear: () => Promise<void> };

export async function resetSettings(steps: readonly ResetStep[]) {
  const failures: { id: string; cause: unknown }[] = [];
  for (const { id, clear } of steps) {
    try {
      await clear();
    } catch (cause) {
      failures.push({ id, cause });
    }
  }
  return failures;
}
