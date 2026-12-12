import { useCallback, useRef, useState } from "react";
import type { AudioStatus } from "expo-audio";
import type { AudioTrack } from "@/contexts/AudioPlayerContext";
import { isMusicTrack } from "@/services/music/playbackLockScreen";
import {
  addPlaybackTime,
  createPlaybackEvent,
  finishPlaybackEvent,
} from "@/services/music/playbackHistoryStore";

export function usePlaybackHistory() {
  const [historyError, setHistoryError] = useState<string | null>(null);
  const listenSessionRef = useRef<{
    id: string;
    track: AudioTrack;
    lastPosition: number;
    pendingSeconds: number;
  } | null>(null);
  const trackingOperationsRef = useRef<Promise<void>>(Promise.resolve());

  const enqueueTrackingOperation = useCallback(
    (operation: () => Promise<void>) => {
      trackingOperationsRef.current = trackingOperationsRef.current
        .then(operation)
        .then(() =>
          setHistoryError((currentError) =>
            currentError ? null : currentError,
          ),
        )
        .catch((trackingError: unknown) => {
          console.error(
            "Failed to record music playback history:",
            trackingError,
          );
          setHistoryError(
            trackingError instanceof Error
              ? trackingError.message
              : "Failed to record playback history",
          );
        });
    },
    [],
  );

  const closeListenSession = useCallback(
    (reason: "completed" | "skipped" | "paused" | "stopped") => {
      const session = listenSessionRef.current;
      if (!session) return;
      listenSessionRef.current = null;
      const pendingSeconds = session.pendingSeconds;
      const endedAt = Date.now();
      enqueueTrackingOperation(async () => {
        if (pendingSeconds > 0) {
          await addPlaybackTime(session.id, pendingSeconds);
        }
        await finishPlaybackEvent(session.id, endedAt, reason);
      });
    },
    [enqueueTrackingOperation],
  );

  const trackListenProgress = useCallback(
    (
      track: AudioTrack | null,
      status: Pick<
        AudioStatus,
        "playing" | "isLoaded" | "isBuffering" | "currentTime" | "didJustFinish"
      >,
    ) => {
      if (status.isBuffering) return;
      const shouldTrack =
        status.playing &&
        status.isLoaded &&
        !status.didJustFinish &&
        track !== null &&
        isMusicTrack(track);
      const activeSession = listenSessionRef.current;
      if (
        activeSession &&
        (!shouldTrack || activeSession.track.uri !== track?.uri)
      ) {
        closeListenSession(
          status.didJustFinish
            ? "completed"
            : status.playing
              ? "skipped"
              : "paused",
        );
      }

      if (shouldTrack && track) {
        const session = listenSessionRef.current;
        if (!session) {
          const id = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
          listenSessionRef.current = {
            id,
            track,
            lastPosition: status.currentTime,
            pendingSeconds: 0,
          };
          enqueueTrackingOperation(() =>
            createPlaybackEvent(id, track, Date.now()),
          );
        } else if (session.track.uri === track.uri) {
          const delta = status.currentTime - session.lastPosition;
          session.lastPosition = status.currentTime;
          if (delta > 0 && delta <= 2.5) {
            session.pendingSeconds += delta;
          }
          if (session.pendingSeconds >= 15) {
            const pendingSeconds = session.pendingSeconds;
            session.pendingSeconds = 0;
            enqueueTrackingOperation(() =>
              addPlaybackTime(session.id, pendingSeconds),
            );
          }
        }
      }

      if (status.didJustFinish && listenSessionRef.current) {
        closeListenSession("completed");
      }
    },
    [closeListenSession, enqueueTrackingOperation],
  );
  const closeForTrackChange = useCallback(
    (uri: string, reason: Parameters<typeof closeListenSession>[0]) => {
      if (listenSessionRef.current?.track.uri !== uri)
        closeListenSession(reason);
    },
    [closeListenSession],
  );

  return {
    historyError,
    closeForTrackChange,
    closeListenSession,
    trackListenProgress,
  };
}
