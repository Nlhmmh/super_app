import assert from "node:assert/strict";
import test from "node:test";
import type { AudioTrack } from "../contexts/AudioPlayerContext";
import {
  getPlaylistLockScreenMetadata,
  hasSameLockScreenOptions,
} from "../services/music/playbackLockScreen.ts";

test("radio and music use different lock-screen controls and music queue buttons depend on track count", () => {
  const radio = {
    uri: "radio",
    title: "Local radio",
    station: {},
  } as AudioTrack;
  const music: AudioTrack = {
    uri: "music",
    title: "Music",
    artist: "  Artist  ",
  };
  assert.equal(hasSameLockScreenOptions(radio, 1, music, 1), false);
  assert.equal(hasSameLockScreenOptions(music, 1, music, 2), false);
  assert.equal(hasSameLockScreenOptions(music, 2, music, 3), true);
  assert.equal(getPlaylistLockScreenMetadata(radio).albumTitle, "Radio");
  assert.equal(getPlaylistLockScreenMetadata(music).artist, "Artist");
});
