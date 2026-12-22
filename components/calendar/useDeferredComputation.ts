import { useEffect, useState } from "react";

/**
 * Runs `compute` one frame after the screen paints instead of during render,
 * so heavier list derivations never delay a tab or month appearing. The
 * previous value stays visible while a new one is computed. `compute` must
 * be stable (wrap it in useCallback).
 */
export function useDeferredComputation<T>(compute: () => T): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => {
        if (!cancelled) setValue(compute());
      }, 0);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [compute]);
  return value;
}
