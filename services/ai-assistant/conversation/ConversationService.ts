import type {
  AiConversation,
  AiStoredMessage,
} from "@/utils/ai-assistant/types";
import {
  createConversation,
  deleteConversation,
  listConversations,
  updateConversation,
} from "../persistence/ConversationRepository";
import {
  appendMessage,
  deleteMessage,
  listMessages,
  updateMessage,
} from "../persistence/MessageRepository";

function createId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function deriveTitle(content: string): string {
  const normalized = content.trim().replace(/\s+/g, " ");
  return normalized.length > 48
    ? `${normalized.slice(0, 45).trim()}...`
    : normalized || "New conversation";
}

export async function startConversation(
  firstMessage?: string,
): Promise<AiConversation> {
  const now = Date.now();
  const conversation: AiConversation = {
    id: createId("conversation"),
    title: firstMessage ? deriveTitle(firstMessage) : "New conversation",
    summary: "",
    isPinned: false,
    createdAt: now,
    updatedAt: now,
  };
  await createConversation(conversation);
  return conversation;
}

export async function getConversations(): Promise<AiConversation[]> {
  return listConversations();
}

export async function renameConversation(
  conversation: AiConversation,
  title: string,
): Promise<AiConversation> {
  const updated = {
    ...conversation,
    title: title.trim() || conversation.title,
    updatedAt: Date.now(),
  };
  await updateConversation(updated);
  return updated;
}

export async function pinConversation(
  conversation: AiConversation,
  isPinned: boolean,
): Promise<AiConversation> {
  const updated = {
    ...conversation,
    isPinned,
    updatedAt: Date.now(),
  };
  await updateConversation(updated);
  return updated;
}

export async function removeConversation(id: string): Promise<void> {
  await deleteConversation(id);
}

export async function getConversationMessages(
  conversationId: string,
): Promise<AiStoredMessage[]> {
  return listMessages(conversationId);
}

export async function saveMessage(
  message: AiStoredMessage,
): Promise<void> {
  await appendMessage(message);
}

export async function saveMessageUpdate(
  message: AiStoredMessage,
): Promise<void> {
  await updateMessage(message);
}

export async function removeMessage(id: string): Promise<void> {
  await deleteMessage(id);
}

export function createMessage(
  conversationId: string,
  role: "user" | "assistant",
  content: string,
  status: AiStoredMessage["status"],
  modelId: string | null = null,
): AiStoredMessage {
  return {
    id: createId("message"),
    conversationId,
    modelId,
    role,
    content,
    tokenCount: 0,
    status,
    error: null,
    terminationReason: null,
    createdAt: Date.now(),
  };
}
