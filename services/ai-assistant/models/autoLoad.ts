import type { AiModelRecord } from "../../../utils/ai-assistant/types";

type Candidate = Pick<AiModelRecord, "id" | "localPath" | "status">;

export function isInstalledModel(
  model: Pick<Candidate, "status" | "localPath">,
) {
  return (
    !!model.localPath &&
    (model.status === "installed" || model.status === "ready")
  );
}

// ModelRepository returns the most recently updated records first.
export async function findStartupModel<T extends Candidate>(
  models: readonly T[],
  preferredId: string | null,
  exists: (path: string) => Promise<boolean>,
  isCurrent: () => boolean,
): Promise<T | null> {
  const preferred = models.find((model) => model.id === preferredId);
  const ordered = preferred
    ? [preferred, ...models.filter((model) => model !== preferred)]
    : models;
  for (const model of ordered) {
    if (!isCurrent()) return null;
    if (!model.localPath || !isInstalledModel(model)) continue;
    if (await exists(model.localPath)) return isCurrent() ? model : null;
  }
  return null;
}

// Use the concrete chat path so switching conversations counts as a new visit.
export function startupTarget(pathname: string, foreground: boolean) {
  if (!foreground) return null;
  if (pathname === "/ai-assistant" || pathname === "/ai-assistant/")
    return "home";
  return pathname.startsWith("/ai-assistant/chat/") ? pathname : null;
}

export function shouldStartModel(
  target: string | null,
  attempted: string | null,
  ready: boolean,
  hasInstalled: boolean,
  hasActive: boolean,
  loading: boolean,
) {
  return (
    !!target &&
    target !== attempted &&
    ready &&
    hasInstalled &&
    !hasActive &&
    !loading
  );
}
