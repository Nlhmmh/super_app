import AsyncStorage from "@react-native-async-storage/async-storage";
import type { NetworkStateType } from "expo-network";

const HISTORY_KEY = "internet-speed-test-history-v1";
export const MAX_RESULTS = 100;

export type SpeedTestResult = {
  id: string;
  at: number;
  downloadMbps: number;
  uploadMbps: number | null;
  latencyMs: number;
  jitterMs: number;
  connectionType: NetworkStateType;
};

function isSpeedTestResult(value: unknown): value is SpeedTestResult {
  if (!value || typeof value !== "object") return false;
  const result = value as Partial<SpeedTestResult>;
  return (
    typeof result.id === "string" &&
    typeof result.at === "number" &&
    typeof result.downloadMbps === "number" &&
    (result.uploadMbps === null || typeof result.uploadMbps === "number") &&
    typeof result.latencyMs === "number" &&
    typeof result.jitterMs === "number" &&
    typeof result.connectionType === "string"
  );
}

export async function loadSpeedTestHistory(): Promise<SpeedTestResult[]> {
  const raw = await AsyncStorage.getItem(HISTORY_KEY);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!Array.isArray(parsed) || !parsed.every(isSpeedTestResult)) {
    throw new Error("Invalid speed-test history");
  }
  return parsed.slice(-MAX_RESULTS).reverse();
}

export async function saveSpeedTestHistory(
  results: SpeedTestResult[],
): Promise<void> {
  await AsyncStorage.setItem(
    HISTORY_KEY,
    JSON.stringify(results.slice(0, MAX_RESULTS).reverse()),
  );
}
