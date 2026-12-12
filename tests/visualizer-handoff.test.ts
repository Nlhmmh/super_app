import assert from "node:assert/strict";
import test from "node:test";
import {
  createVisualizerSelection,
  restorePlaylist,
} from "../services/music/visualizerHandoff.ts";

test("backgrounding during the third track load transfers play intent and cancels the late load", () => {
  const selection = createVisualizerSelection();
  const third = selection.begin(true, 0);
  assert.deepEqual(selection.take(), { playing: true, currentTime: 0 });
  assert.equal(selection.isCurrent(third), false);
  assert.equal(selection.take(), undefined);
});

test("a manual pause during a seek wins over pending playback", () => {
  const selection = createVisualizerSelection();
  const old = selection.begin(true, 0);
  const latest = selection.begin(true, 31.5);
  selection.pause();
  assert.equal(selection.isCurrent(old), false);
  assert.equal(selection.isCurrent(latest), true);
  assert.deepEqual(selection.take(), { playing: false, currentTime: 31.5 });
});

test("native playback keeps the exact queue index, including duplicate tracks", () => {
  const sources = ["a", "b", "a", "d"].map((uri) => ({ uri }));
  const calls: number[] = [];
  restorePlaylist(
    {
      sources,
      clear: () => assert.fail("unchanged queue"),
      add: () => assert.fail("unchanged queue"),
      skipTo: (index) => calls.push(index),
    },
    sources,
    2,
  );
  assert.deepEqual(calls, [2]);
});

test("the full edited queue is ready before selecting the background track", () => {
  const sources = ["a", "b", "c", "d"].map((uri) => ({ uri }));
  const queue = ["d", "a", "c", "e"].map((uri) => ({ uri }));
  let selected = -1;
  restorePlaylist(
    {
      sources,
      clear: () => {
        sources.length = 0;
      },
      add: ({ uri }) => sources.push({ uri }),
      skipTo: (index) => {
        assert.deepEqual(sources, queue);
        selected = index;
      },
    },
    queue,
    1,
  );
  assert.equal(selected, 1);
});
