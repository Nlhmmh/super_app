import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { useMemo } from "react";
import {
  FadeIn,
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";

/**
 * Motion helpers for the downloader. Every animation is gated by the
 * persisted motion mode and the system reduced-motion setting, so callers
 * pass the returned values straight to `entering` / `exiting` / `layout`
 * (undefined means "no animation").
 */
export function useDownloaderMotion() {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  return useMemo(() => {
    const resolved = resolveMotionPreferences(motionPreferences, reducedMotion);
    const animate = resolved.pressAnimations;
    return {
      animate,
      fadeIn: animate ? FadeIn.duration(motion.duration.fast) : undefined,
      fadeOut: animate ? FadeOut.duration(motion.duration.fast) : undefined,
      layout: animate
        ? LinearTransition.duration(motion.layout.transition)
        : undefined,
      /** Staggered entrance; only on the decorative-motion modes. */
      entrance: (index: number) =>
        resolved.entranceAnimations
          ? FadeInDown.duration(motion.duration.normal).delay(
              Math.min(index * motion.stagger.section, motion.stagger.maxDelay),
            )
          : undefined,
    };
  }, [motionPreferences, reducedMotion]);
}
