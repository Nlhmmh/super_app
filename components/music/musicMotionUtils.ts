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
  return Math.max(
    minHeight,
    Math.min(maxHeight, startHeight - gestureDeltaY),
  );
}

export function shouldExpandMusicPlayerAfterGesture(
  draggedDistance: number,
  availableDistance: number,
  velocityY: number,
): boolean {
  if (velocityY < -0.5) return true;
  if (velocityY > 0.5) return false;
  return draggedDistance > availableDistance / 2;
}
