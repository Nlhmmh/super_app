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

test("recognizes Markdown reasoning and final answer headings", () => {
  for (const [thinkingHeader, answerHeader] of [
    ["Thinking Process:", "**Final Answer**:"],
    ["## Thinking Process", "### Final Answer"],
    ["**Thinking Process:**", "__Answer__"],
    ["**Thinking Process**: Compare the options.", "**Final Answer:** Pick the second."],
  ]) {
    const raw = thinkingHeader.includes("Compare")
      ? thinkingHeader + "\n" + answerHeader
      : thinkingHeader + "\nCompare the options.\n\n" + answerHeader + "\nPick the second.";
    const parsed = parseReasoningContent(raw, { streaming: false });
    assert.equal(parsed.reasoning, "Compare the options.");
    assert.equal(parsed.answer, "Pick the second.");
    assert.equal(parsed.isReasoningOpen, false);
  }
});

test("ignores a final answer heading inside a fenced reasoning example", () => {
  const example = ["~~~md", "## Final Answer", "Example", "~~~"].join("\n");
  const parsed = parseReasoningContent(
    "## Thinking Process\n" + example + "\n## Final Answer\nUse this answer.",
  );
  assert.equal(parsed.reasoning, example);
  assert.equal(parsed.answer, "Use this answer.");
});

test("keeps a real answer that begins with a reasoning heading after a closing tag", () => {
  const answer = "## Thinking Process\nHere is how to document yours.";
  const parsed = parseReasoningContent("<think>Analyze the request.</think>" + answer);
  assert.equal(parsed.answer, answer);
  assert.equal(parsed.reasoning, "Analyze the request.");
});

test("retains literal partial tags and short answers when the model has finished", () => {
  assert.equal(parseReasoningContent("x <").answer, "x ");
  assert.equal(parseReasoningContent("x <", { streaming: false }).answer, "x <");
  assert.equal(parseReasoningContent("Thinking", { streaming: false }).answer, "Thinking");
});
