import type { AiToolExecution } from "@/utils/ai-assistant/types";
import { getAiDatabase } from "./aiDatabase";

type ToolExecutionRow = {
  id: string;
  message_id: string;
  tool_name: string;
  arguments_json: string;
  result_json: string | null;
  status: AiToolExecution["status"];
  error: string | null;
  created_at: number;
};

function mapExecution(row: ToolExecutionRow): AiToolExecution {
  return {
    id: row.id,
    messageId: row.message_id,
    toolName: row.tool_name,
    argumentsJson: row.arguments_json,
    resultJson: row.result_json,
    status: row.status,
    error: row.error,
    createdAt: row.created_at,
  };
}

export async function appendToolExecution(
  execution: AiToolExecution,
): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `INSERT INTO tool_executions
      (id, message_id, tool_name, arguments_json, result_json, status, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    execution.id,
    execution.messageId,
    execution.toolName,
    execution.argumentsJson,
    execution.resultJson,
    execution.status,
    execution.error,
    execution.createdAt,
  );
}

export async function updateToolExecution(
  execution: AiToolExecution,
): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `UPDATE tool_executions
     SET result_json = ?, status = ?, error = ?
     WHERE id = ?`,
    execution.resultJson,
    execution.status,
    execution.error,
    execution.id,
  );
}

export async function listToolExecutions(
  messageId: string,
): Promise<AiToolExecution[]> {
  const database = await getAiDatabase();
  const rows = await database.getAllAsync<ToolExecutionRow>(
    `SELECT id, message_id, tool_name, arguments_json, result_json,
      status, error, created_at
     FROM tool_executions
     WHERE message_id = ?
     ORDER BY created_at ASC`,
    messageId,
  );
  return rows.map(mapExecution);
}
