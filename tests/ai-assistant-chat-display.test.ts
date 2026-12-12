import assert from "node:assert/strict";
import test from "node:test";
import {
  nearChatBottom,
  streamingRowId,
} from "../utils/ai-assistant/chatDisplay.ts";
import type { AiStoredMessage } from "../utils/ai-assistant/types.ts";

const reply: AiStoredMessage = {
  id: "reply",
  conversationId: "chat",
  role: "assistant",
  status: "complete",
  modelId: null,
  content: "Answer",
  error: null,
  tokenCount: 1,
  createdAt: 0,
};

test("live reply replaces one optimistic placeholder until the persisted row arrives", () => {
  const placeholder = {
    ...reply,
    id: "local-assistant-1",
    status: "streaming" as const,
    content: "",
  };
  assert.equal(streamingRowId([placeholder], "reply"), placeholder.id);
  assert.equal(streamingRowId([reply], "reply"), reply.id);
  assert.equal(streamingRowId([reply, placeholder], "reply"), reply.id);
  assert.equal(streamingRowId([placeholder], null), null);
  assert.equal(streamingRowId([reply], "other"), null);
  assert.equal(
    streamingRowId([{ ...placeholder, role: "user" }], "other"),
    null,
  );
  assert.equal(streamingRowId([], "reply"), null);
});
test("follow new text only when the reader is near the latest message", () => {
  assert.equal(nearChatBottom(300, 0, 700), true);
  assert.equal(nearChatBottom(2000, 1400, 600), true);
  assert.equal(nearChatBottom(2000, 1281, 600), true);
  assert.equal(nearChatBottom(2000, 1280, 600), false);
  assert.equal(nearChatBottom(2000, 100, 600), false);
});
