import { isInstalledModel } from "../../services/ai-assistant/models/autoLoad.ts";
import type { AiInferenceStatus, AiModelRecord } from "./types";

export function getAssistantHomeAction(
  ready: boolean,
  status: AiInferenceStatus,
  hasActiveModel: boolean,
  models: readonly Pick<AiModelRecord, "localPath" | "status">[],
) {
  if (!ready || status === "loading" || status === "unloading") return "wait";
  if (hasActiveModel) return "chat";
  return models.some(isInstalledModel) ? "select" : "install";
}
