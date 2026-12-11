import assert from "node:assert/strict";
import test from "node:test";
import { hasGgufHeader } from "../services/ai-assistant/models/GgufHeader.ts";

test("GGUF header validation accepts the binary magic bytes", () => {
  assert.equal(hasGgufHeader(new Uint8Array([0x47, 0x47, 0x55, 0x46])), true);
});

test("GGUF header validation rejects non-GGUF files", () => {
  assert.equal(hasGgufHeader(new Uint8Array([0x25, 0x50, 0x44, 0x46])), false);
  assert.equal(hasGgufHeader(new Uint8Array([0x47, 0x47])), false);
});
