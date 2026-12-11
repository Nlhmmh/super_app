import type { AiConversation } from "@/utils/ai-assistant/types";
import { getAiDatabase } from "./aiDatabase";

type ConversationRow = {
  id: string;
  title: string;
  summary: string;
  is_pinned: number;
  created_at: number;
  updated_at: number;
};

function mapConversation(row: ConversationRow): AiConversation {
  return {
    id: row.id,
    title: row.title,
    summary: row.summary,
    isPinned: row.is_pinned === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function createConversation(
  conversation: AiConversation,
): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `INSERT INTO conversations
      (id, title, summary, is_pinned, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    conversation.id,
    conversation.title,
    conversation.summary,
    conversation.isPinned ? 1 : 0,
    conversation.createdAt,
    conversation.updatedAt,
  );
}

export async function listConversations(): Promise<AiConversation[]> {
  const database = await getAiDatabase();
  const rows = await database.getAllAsync<ConversationRow>(
    `SELECT id, title, summary, is_pinned, created_at, updated_at
     FROM conversations
     ORDER BY is_pinned DESC, updated_at DESC`,
  );
  return rows.map(mapConversation);
}

export async function getConversation(
  id: string,
): Promise<AiConversation | null> {
  const database = await getAiDatabase();
  const row = await database.getFirstAsync<ConversationRow>(
    `SELECT id, title, summary, is_pinned, created_at, updated_at
     FROM conversations WHERE id = ?`,
    id,
  );
  return row ? mapConversation(row) : null;
}

export async function updateConversation(
  conversation: AiConversation,
): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync(
    `UPDATE conversations
     SET title = ?, summary = ?, is_pinned = ?, updated_at = ?
     WHERE id = ?`,
    conversation.title,
    conversation.summary,
    conversation.isPinned ? 1 : 0,
    conversation.updatedAt,
    conversation.id,
  );
}

export async function deleteConversation(id: string): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync("DELETE FROM conversations WHERE id = ?", id);
}

export async function clearConversations(): Promise<void> {
  const database = await getAiDatabase();
  await database.runAsync("DELETE FROM conversations");
}
