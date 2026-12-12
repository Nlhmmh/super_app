import assert from "node:assert/strict";
import test from "node:test";
import { findStartupModel } from "../services/ai-assistant/models/autoLoad.ts";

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
