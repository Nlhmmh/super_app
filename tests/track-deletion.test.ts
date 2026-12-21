import assert from "node:assert/strict";
import test from "node:test";

import {
  getMediaStoreAssetId,
  getTrailingMediaId,
  isAssetNotFoundError,
  isMediaStoreDeleteCancellation,
  mediaDownloadMatchesTrack,
} from "../utils/trackDeletion.ts";

test("getMediaStoreAssetId prefers a numeric scanned asset id", () => {
  assert.equal(
    getMediaStoreAssetId({
      id: "1234",
      uri: "content://media/external/audio/media/1234",
    }),
    "1234",
  );
  assert.equal(
    getMediaStoreAssetId({
      id: "0012",
      uri: "content://media/external/file/12",
    }),
    "0012",
  );
});

test("getMediaStoreAssetId parses MediaStore content URIs", () => {
  assert.equal(
    getMediaStoreAssetId({
      uri: "content://media/external/audio/media/987",
    }),
    "987",
  );
  assert.equal(
    getMediaStoreAssetId({
      uri: "content://media/external/file/654",
    }),
    "654",
  );
  assert.equal(
    getMediaStoreAssetId({
      id: "not-numeric",
      uri: "content://media/external/downloads/media/321",
    }),
    "321",
  );
});

test("getMediaStoreAssetId rejects non-MediaStore URIs", () => {
  assert.equal(
    getMediaStoreAssetId({ uri: "file:///storage/emulated/0/Music/song.mp3" }),
    null,
  );
  assert.equal(
    getMediaStoreAssetId({
      uri: "content://media/external/audio/media/abc",
    }),
    null,
  );
  assert.equal(
    getMediaStoreAssetId({
      uri: "content://com.example.provider/documents/track",
    }),
    null,
  );
});

test("getTrailingMediaId only accepts a slash-delimited numeric suffix", () => {
  assert.equal(getTrailingMediaId("content://media/external/file/456"), "456");
  assert.equal(getTrailingMediaId("/storage/emulated/0/Music/track123"), null);
  assert.equal(getTrailingMediaId("/storage/emulated/0/Music/123"), "123");
});

test("mediaDownloadMatchesTrack matches the same MediaStore row", () => {
  const track = {
    id: "456",
    uri: "content://media/external/audio/media/456",
  };
  assert.equal(
    mediaDownloadMatchesTrack("content://media/external/file/456", track),
    true,
  );
  assert.equal(
    mediaDownloadMatchesTrack(
      "content://media/external/audio/media/456",
      track,
    ),
    true,
  );
  assert.equal(
    mediaDownloadMatchesTrack("content://media/external/file/1456", track),
    false,
  );
  assert.equal(
    mediaDownloadMatchesTrack("content://media/external/file/45", {
      uri: "content://media/external/audio/media/45",
    }),
    true,
  );
});

test("isMediaStoreDeleteCancellation detects the system dialog dismissal", () => {
  assert.equal(
    isMediaStoreDeleteCancellation(
      new Error("User didn't grant write permission to requested files."),
    ),
    true,
  );
  assert.equal(
    isMediaStoreDeleteCancellation(
      new Error("User didn’t grant write permission to requested files."),
    ),
    true,
  );
  assert.equal(
    isMediaStoreDeleteCancellation({
      code: "E_NO_PERMISSIONS",
      message: "User didn't grant write permission to requested files.",
    }),
    true,
  );
});

test("isMediaStoreDeleteCancellation ignores other failures", () => {
  assert.equal(
    isMediaStoreDeleteCancellation(
      new Error(
        "Could not delete asset: need WRITE_EXTERNAL_STORAGE permission.",
      ),
    ),
    false,
  );
  assert.equal(
    isMediaStoreDeleteCancellation(
      new Error("Missing MEDIA_LIBRARY permissions."),
    ),
    false,
  );
  assert.equal(isMediaStoreDeleteCancellation(null), false);
  assert.equal(isMediaStoreDeleteCancellation(undefined), false);
  assert.equal(isMediaStoreDeleteCancellation(42), false);
});

test("isAssetNotFoundError detects expo-media-library missing assets", () => {
  assert.equal(
    isAssetNotFoundError(new Error("Couldn't find asset with id: 42")),
    true,
  );
  assert.equal(isAssetNotFoundError({ message: "Asset not found" }), true);
  assert.equal(
    isAssetNotFoundError(new Error("Could not delete file.")),
    false,
  );
  assert.equal(isAssetNotFoundError(null), false);
});
