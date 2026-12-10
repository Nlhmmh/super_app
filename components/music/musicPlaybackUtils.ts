type PlaylistPlaybackStatus = {
  playing: boolean;
  isBuffering: boolean;
  didJustFinish: boolean;
  currentTime: number;
  duration: number;
};

export const shouldClearPlaylistPlaybackIntent = (
  status: PlaylistPlaybackStatus,
  hasNextTrack: boolean,
) => {
  // The outgoing track can report a stop before the next index arrives.
  const atTrackEnd =
    hasNextTrack &&
    status.duration > 0 &&
    status.currentTime > 0 &&
    status.duration - status.currentTime <= 0.5;

  return !status.playing && !status.isBuffering && !status.didJustFinish && !atTrackEnd;
};
