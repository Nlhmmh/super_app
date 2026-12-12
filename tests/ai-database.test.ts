import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
import { AI_SCHEMA } from "../services/ai-assistant/persistence/aiSchema.ts";

test("AI assistant schema creates all persistence tables", () => {
  const database = new DatabaseSync(":memory:");
  database.exec(AI_SCHEMA);
  const rows = database
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )
    .all() as { name: string }[];
  assert.deepEqual(
    rows.map((row) => row.name),
    ["ai_models", "conversations", "messages", "tool_executions"],
  );
  database.close();
});
