import {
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

export { requestRecordingPermissionsAsync as requestVisualizerPermission };
