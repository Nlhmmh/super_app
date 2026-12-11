import assert from "node:assert/strict";
import test from "node:test";
import { parseReasoningContent } from "../services/ai-assistant/inference/ReasoningParser.ts";

test("holds and separates a streamed plain-text thinking section", () => {
  const partial = parseReasoningContent("Thinking Pro");
  assert.equal(partial.answer, "");
  assert.equal(partial.isReasoningOpen, true);

  const parsed = parseReasoningContent(
    "Thinking Process:\n1. Analyze the request.\n\nFinal Answer:\nHere is the result.",
  );
  assert.equal(parsed.reasoning, "1. Analyze the request.");
  assert.equal(parsed.answer, "Here is the result.");
  assert.equal(parsed.isReasoningOpen, false);
});

test("keeps an unlabeled final section out of the visible answer", () => {
  const parsed = parseReasoningContent(
    "Thinking Process:\n1. Analyze the request.\n2. Consider the options.",
  );
  assert.equal(parsed.answer, "");
  assert.equal(parsed.reasoning, "1. Analyze the request.\n2. Consider the options.");
  assert.equal(parsed.isReasoningOpen, true);
});

test("does not reclassify ordinary prose or change tagged reasoning", () => {
  assert.equal(
    parseReasoningContent("Thinking through this carefully, the answer is 42.").answer,
    "Thinking through this carefully, the answer is 42.",
  );
  assert.deepEqual(
    parseReasoningContent("<think>Check the sum.</think>42"),
    {
      answer: "42",
      reasoning: "Check the sum.",
      hasReasoning: true,
      isReasoningOpen: false,
    },
  );
});
