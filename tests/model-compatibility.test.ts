import assert from "node:assert/strict";
import test from "node:test";
import {
  getModelCompatibility,
  hasInsufficientModelStorage,
} from "../services/ai-assistant/models/modelCompatibility.ts";

test("model compatibility distinguishes low disk space from missing device data", () => {
  const model = { fileSize: 100, recommendedMemoryMb: 100 };
  const memory = 150 * 1024 ** 2;
  assert.equal(
    getModelCompatibility(model, null, 99, ["arm64-v8a"]),
    "incompatible",
  );
  assert.equal(
    getModelCompatibility(model, null, 100, ["arm64-v8a"]),
    "unknown",
  );
  assert.equal(
    getModelCompatibility(model, memory, -1, ["arm64-v8a"]),
    "unknown",
  );
  assert.equal(
    getModelCompatibility(model, memory, 100, ["x86"]),
    "incompatible",
  );
  assert.equal(
    getModelCompatibility(model, memory, 100, ["arm64-v8a"]),
    "recommended",
  );
  assert.equal(hasInsufficientModelStorage(100, -1), false);
});
