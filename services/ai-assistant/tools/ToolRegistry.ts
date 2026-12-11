import { calculateBmi } from "../../../utils/health-lifestyle/healthCalculations.ts";
import {
  gregorianToMyanmar,
  toDateKey,
} from "../../../utils/myanmarCalendar.ts";
import { getUpcomingHolidays } from "../../../utils/myanmarHolidays.ts";
import { FEATURE_MAP } from "../../../features/featureRegistry.ts";

export type ToolArgumentSchema = {
  type: "object";
  properties: Record<
    string,
    {
      type: "string" | "number" | "integer";
      description: string;
      minimum?: number;
      maximum?: number;
    }
  >;
  required: readonly string[];
};

export type ToolDefinition = {
  name: string;
  description: string;
  inputSchema: ToolArgumentSchema;
  requiresConfirmation: boolean;
  execute: (argumentsJson: Record<string, unknown>) => Promise<unknown>;
};

function requireString(
  argumentsJson: Record<string, unknown>,
  name: string,
): string {
  const value = argumentsJson[name];
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Tool argument "${name}" must be a non-empty string.`);
  }
  return value;
}

function requireNumber(
  argumentsJson: Record<string, unknown>,
  name: string,
  minimum?: number,
  maximum?: number,
): number {
  const value = argumentsJson[name];
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    (minimum !== undefined && value < minimum) ||
    (maximum !== undefined && value > maximum)
  ) {
    throw new Error(`Tool argument "${name}" is out of range.`);
  }
  return value;
}

function parseDate(value: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) throw new Error("Date must use YYYY-MM-DD.");
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    12,
  );
  if (toDateKey(date) !== value) {
    throw new Error("Date is invalid.");
  }
  return date;
}

const tools: ToolDefinition[] = [
  {
    name: "getMyanmarDate",
    description: "Get the Myanmar calendar date for a Gregorian date.",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Gregorian date in YYYY-MM-DD format.",
        },
      },
      required: ["date"],
    },
    requiresConfirmation: false,
    execute: async (argumentsJson) => {
      const date = parseDate(requireString(argumentsJson, "date"));
      const result = gregorianToMyanmar(date);
      return {
        gregorian: result.gregorianKey,
        month: result.monthEn,
        monthMyanmar: result.monthMy,
        moonPhase: result.moonPhase,
        fortnightDay: result.fortnightDay,
        weekday: result.weekdayEn,
        eraYear: result.eraYear,
      };
    },
  },
  {
    name: "getMyanmarHolidays",
    description: "Get upcoming Myanmar holidays from a local calendar.",
    inputSchema: {
      type: "object",
      properties: {
        date: {
          type: "string",
          description: "Start date in YYYY-MM-DD format.",
        },
        count: {
          type: "integer",
          description: "Number of upcoming holidays.",
          minimum: 1,
          maximum: 20,
        },
      },
      required: ["date", "count"],
    },
    requiresConfirmation: false,
    execute: async (argumentsJson) => {
      const date = parseDate(requireString(argumentsJson, "date"));
      const count = requireNumber(argumentsJson, "count", 1, 20);
      const holidays = await getUpcomingHolidays(date, count);
      return holidays.map((holiday) => ({
        date: holiday.date,
        name: holiday.nameEn,
        nameMyanmar: holiday.nameMy,
        type: holiday.type,
        status: holiday.status,
      }));
    },
  },
  {
    name: "calculateBMI",
    description: "Calculate an adult BMI estimate from weight and height.",
    inputSchema: {
      type: "object",
      properties: {
        weightKg: {
          type: "number",
          description: "Weight in kilograms.",
          minimum: 1,
          maximum: 500,
        },
        heightCm: {
          type: "number",
          description: "Height in centimeters.",
          minimum: 50,
          maximum: 300,
        },
      },
      required: ["weightKg", "heightCm"],
    },
    requiresConfirmation: false,
    execute: async (argumentsJson) => {
      const weightKg = requireNumber(argumentsJson, "weightKg", 1, 500);
      const heightCm = requireNumber(argumentsJson, "heightCm", 50, 300);
      return calculateBmi(weightKg, heightCm);
    },
  },
  {
    name: "openFeature",
    description: "Return a registered Super App feature route for user navigation.",
    inputSchema: {
      type: "object",
      properties: {
        featureId: {
          type: "string",
          description: "Registered feature ID.",
        },
      },
      required: ["featureId"],
    },
    requiresConfirmation: true,
    execute: async (argumentsJson) => {
      const featureId = requireString(argumentsJson, "featureId");
      const feature = FEATURE_MAP.get(featureId);
      if (!feature) throw new Error("Unknown feature.");
      return { featureId, route: feature.route };
    },
  },
];

export const AI_TOOL_REGISTRY = new Map(
  tools.map((tool) => [tool.name, tool]),
);

export function getTool(name: string): ToolDefinition | undefined {
  return AI_TOOL_REGISTRY.get(name);
}
