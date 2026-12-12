export function shuffleTracks<T>(
  tracks: readonly T[],
  random = Math.random,
): T[] {
  const shuffled = [...tracks];
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled;
}

export function getAdjacentQueueIndex(
  current: number,
  length: number,
  direction: -1 | 1,
  wrap: boolean,
): number {
  if (length === 0) return -1;
  const next = current + direction;
  if (next >= 0 && next < length) return next;
  if (!wrap) return -1;
  return direction === 1 ? 0 : length - 1;
}

export function moveTrackInQueue<T extends { uri: string }>(
  queue: readonly T[],
  uri: string,
  toIndex: number,
): T[] | null {
  const fromIndex = queue.findIndex((track) => track.uri === uri);
  if (fromIndex < 0) return null;

  const nextQueue = [...queue];
  const [track] = nextQueue.splice(fromIndex, 1);
  nextQueue.splice(Math.max(0, Math.min(toIndex, nextQueue.length)), 0, track);
  return nextQueue;
}
