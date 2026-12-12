import type { AiInferenceStatus, AiModelRecord } from "./types";

export function getAssistantHomeAction(
  ready: boolean,
  status: AiInferenceStatus,
  hasActiveModel: boolean,
  models: readonly Pick<AiModelRecord, "localPath" | "status">[],
) {
  if (!ready || status === "loading" || status === "unloading") return "wait";
  if (hasActiveModel) return "chat";
  return models.some(
    (model) =>
      model.localPath &&
      (model.status === "installed" || model.status === "ready"),
  )
    ? "select"
    : "install";
}
