import assert from "node:assert/strict";
import test from "node:test";

import { retryableInitialization } from "../services/retryableInitialization.ts";

test("initialization shares concurrent calls and retries a failed open", async () => {
  let attempts = 0;
  const connection = {};
  const open = retryableInitialization(async () => {
    attempts++;
    if (attempts === 1) throw new Error("open failed");
    return connection;
  });

  const first = open();
  assert.equal(open(), first);
  await assert.rejects(first, /open failed/);
  const retry = open();
  assert.equal(open(), retry);
  assert.equal(await retry, connection);
  assert.equal(await open(), connection);
  assert.equal(attempts, 2);
});
