import assert from "node:assert/strict";
import test from "node:test";
import { AI_TOOL_REGISTRY } from "../services/ai-assistant/tools/ToolRegistry.ts";

test("tool registry exposes only allowlisted local tools", () => {
  assert.deepEqual(
    [...AI_TOOL_REGISTRY.keys()].sort(),
    [
      "calculateBMI",
      "getMyanmarDate",
      "getMyanmarHolidays",
      "openFeature",
    ],
  );
});

test("Myanmar date tool uses local calendar conversion", async () => {
  const tool = AI_TOOL_REGISTRY.get("getMyanmarDate")!;
  const result = await tool.execute({ date: "2026-12-11" });
  assert.equal((result as { gregorian: string }).gregorian, "2026-12-11");
  assert.equal(typeof (result as { month: string }).month, "string");
});

test("BMI tool validates arguments through the domain calculation", async () => {
  const tool = AI_TOOL_REGISTRY.get("calculateBMI")!;
  const result = await tool.execute({ weightKg: 70, heightCm: 175 });
  assert.ok((result as { bmi: number }).bmi > 22);
  await assert.rejects(
    tool.execute({ weightKg: 0, heightCm: 175 }),
    /out of range/,
  );
});
