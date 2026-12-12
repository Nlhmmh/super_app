import assert from "node:assert/strict";
import test from "node:test";
import { createAssistantActivity } from "../services/ai-assistant/inference/AssistantActivity.ts";
import {
  findStartupModel,
  startupTarget,
  shouldStartModel,
} from "../services/ai-assistant/models/autoLoad.ts";

const newest = {
  id: "new",
  localPath: "new.gguf",
  status: "installed",
} as const;
const saved = { id: "saved", localPath: "old.gguf", status: "ready" } as const;
const models = [newest, saved];
const visible = () => true;

test("prefers the saved model and stops checking files after the first match", async () => {
  const paths: string[] = [];
  const selected = await findStartupModel(
    models,
    "saved",
    async (path) => {
      paths.push(path);
      return true;
    },
    visible,
  );
  assert.equal(selected, saved);
  assert.deepEqual(paths, ["old.gguf"]);
});

test("uses the most recent installed file when the preference or file is missing", async () => {
  for (const id of [null, "deleted", "saved"]) {
    assert.equal(
      await findStartupModel(
        models,
        id,
        async (path) => path === "new.gguf",
        visible,
      ),
      newest,
    );
  }
  assert.equal(
    await findStartupModel(models, null, async () => false, visible),
    null,
  );
});

test("never probes failed, incomplete, or uninstalled files", async () => {
  assert.equal(
    await findStartupModel(
      [
        { ...newest, status: "failed" },
        { ...newest, status: "downloading" },
        { ...newest, status: "paused" },
        { ...saved, localPath: null },
      ],
      null,
      async () => assert.fail("unexpected file probe"),
      visible,
    ),
    null,
  );
});

test("a pending probe yields and cannot start a stale model after leaving", async () => {
  let current = true;
  let finish!: (value: boolean) => void;
  const probe = new Promise<boolean>((resolve) => {
    finish = resolve;
  });
  const pending = findStartupModel(
    models,
    null,
    () => probe,
    () => current,
  );
  current = false;
  finish(true);
  assert.equal(await pending, null);
});

test("new and saved chats get independent attempts after home or a manual unload", () => {
  const home = startupTarget("/ai-assistant", true);
  const chat = startupTarget("/ai-assistant/chat/new", true);
  const savedChat = startupTarget("/ai-assistant/chat/123", true);
  assert.equal(shouldStartModel(chat, home, true, true, false, false), true);
  assert.equal(
    shouldStartModel(savedChat, chat, true, true, false, false),
    true,
  );
  assert.equal(shouldStartModel(chat, chat, true, true, false, false), false);
  assert.equal(shouldStartModel(chat, null, true, true, false, false), true);
});

test("chat waits for metadata, reuses in-flight or active models and skips empty libraries", () => {
  const chat = startupTarget("/ai-assistant/chat/new", true);
  assert.equal(shouldStartModel(chat, null, false, true, false, false), false);
  assert.equal(shouldStartModel(chat, null, true, true, true, false), false);
  assert.equal(shouldStartModel(chat, null, true, true, false, true), false);
  assert.equal(shouldStartModel(chat, null, true, false, false, false), false);
  for (const path of [
    "/ai-assistant/models",
    "/ai-assistant/history",
    "/ai-assistant/settings",
    "/music",
  ]) {
    assert.equal(startupTarget(path, true), null);
  }
  assert.equal(startupTarget("/ai-assistant/chat/new", false), null);
});

test("a pending chat can wait for model activity without polling and cancel when it leaves", () => {
  const activity = createAssistantActivity();
  const release = activity.acquire("model");
  const visits: string[] = [];
  const cancel = activity.whenIdle(() => visits.push("old"));
  cancel();
  activity.whenIdle(() => visits.push("current"));
  assert.deepEqual(visits, []);
  release();
  release();
  assert.deepEqual(visits, ["current"]);
});
