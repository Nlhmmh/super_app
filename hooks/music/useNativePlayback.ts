import {
  getRecordingPermissionsAsync,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlaylist,
} from "expo-audio";

const UPDATE_INTERVAL_MS = 500;

export function useNativePlayback() {
  const playlist = useAudioPlaylist({ updateInterval: UPDATE_INTERVAL_MS });
  const visualizer = useAudioPlayer(null, {
    updateInterval: UPDATE_INTERVAL_MS,
  });
  return { playlist, visualizer };
}

export function prepareNativePlayback(
  interruptionMode: "doNotMix" | "duckOthers",
) {
  return setAudioModeAsync({
    playsInSilentMode: true,
    shouldPlayInBackground: true,
    interruptionMode,
    interruptionModeAndroid: interruptionMode,
  });
}

/**
 * Reuse an already-granted recording permission instead of requesting it
 * again. Requesting again can hang the visualizer start on Android (the
 * permission activity round-trip never resolves the pending request),
 * which silently aborted every start after the first grant.
 */
export async function ensureVisualizerPermission() {
  const current = await getRecordingPermissionsAsync();
  if (current.granted) return current;
  return requestRecordingPermissionsAsync();
}
