import assert from "node:assert/strict";
import test from "node:test";
import { groupHistory, nextMidnight } from "../utils/ai-assistant/history.ts";
import type { AiConversation } from "../utils/ai-assistant/types.ts";

const date = (day: number) => new Date(2026, 0, day).getTime();
const now = date(1) + 3600000;
const current = () => true;
function chat(
  title: string,
  updatedAt: number,
  isPinned = false,
): AiConversation {
  return {
    id: title,
    title,
    summary: "",
    isPinned,
    updatedAt,
    createdAt: updatedAt,
  };
}
const chats = [
  chat("Pinned", date(-30), true),
  chat("Learning English", now),
  chat("English vocabulary", date(1)),
  chat("မြန်မာ", date(1) - 1),
  chat("Recent", date(-1)),
  chat("Boundary", date(-6)),
  chat("Old", date(-6) - 1),
];

test("history groups once by pin and local calendar day across a year boundary", async () => {
  assert.equal(nextMidnight(date(1) - 1), date(1));
  const groups = await groupHistory(chats, "", now, current);
  assert.deepEqual(
    groups?.map(({ key, data }) => [key, data.map((c) => c.id)]),
    [
      ["pinned", ["Pinned"]],
      ["today", ["Learning English", "English vocabulary"]],
      ["yesterday", ["မြန်မာ"]],
      ["week", ["Recent", "Boundary"]],
      ["older", ["Old"]],
    ],
  );
});
test("history search trims input, matches title case-insensitively and omits empty sections", async () => {
  assert.equal(
    (await groupHistory(chats, " EnglISH ", now, current))?.[0].data.length,
    2,
  );
  assert.equal(
    (await groupHistory(chats, "မြန်", now, current))?.[0].key,
    "yesterday",
  );
  assert.deepEqual(await groupHistory(chats, "missing", now, current), []);
  assert.deepEqual(await groupHistory([], "", now, current), []);
});
test("large histories yield between batches and abandon stale searches", async () => {
  const items = Array.from({ length: 1600 }, (_, i) => chat(String(i), now));
  let active = true;
  const pending = groupHistory(items, "", now, () => active);
  active = false;
  assert.equal(await pending, null);
  assert.equal(
    (await groupHistory(items, "", now, current))?.[0].data.length,
    1600,
  );
});
