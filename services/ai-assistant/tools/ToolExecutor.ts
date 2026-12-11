import type { AiToolExecution } from "@/utils/ai-assistant/types";
import {
  appendToolExecution,
  updateToolExecution,
} from "../persistence/ToolExecutionRepository";
import { getTool } from "./ToolRegistry";

export type ToolCall = {
  name: string;
  argumentsJson: string;
};

export type ToolExecutionResult = {
  toolName: string;
  result: unknown;
};

function createId(): string {
  return `tool-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseArguments(argumentsJson: string): Record<string, unknown> {
  const parsed = JSON.parse(argumentsJson) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Tool arguments must be a JSON object.");
  }
  return parsed as Record<string, unknown>;
}

export async function executeToolCall(
  messageId: string,
  call: ToolCall,
): Promise<ToolExecutionResult> {
  const tool = getTool(call.name);
  if (!tool) throw new Error(`Tool "${call.name}" is not allowed.`);
  if (tool.requiresConfirmation) {
    throw new Error(`Tool "${call.name}" requires user confirmation.`);
  }

  const execution: AiToolExecution = {
    id: createId(),
    messageId,
    toolName: call.name,
    argumentsJson: call.argumentsJson,
    resultJson: null,
    status: "pending",
    error: null,
    createdAt: Date.now(),
  };
  await appendToolExecution(execution);

  try {
    const result = await tool.execute(parseArguments(call.argumentsJson));
    await updateToolExecution({
      ...execution,
      resultJson: JSON.stringify(result),
      status: "complete",
    });
    return { toolName: call.name, result };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Tool execution failed.";
    await updateToolExecution({
      ...execution,
      status: "failed",
      error: message,
    });
    throw error;
  }
}

export async function executeToolCalls(
  messageId: string,
  calls: readonly ToolCall[],
  limit = 3,
): Promise<ToolExecutionResult[]> {
  if (calls.length > limit) {
    throw new Error(`Tool execution is limited to ${limit} calls.`);
  }
  const results: ToolExecutionResult[] = [];
  for (const call of calls) {
    results.push(await executeToolCall(messageId, call));
  }
  return results;
}
