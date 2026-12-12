type Track = { uri: string; title?: string };

export type PendingSelection = {
  playing: boolean;
  currentTime: number;
};

// The single-track player reports paused while replacing or seeking a source.
// Keep the intended playback state until that operation finishes.
export function createVisualizerSelection() {
  let pending: PendingSelection | undefined;
  return {
    begin(playing: boolean, currentTime: number) {
      const selection = { playing, currentTime };
      pending = selection;
      return selection;
    },
    isCurrent(selection: PendingSelection) {
      return pending === selection;
    },
    pause() {
      if (pending) pending.playing = false;
    },
    take() {
      const selection = pending;
      pending = undefined;
      return selection;
    },
  };
}

export function restorePlaylist(
  playlist: {
    readonly sources: readonly { uri?: string }[];
    clear(): void;
    add(source: { uri: string; name?: string }): void;
    skipTo(index: number): void;
  },
  queue: readonly Track[],
  index: number,
) {
  // Queue edits made in visualizer mode only updated the JS queue.
  const sources = playlist.sources;
  if (
    sources.length !== queue.length ||
    sources.some((source, i) => source.uri !== queue[i].uri)
  ) {
    playlist.clear();
    for (const track of queue)
      playlist.add({ uri: track.uri, name: track.title });
  }
  playlist.skipTo(index);
}
