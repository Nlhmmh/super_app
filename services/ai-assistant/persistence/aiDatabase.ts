import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import { AI_SCHEMA, AI_SCHEMA_VERSION } from "./aiSchema";

let databasePromise: Promise<SQLiteDatabase> | null = null;
let schemaPromise: Promise<void> | null = null;

export async function getAiDatabase(): Promise<SQLiteDatabase> {
  databasePromise ??= openDatabaseAsync("ai-assistant.db");
  const database = await databasePromise;
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await database.execAsync(AI_SCHEMA);
      const versionRow = await database.getFirstAsync<{ user_version: number }>(
        "PRAGMA user_version",
      );
      if ((versionRow?.user_version ?? 0) < AI_SCHEMA_VERSION) {
        await database.execAsync(
          `PRAGMA user_version = ${AI_SCHEMA_VERSION}`,
        );
      }
    })().catch((error: unknown) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
  return database;
}
