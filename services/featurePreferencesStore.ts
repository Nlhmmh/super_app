import {
  cleanPreferences,
  createDefaultPreferences,
  PREFERENCES_KEY,
  type FeaturePreferences,
} from "../features/featurePreferences.ts";

type Storage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
};

export function createFeaturePreferencesStore(storage: Storage) {
  let pendingWrite = Promise.resolve();

  return {
    async load(): Promise<FeaturePreferences> {
      try {
        await pendingWrite;
        const stored = await storage.getItem(PREFERENCES_KEY);
        return stored
          ? cleanPreferences(JSON.parse(stored))
          : createDefaultPreferences();
      } catch (error) {
        console.error("Failed to load feature preferences:", error);
        return createDefaultPreferences();
      }
    },
    save(preferences: FeaturePreferences): Promise<void> {
      const snapshot = JSON.stringify(cleanPreferences(preferences));
      const write = pendingWrite.then(() =>
        storage.setItem(PREFERENCES_KEY, snapshot),
      );
      pendingWrite = write.catch(() => undefined);
      return write;
    },
  };
}
