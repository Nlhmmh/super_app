export function getMusicProgressRatio(
  position: number,
  duration: number,
): number {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) {
    return 0;
  }
  return Math.max(0, Math.min(position / duration, 1));
}

export function getMusicPlayerHeightAfterGesture(
  startHeight: number,
  gestureDeltaY: number,
  minHeight: number,
  maxHeight: number,
): number {
  "worklet";
  return Math.max(
    minHeight,
    Math.min(maxHeight, startHeight - gestureDeltaY),
  );
}

// The sheet's top edge is anchored at the bottom of its clip host and slides
// up by the visible height, so drags never trigger layout. The offset depends
// only on the animated visible height (never on the sheet's layout height):
// when the measured height changes, the new layout and a height-based offset
// would land on different frames and the sheet would jump up for a frame.
// Spring overshoot is clamped so no gap appears below the sheet.
export function getMusicPlayerSheetTranslateY(
  visibleHeight: number,
  maxVisibleHeight: number,
): number {
  "worklet";
  return -Math.min(Math.max(0, visibleHeight), maxVisibleHeight);
}

export function shouldExpandMusicPlayerAfterGesture(
  draggedDistance: number,
  availableDistance: number,
  velocityY: number,
  wasExpanded = false,
): boolean {
  "worklet";
  if (availableDistance <= 0) return wasExpanded;
  if (velocityY < -0.5) return true;
  if (velocityY > 0.5) return false;
  // A deliberate pull should work equally well on short and tall screens.
  const threshold = Math.min(72, availableDistance / 2);
  return wasExpanded
    ? availableDistance - draggedDistance < threshold
    : draggedDistance >= threshold;
}

// Match ordinary playback updates. Snap on backward seeks or large jumps.
export function getMusicProgressDuration(previousMs: number, currentMs: number) {
  const delta = currentMs - previousMs;
  return delta > 0 && delta <= 1000 ? delta : 0;
}
