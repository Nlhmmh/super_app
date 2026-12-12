import { stopAndWaitForReply } from "../services/ai-assistant/inference/stopAndWaitForReply.ts";
import assert from "node:assert/strict";
import test from "node:test";

import { createAssistantReplyPersistence } from "../services/ai-assistant/conversation/AssistantReplyPersistence.ts";
import { applySavedAssistantMessage } from "../services/ai-assistant/conversation/ChatMessageSnapshot.ts";
import { createAssistantActivity } from "../services/ai-assistant/inference/AssistantActivity.ts";
import type { AiStoredMessage } from "../utils/ai-assistant/types.ts";

test("generation preparation reserves the model until the response is fully saved", () => {
  const activity = createAssistantActivity();
  const finishGeneration = activity.acquire("generation");
  assert.throws(() => activity.acquire("model"), /Stop the current response/);
  assert.throws(
    () => activity.acquire("generation"),
    /Wait for the current response/,
  );
  finishGeneration();

  const finishSwitch = activity.acquire("model");
  finishGeneration();
  assert.throws(() => activity.acquire("generation"), /Another model/);
  finishSwitch();
  assert.equal(activity.isBusy(), false);
});

test("the reopened chat uses the complete saved answer even when an older draft write is pending", async () => {
  const draft: AiStoredMessage = {
    id: "reply",
    conversationId: "conversation",
    modelId: null,
    role: "assistant",
    content: "The first sentence.",
    tokenCount: 5,
    status: "streaming",
    error: null,
    createdAt: 0,
  };
  const final: AiStoredMessage = {
    ...draft,
    content: "The first sentence. The last sentence.",
    tokenCount: 10,
    status: "complete",
  };
  let unblockDraft: () => void = () => {};
  const draftWrite = new Promise<void>((resolve) => {
    unblockDraft = resolve;
  });
  let stored: AiStoredMessage = draft;
  let published: AiStoredMessage | null = null;
  const persistence = createAssistantReplyPersistence({
    initialContent: "",
    async saveMessage(message) {
      if (message.status === "streaming") await draftWrite;
      stored = message;
    },
    onFinalSaved(message) {
      published = message;
    },
  });
  void persistence.write(draft);
  void persistence.write(final, true);
  assert.equal(published, null);
  unblockDraft();
  await persistence.flush();
  assert.deepEqual(stored, final);
  assert.deepEqual(
    applySavedAssistantMessage([draft], draft.conversationId, published),
    [final],
  );
});

test("stopping waits for the saved reply before the model can switch", async () => {
  const activity = createAssistantActivity();
  const release = activity.acquire("generation");
  let saveReply: () => void = () => {};
  const saved = new Promise<void>((resolve) => {
    saveReply = resolve;
  }).then(release);

  let stopped = false;
  const switchModel = stopAndWaitForReply(async () => {
    stopped = true;
  }, saved).then(() => activity.acquire("model"));
  await Promise.resolve();
  assert.equal(stopped, true);
  assert.throws(() => activity.acquire("model"), /Stop the current response/);
  saveReply();
  const finishSwitch = await switchModel;
  finishSwitch();
  assert.equal(activity.isBusy(), false);
});
