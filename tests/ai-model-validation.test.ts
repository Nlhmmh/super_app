import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { hasGgufHeader } from "../services/ai-assistant/models/GgufHeader.ts";
import {
  describeSizeMismatch,
  formatFileSize,
  formatRecommendedMemory,
} from "../utils/ai-assistant/formatFileSize.ts";

test("GGUF header validation accepts the binary magic bytes", () => {
  assert.equal(hasGgufHeader(new Uint8Array([0x47, 0x47, 0x55, 0x46])), true);
});

test("GGUF header validation rejects non-GGUF files", () => {
  assert.equal(hasGgufHeader(new Uint8Array([0x25, 0x50, 0x44, 0x46])), false);
  assert.equal(hasGgufHeader(new Uint8Array([0x47, 0x47])), false);
});

test("model file sizes are displayed in decimal units matching the catalog source", () => {
  // Qwen3 0.6B Q4_K_M catalog size; Hugging Face reports this file as 484 MB.
  assert.equal(formatFileSize(484219808), "484 MB");
  assert.equal(formatFileSize(999), "999 B");
  assert.equal(formatFileSize(1500), "2 KB");
  assert.equal(formatFileSize(1_400_000_000), "1.40 GB");
  assert.equal(formatFileSize(6_170_000_000), "6.17 GB");
});

test("size mismatch messages include the expected and actual sizes", () => {
  const message = describeSizeMismatch(484219808, 484219000);
  assert.match(message, /does not match the catalog/);
  assert.match(message, /expected 484219808 bytes \/ 484 MB/);
  assert.match(message, /got 484219000 bytes \/ 484 MB/);
});

test("recommended RAM is displayed in whole GB when divisible", () => {
  assert.equal(formatRecommendedMemory(2048), "2 GB RAM");
  assert.equal(formatRecommendedMemory(6144), "6 GB RAM");
  assert.equal(formatRecommendedMemory(16384), "16 GB RAM");
});

type CatalogEntryForTest = {
  id: string;
  fileSize: number;
  checksumSha256: string;
  downloadUrl: string;
  license: string;
  recommendedMemoryMb: number;
  contextLength: number;
};

test("model catalog entries are complete, unique and pinned to a revision", () => {
  const catalog = JSON.parse(
    readFileSync(
      new URL("../data/ai-assistant/modelCatalog.json", import.meta.url),
      "utf8",
    ),
  ) as { version: number; models: CatalogEntryForTest[] };

  assert.ok(Number.isInteger(catalog.version) && catalog.version > 0);
  const { models } = catalog;
  assert.ok(models.length >= 12, "expected the 0.6B model plus bigger models");
  const ids = new Set<string>();
  for (const entry of models) {
    assert.ok(!ids.has(entry.id), `duplicate catalog id ${entry.id}`);
    ids.add(entry.id);
    assert.ok(Number.isInteger(entry.fileSize) && entry.fileSize > 0);
    assert.match(entry.checksumSha256, /^[0-9a-f]{64}$/);
    assert.match(entry.downloadUrl, /\/resolve\/[0-9a-f]{40}\//);
    assert.ok(entry.license.length > 0);
    assert.ok(entry.recommendedMemoryMb > 0);
    assert.ok(entry.contextLength > 0);
  }

  // Verified against Hugging Face (x-linked-size) at implementation time.
  const byId = new Map(models.map((entry) => [entry.id, entry]));
  assert.equal(byId.get("qwen3.5-2b-q4-k-m")?.fileSize, 1270808032);
  assert.equal(byId.get("qwen3.5-4b-q4-k-m")?.fileSize, 2707513696);
  assert.equal(byId.get("qwen3.5-9b-q4-k-m")?.fileSize, 5627044256);
  assert.equal(byId.get("gemma-4-e4b-it-q4-k-m")?.fileSize, 5335291936);
});
