import {
  isAiGenerationTerminationReason,
  type AiStoredMessage,
} from "@/utils/ai-assistant/types";
import { getAiDatabase } from "./aiDatabase";

type MessageRow = {
  id: string;
  conversation_id: string;
  model_id: string | null;
  role: "user" | "assistant";
  content: string;
  token_count: number;
  status: AiStoredMessage["status"];
  error: string | null;
  created_at: number;
};

function mapMessage(row: MessageRow): AiStoredMessage {
  const terminationReason = isAiGenerationTerminationReason(row.error) ? row.error : null;
  return {
    id: row.id,
    conversationId: row.conversation_id,
    modelId: row.model_id,
    role: row.role,
    content: row.content,
    tokenCount: row.token_count,
    status: row.status,
    error: terminationReason ? null : row.error,
    terminationReason,
    createdAt: row.created_at,
  };
}

export async function appendMessage(
  message: AiStoredMessage,
): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `INSERT INTO messages
      (id, conversation_id, model_id, role, content, token_count, status, error, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    message.id,
    message.conversationId,
    message.modelId,
    message.role,
    message.content,
    message.tokenCount,
    message.status,
    message.error ?? message.terminationReason ?? null,
    message.createdAt,
  );
  await database.runAsync(
    "UPDATE conversations SET updated_at = ? WHERE id = ?",
    message.createdAt,
    message.conversationId,
  );
}

export async function listMessages(
  conversationId: string,
): Promise<AiStoredMessage[]> {
  const database = await getAiDatabase();
  const rows = await database.getAllAsync<MessageRow>(
    `SELECT id, conversation_id, model_id, role, content, token_count,
      status, error, created_at
     FROM messages
     WHERE conversation_id = ?
     ORDER BY created_at ASC`,
    conversationId,
  );
  return rows.map(mapMessage);
}

export async function updateMessage(
  message: AiStoredMessage,
): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `UPDATE messages
     SET content = ?, token_count = ?, status = ?, error = ?
     WHERE id = ?`,
    message.content,
    message.tokenCount,
    message.status,
    message.error ?? message.terminationReason ?? null,
    message.id,
  );
}

export async function deleteMessage(id: string): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync("DELETE FROM messages WHERE id = ?", id);
}
