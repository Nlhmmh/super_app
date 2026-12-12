import assert from "node:assert/strict";
import test from "node:test";
import { resetSettings } from "../services/resetSettings.ts";

test("settings reset reports a storage failure and continues with the remaining sections", async () => {
  const visited: string[] = [];
  const writeError = new Error("Storage unavailable");
  const failures = await resetSettings([
    {
      id: "profile",
      async clear() {
        visited.push("profile");
      },
    },
    {
      id: "language",
      async clear() {
        visited.push("language");
        throw writeError;
      },
    },
    {
      id: "theme",
      async clear() {
        visited.push("theme");
      },
    },
  ]);
  assert.deepEqual(visited, ["profile", "language", "theme"]);
  assert.deepEqual(failures, [{ id: "language", cause: writeError }]);
});
