import type { DownloadStatus } from "@/services/media-tools/mediaDatabase";
import type { ColorPalette } from "@/theme/types";
import type { Ionicons } from "@expo/vector-icons";

type IconName = keyof typeof Ionicons.glyphMap;

/** Icon per status; always shown with the status text, never colour alone. */
export const STATUS_ICONS: Record<DownloadStatus, IconName> = {
  queued: "time-outline",
  preparing: "hourglass-outline",
  downloading: "arrow-down-circle-outline",
  paused: "pause-circle-outline",
  waiting_for_network: "cloud-offline-outline",
  interrupted: "alert-circle-outline",
  recovering: "refresh-circle-outline",
  processing: "construct-outline",
  finalizing: "save-outline",
  completed: "checkmark-circle",
  failed: "alert-circle",
  cancelled: "close-circle",
};

export function statusColor(
  status: DownloadStatus,
  theme: ColorPalette,
): string {
  switch (status) {
    case "completed":
      return theme.tertiary;
    case "failed":
      return theme.error;
    case "downloading":
    case "preparing":
    case "processing":
    case "finalizing":
    case "recovering":
      return theme.primary;
    default:
      return theme.onSurfaceVariant;
  }
}

/** Stages whose progress cannot be measured (indeterminate indicator). */
export function isIndeterminateStage(status: DownloadStatus): boolean {
  return (
    status === "preparing" ||
    status === "processing" ||
    status === "finalizing" ||
    status === "recovering"
  );
}
