import { getMusicDatabase } from "@/services/music/musicDatabase";

export type SmartPlaylistCriteria = {
  artist?: string;
  genre?: string;
  minDurationMinutes?: number;
  maxDurationMinutes?: number;
  addedWithinDays?: number;
  minimumPlays?: number;
};

export type SavedSmartPlaylist = {
  id: string;
  name: string;
  criteria: SmartPlaylistCriteria;
  createdAt: number;
  updatedAt: number;
};

type SmartPlaylistRow = {
  id: string;
  name: string;
  criteria_json: string;
  created_at: number;
  updated_at: number;
};

const isSmartPlaylistCriteria = (
  value: unknown,
): value is SmartPlaylistCriteria => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const criteria = value as Record<string, unknown>;
  return (
    (criteria.artist === undefined || typeof criteria.artist === "string") &&
    (criteria.genre === undefined || typeof criteria.genre === "string") &&
    (criteria.minDurationMinutes === undefined ||
      (typeof criteria.minDurationMinutes === "number" &&
        Number.isFinite(criteria.minDurationMinutes))) &&
    (criteria.maxDurationMinutes === undefined ||
      (typeof criteria.maxDurationMinutes === "number" &&
        Number.isFinite(criteria.maxDurationMinutes))) &&
    (criteria.addedWithinDays === undefined ||
      (typeof criteria.addedWithinDays === "number" &&
        Number.isFinite(criteria.addedWithinDays))) &&
    (criteria.minimumPlays === undefined ||
      (typeof criteria.minimumPlays === "number" &&
        Number.isFinite(criteria.minimumPlays)))
  );
};

const makeId = () =>
  `smart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

const mapRow = (row: SmartPlaylistRow): SavedSmartPlaylist => {
  const parsed: unknown = JSON.parse(row.criteria_json);
  if (!isSmartPlaylistCriteria(parsed)) {
    throw new Error("Saved smart playlist criteria are invalid");
  }
  return {
    id: row.id,
    name: row.name,
    criteria: parsed,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
};

export async function listSmartPlaylists(): Promise<SavedSmartPlaylist[]> {
  const database = await getMusicDatabase();
  const rows = await database.getAllAsync<SmartPlaylistRow>(
    `SELECT id, name, criteria_json, created_at, updated_at
     FROM music_smart_playlists
     ORDER BY updated_at DESC, name COLLATE NOCASE ASC`,
  );
  return rows.map(mapRow);
}

export async function saveSmartPlaylist(
  name: string,
  criteria: SmartPlaylistCriteria,
  id?: string,
): Promise<string> {
  const database = await getMusicDatabase();
  const now = Date.now();
  if (id) {
    await database.runAsync(
      "UPDATE music_smart_playlists SET name = ?, criteria_json = ?, updated_at = ? WHERE id = ?",
      name.trim(),
      JSON.stringify(criteria),
      now,
      id,
    );
    return id;
  }
  const newId = makeId();
  await database.runAsync(
    "INSERT INTO music_smart_playlists (id, name, criteria_json, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
    newId,
    name.trim(),
    JSON.stringify(criteria),
    now,
    now,
  );
  return newId;
}

export async function deleteSmartPlaylist(id: string): Promise<void> {
  const database = await getMusicDatabase();
  await database.runAsync("DELETE FROM music_smart_playlists WHERE id = ?", id);
}
