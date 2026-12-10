import * as Haptics from "expo-haptics";

export type HapticFeedbackType = "light" | "medium" | "selection" | "success";

let lastHapticAt = 0;
const HAPTIC_INTERVAL_MS = 60;

export function triggerHapticFeedback(
  type: HapticFeedbackType,
  enabled: boolean,
): void {
  if (!enabled) return;
  const now = Date.now();
  if (now - lastHapticAt < HAPTIC_INTERVAL_MS) return;
  lastHapticAt = now;

  const feedback =
    type === "selection"
      ? Haptics.selectionAsync()
      : type === "success"
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(
            type === "medium"
              ? Haptics.ImpactFeedbackStyle.Medium
              : Haptics.ImpactFeedbackStyle.Light,
          );
  void feedback.catch((error: unknown) => {
    console.warn("Haptic feedback is unavailable:", error);
  });
}
