import { openDatabaseAsync, type SQLiteDatabase } from "expo-sqlite";
import type {
  BmiHistoryEntry,
  CalorieHistoryEntry,
} from "@/utils/health-lifestyle/healthTypes";

let databasePromise: Promise<SQLiteDatabase> | null = null;
let schemaPromise: Promise<void> | null = null;

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS bmi_calculations (
    id TEXT PRIMARY KEY NOT NULL,
    calculated_at INTEGER NOT NULL,
    age INTEGER NOT NULL,
    optional_sex TEXT NOT NULL,
    height_cm REAL NOT NULL,
    weight_kg REAL NOT NULL,
    bmi REAL NOT NULL,
    classification TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS bmi_calculations_date
    ON bmi_calculations(calculated_at DESC);
  CREATE TABLE IF NOT EXISTS calorie_calculations (
    id TEXT PRIMARY KEY NOT NULL,
    calculated_at INTEGER NOT NULL,
    age INTEGER NOT NULL,
    formula_sex TEXT NOT NULL,
    height_cm REAL NOT NULL,
    weight_kg REAL NOT NULL,
    activity_level TEXT NOT NULL,
    goal TEXT NOT NULL,
    adjustment_kcal REAL NOT NULL,
    pregnant_or_breastfeeding INTEGER NOT NULL,
    bmr REAL NOT NULL,
    tdee REAL NOT NULL,
    target_kcal REAL,
    suppression_reason TEXT,
    macro_preset TEXT NOT NULL,
    macro_percentages TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS calorie_calculations_date
    ON calorie_calculations(calculated_at DESC);
`;

export async function getHealthDatabase(): Promise<SQLiteDatabase> {
  databasePromise ??= openDatabaseAsync("health-lifestyle.db");
  const database = await databasePromise;
  if (!schemaPromise) {
    schemaPromise = database.execAsync(SCHEMA).catch((error: unknown) => {
      schemaPromise = null;
      throw error;
    });
  }
  await schemaPromise;
  return database;
}

export async function saveBmiHistory(
  entry: BmiHistoryEntry,
): Promise<void> {
  const database = await getHealthDatabase();
  await database.runAsync(
    `INSERT INTO bmi_calculations
      (id, calculated_at, age, optional_sex, height_cm, weight_kg, bmi, classification)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.id,
    entry.calculatedAt,
    entry.age,
    entry.optionalSex,
    entry.heightCm,
    entry.weightKg,
    entry.bmi,
    entry.classification,
  );
}

export async function listBmiHistory(): Promise<BmiHistoryEntry[]> {
  const database = await getHealthDatabase();
  const rows = await database.getAllAsync<
    Omit<BmiHistoryEntry, "calculatedAt" | "optionalSex" | "heightCm" | "weightKg"> & {
      calculated_at: number;
      optional_sex: BmiHistoryEntry["optionalSex"];
      height_cm: number;
      weight_kg: number;
    }
  >(
    `SELECT id, calculated_at, age, optional_sex, height_cm, weight_kg, bmi, classification
     FROM bmi_calculations ORDER BY calculated_at DESC`,
  );
  return rows.map((row) => ({
    id: row.id,
    calculatedAt: row.calculated_at,
    age: row.age,
    optionalSex: row.optional_sex,
    heightCm: row.height_cm,
    weightKg: row.weight_kg,
    bmi: row.bmi,
    classification: row.classification,
  }));
}

export async function deleteBmiHistoryEntry(id: string): Promise<void> {
  const database = await getHealthDatabase();
  await database.runAsync("DELETE FROM bmi_calculations WHERE id = ?", id);
}

export async function saveCalorieHistory(
  entry: CalorieHistoryEntry,
): Promise<void> {
  const database = await getHealthDatabase();
  await database.runAsync(
    `INSERT INTO calorie_calculations
      (id, calculated_at, age, formula_sex, height_cm, weight_kg,
       activity_level, goal, adjustment_kcal, pregnant_or_breastfeeding,
       bmr, tdee, target_kcal, suppression_reason, macro_preset, macro_percentages)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    entry.id,
    entry.calculatedAt,
    entry.age,
    entry.formulaSex,
    entry.heightCm,
    entry.weightKg,
    entry.activityLevel,
    entry.goal,
    entry.adjustmentKcal,
    entry.pregnantOrBreastfeeding ? 1 : 0,
    entry.bmr,
    entry.tdee,
    entry.targetKcal,
    entry.suppressionReason,
    entry.macroPreset,
    JSON.stringify(entry.macroPercentages),
  );
}

type CalorieHistoryRow = Omit<
  CalorieHistoryEntry,
  | "calculatedAt"
  | "formulaSex"
  | "heightCm"
  | "weightKg"
  | "activityLevel"
  | "adjustmentKcal"
  | "pregnantOrBreastfeeding"
  | "targetKcal"
  | "suppressionReason"
  | "macroPreset"
  | "macroPercentages"
> & {
  calculated_at: number;
  formula_sex: CalorieHistoryEntry["formulaSex"];
  height_cm: number;
  weight_kg: number;
  activity_level: CalorieHistoryEntry["activityLevel"];
  adjustment_kcal: number;
  pregnant_or_breastfeeding: number;
  target_kcal: number | null;
  suppression_reason: CalorieHistoryEntry["suppressionReason"];
  macro_preset: CalorieHistoryEntry["macroPreset"];
  macro_percentages: string;
};

function mapCalorieHistoryRow(row: CalorieHistoryRow): CalorieHistoryEntry {
  return {
    id: row.id,
    calculatedAt: row.calculated_at,
    age: row.age,
    formulaSex: row.formula_sex,
    heightCm: row.height_cm,
    weightKg: row.weight_kg,
    activityLevel: row.activity_level,
    goal: row.goal,
    adjustmentKcal: row.adjustment_kcal,
    pregnantOrBreastfeeding: row.pregnant_or_breastfeeding === 1,
    bmr: row.bmr,
    tdee: row.tdee,
    targetKcal: row.target_kcal,
    suppressionReason: row.suppression_reason,
    macroPreset: row.macro_preset,
    macroPercentages: JSON.parse(row.macro_percentages),
  };
}

export async function listCalorieHistory(): Promise<CalorieHistoryEntry[]> {
  const database = await getHealthDatabase();
  const rows = await database.getAllAsync<CalorieHistoryRow>(
    `SELECT id, calculated_at, age, formula_sex, height_cm, weight_kg,
      activity_level, goal, adjustment_kcal, pregnant_or_breastfeeding,
      bmr, tdee, target_kcal, suppression_reason, macro_preset, macro_percentages
     FROM calorie_calculations ORDER BY calculated_at DESC`,
  );
  return rows.map(mapCalorieHistoryRow);
}

export async function getCalorieHistoryEntry(
  id: string,
): Promise<CalorieHistoryEntry | null> {
  const database = await getHealthDatabase();
  const row = await database.getFirstAsync<CalorieHistoryRow>(
    `SELECT id, calculated_at, age, formula_sex, height_cm, weight_kg,
      activity_level, goal, adjustment_kcal, pregnant_or_breastfeeding,
      bmr, tdee, target_kcal, suppression_reason, macro_preset, macro_percentages
     FROM calorie_calculations WHERE id = ?`,
    id,
  );
  return row ? mapCalorieHistoryRow(row) : null;
}

export async function deleteCalorieHistoryEntry(id: string): Promise<void> {
  const database = await getHealthDatabase();
  await database.runAsync(
    "DELETE FROM calorie_calculations WHERE id = ?",
    id,
  );
}

export async function clearHealthHistory(): Promise<void> {
  const database = await getHealthDatabase();
  await database.withTransactionAsync(async () => {
    await database.runAsync("DELETE FROM bmi_calculations");
    await database.runAsync("DELETE FROM calorie_calculations");
  });
}
