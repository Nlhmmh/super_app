export const AI_SCHEMA_VERSION = 1;

export const AI_SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    summary TEXT NOT NULL DEFAULT '',
    is_pinned INTEGER NOT NULL DEFAULT 0 CHECK (is_pinned IN (0, 1)),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS conversations_updated
    ON conversations(updated_at DESC);
  CREATE INDEX IF NOT EXISTS conversations_pinned
    ON conversations(is_pinned DESC, updated_at DESC);

  CREATE TABLE IF NOT EXISTS ai_models (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    local_path TEXT,
    quantization TEXT NOT NULL,
    file_size INTEGER NOT NULL DEFAULT 0,
    checksum_sha256 TEXT,
    status TEXT NOT NULL,
    error TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS ai_models_status
    ON ai_models(status, updated_at DESC);

  CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY NOT NULL,
    conversation_id TEXT NOT NULL,
    model_id TEXT,
    role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
    content TEXT NOT NULL,
    token_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL,
    error TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (conversation_id)
      REFERENCES conversations(id) ON DELETE CASCADE,
    FOREIGN KEY (model_id)
      REFERENCES ai_models(id) ON DELETE SET NULL
  );
  CREATE INDEX IF NOT EXISTS messages_conversation
    ON messages(conversation_id, created_at ASC);
  CREATE INDEX IF NOT EXISTS messages_model
    ON messages(model_id);

  CREATE TABLE IF NOT EXISTS tool_executions (
    id TEXT PRIMARY KEY NOT NULL,
    message_id TEXT NOT NULL,
    tool_name TEXT NOT NULL,
    arguments_json TEXT NOT NULL,
    result_json TEXT,
    status TEXT NOT NULL,
    error TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (message_id)
      REFERENCES messages(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS tool_executions_message
    ON tool_executions(message_id, created_at ASC);
`;
