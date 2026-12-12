import { retryableInitialization } from "@/services/retryableInitialization";
import { openDatabaseAsync } from "expo-sqlite";
import { AI_SCHEMA, AI_SCHEMA_VERSION } from "./aiSchema";

const openDatabase = retryableInitialization(() =>
  openDatabaseAsync("ai-assistant.db"),
);

export const getAiDatabase = retryableInitialization(async () => {
  const database = await openDatabase();
  await database.execAsync(AI_SCHEMA);
  const versionRow = await database.getFirstAsync<{ user_version: number }>(
    "PRAGMA user_version",
  );
  if ((versionRow?.user_version ?? 0) < AI_SCHEMA_VERSION) {
    await database.execAsync(`PRAGMA user_version = ${AI_SCHEMA_VERSION}`);
  }
  return database;
});
