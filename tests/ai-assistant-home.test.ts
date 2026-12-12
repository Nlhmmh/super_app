import assert from "node:assert/strict";
import test from "node:test";
import { getAssistantHomeAction } from "../utils/ai-assistant/home.ts";

test("assistant home chooses setup only for usable local models", () => {
  assert.equal(getAssistantHomeAction(true, "idle", false, []), "install");
  assert.equal(
    getAssistantHomeAction(true, "error", false, [
      { status: "failed", localPath: "partial" },
      { status: "installed", localPath: null },
    ]),
    "install",
  );
  for (const status of ["installed", "ready"] as const) {
    assert.equal(
      getAssistantHomeAction(true, "idle", false, [
        { status, localPath: "local.gguf" },
      ]),
      "select",
    );
  }
});

test("assistant home waits during transitions and keeps active chat navigation", () => {
  assert.equal(getAssistantHomeAction(false, "idle", false, []), "wait");
  for (const status of ["loading", "unloading"] as const) {
    assert.equal(getAssistantHomeAction(true, status, true, []), "wait");
  }
  for (const status of ["ready", "generating", "error"] as const) {
    assert.equal(getAssistantHomeAction(true, status, true, []), "chat");
  }
});
