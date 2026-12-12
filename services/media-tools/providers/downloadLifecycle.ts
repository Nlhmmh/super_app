import type { MediaDownload } from "@/services/media-tools/mediaDatabase";

export const PROGRESS_INTERVAL_MS = 900;
export const APP_BACKGROUNDED_MESSAGE =
  "Paused while the app is in the background. Resume when the app is open.";

export type DownloadLifecycle = {
  update: (changes: Partial<MediaDownload>) => Promise<void>;
  isDownloading: () => boolean;
  setSpeed: (speed: number) => void;
  canContinue: () => boolean;
};
