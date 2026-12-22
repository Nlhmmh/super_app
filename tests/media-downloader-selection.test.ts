import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import test from "node:test";
import {
  normalizeEditedFilename,
  splitMediaFilename,
  stripMediaExtension,
} from "../utils/media-tools/filenameSanitizer.ts";
import {
  EMPTY_FILTERS,
  filterFormatsByAdvanced,
  formatMediaDuration,
  formatUploadDate,
  getAdvancedOptions,
  getFriendlyCodecName,
  groupAudioFormats,
  groupVideoFormats,
  pickBestFormat,
  reconcileFilters,
  type DownloadFormatLike,
} from "../utils/media-tools/formatGroups.ts";
import {
  EMPTY_SELECTION,
  buildDownloadSummary,
  buildQualityGroups,
  buildYoutubeEnqueueRequest,
  createRequestGuard,
  estimateDownloadSize,
  getOutputExtension,
  resolveSelection,
} from "../utils/media-tools/downloadSelection.ts";

const format = (
  formatId: string,
  overrides: Partial<DownloadFormatLike> = {},
): DownloadFormatLike => ({
  formatId,
  ext: "mp4",
  height: null,
  fps: null,
  videoCodec: null,
  audioCodec: null,
  audioBitrate: null,
  sizeBytes: null,
  note: null,
  ...overrides,
});

const video = (
  id: string,
  height: number | null,
  overrides: Partial<DownloadFormatLike> = {},
) =>
  format(id, {
    height,
    fps: 30,
    videoCodec: "avc1.64001F",
    audioCodec: "none",
    ...overrides,
  });

const audio = (
  id: string,
  bitrate: number | null,
  overrides: Partial<DownloadFormatLike> = {},
) =>
  format(id, {
    ext: "m4a",
    videoCodec: "none",
    audioCodec: "mp4a.40.2",
    audioBitrate: bitrate,
    ...overrides,
  });

const SAMPLE_VIDEO = [
  video("137", 1080, { sizeBytes: 800 }),
  video("248", 1080, {
    ext: "webm",
    videoCodec: "vp09.00.40.08",
    sizeBytes: 600,
  }),
  video("136", 720, { sizeBytes: 400 }),
  video("247", 720, {
    ext: "webm",
    videoCodec: "vp09.00.31.08",
    fps: 60,
    sizeBytes: 350,
  }),
  video("18", 360, {
    audioCodec: "mp4a.40.2",
    videoCodec: "avc1.42001E",
    sizeBytes: 150,
  }),
  video("mystery", null),
];

test("codec identifiers map to readable names without guessing", () => {
  assert.equal(getFriendlyCodecName("avc1.64001F"), "H.264");
  assert.equal(getFriendlyCodecName("vp09.00.51.08"), "VP9");
  assert.equal(getFriendlyCodecName("vp9"), "VP9");
  assert.equal(getFriendlyCodecName("av01.0.09M.08"), "AV1");
  assert.equal(getFriendlyCodecName("mp4a.40.2"), "AAC-LC");
  assert.equal(getFriendlyCodecName("mp4a.40.5"), "HE-AAC");
  assert.equal(getFriendlyCodecName("opus"), "Opus");
  assert.equal(getFriendlyCodecName("none"), null);
  assert.equal(getFriendlyCodecName("totally-new-codec"), null);
  assert.equal(getFriendlyCodecName(null), null);
});

test("dates and durations are human readable", () => {
  assert.equal(formatMediaDuration(3903), "1:05:03");
  assert.equal(formatMediaDuration(65), "1:05");
  assert.equal(formatMediaDuration(null), "");
  assert.equal(formatUploadDate("20261001", "en-US"), "Oct 1, 2026");
  assert.equal(formatUploadDate("not a date"), null);
  assert.equal(formatUploadDate(null), null);
});

test("video formats group by resolution without losing any format", () => {
  const groups = groupVideoFormats(SAMPLE_VIDEO);
  assert.deepEqual(
    groups.map((group) => [group.key, group.primary, group.secondary]),
    [
      ["1080", "1080p", "Full HD"],
      ["720", "720p", "HD"],
      ["360", "360p", "360p"],
      ["unknown", null, null],
    ],
  );
  const ids = groups.flatMap((group) => group.formats.map((f) => f.formatId));
  assert.deepEqual(ids.sort(), SAMPLE_VIDEO.map((f) => f.formatId).sort());
});

test("audio formats group by bitrate and codec and keep unknown bitrates", () => {
  const formats = [
    audio("140", 129.5),
    audio("251", 136, { ext: "webm", audioCodec: "opus" }),
    audio("250", 70, { ext: "webm", audioCodec: "opus" }),
    audio("139", 48.9),
    audio("mystery", null),
  ];
  const groups = groupAudioFormats(formats);
  assert.deepEqual(
    groups.map((group) => [group.primary, group.secondary]),
    [
      ["136 kbps", "Opus"],
      ["130 kbps", "AAC-LC"],
      ["70 kbps", "Opus"],
      ["49 kbps", "AAC-LC"],
      [null, null],
    ],
  );
  assert.equal(
    groups.reduce((sum, group) => sum + group.formats.length, 0),
    formats.length,
  );
});

test("Auto prefers MP4 + H.264 but never assumes MP4 means H.264", () => {
  const best = pickBestFormat(
    SAMPLE_VIDEO.filter((f) => f.height === 1080),
    "video",
  );
  assert.equal(best?.formatId, "137");

  const mp4Av1 = video("av1-mp4", 1080, { videoCodec: "av01.0.09M.08" });
  const webmH264 = video("h264-webm", 1080, { ext: "webm" });
  assert.equal(
    pickBestFormat([mp4Av1, webmH264], "video")?.formatId,
    "h264-webm",
  );

  // Muxed (has audio) beats video-only at equal codec/container.
  const muxed = video("muxed", 360, { audioCodec: "mp4a.40.2" });
  const videoOnly = video("only", 360);
  assert.equal(pickBestFormat([videoOnly, muxed], "video")?.formatId, "muxed");

  const aac = audio("aac", 129);
  const opus = audio("opus", 129, { ext: "webm", audioCodec: "opus" });
  assert.equal(pickBestFormat([opus, aac], "audio")?.formatId, "aac");
  assert.equal(pickBestFormat([], "audio"), null);
});

test("Auto selection is independent of input order", () => {
  const forward = pickBestFormat(SAMPLE_VIDEO, "video");
  const backward = pickBestFormat([...SAMPLE_VIDEO].reverse(), "video");
  assert.equal(forward?.formatId, backward?.formatId);
});

test("default tile keeps the existing 720p / 128 kbps preference", () => {
  const groups = buildQualityGroups(SAMPLE_VIDEO, "video");
  const resolved = resolveSelection(groups, "video", EMPTY_SELECTION);
  assert.equal(resolved.activeGroup?.key, "720");
  assert.equal(resolved.selected?.formatId, "136");

  const onlyHigh = buildQualityGroups(
    [video("a", 1080), video("b", 2160)],
    "video",
  );
  assert.equal(
    resolveSelection(onlyHigh, "video", EMPTY_SELECTION).activeGroup?.key,
    "1080",
  );

  const audioGroups = buildQualityGroups(
    [audio("hi", 160), audio("mid", 128), audio("lo", 48)],
    "audio",
  );
  assert.equal(
    resolveSelection(audioGroups, "audio", EMPTY_SELECTION).selected?.formatId,
    "mid",
  );
});

test("an explicit tile selection resolves to a compatible format", () => {
  const groups = buildQualityGroups(SAMPLE_VIDEO, "video");
  const resolved = resolveSelection(groups, "video", {
    ...EMPTY_SELECTION,
    groupKey: "1080",
  });
  assert.equal(resolved.selected?.formatId, "137");
  assert.equal(resolved.candidates.length, 2);
});

test("advanced options only offer values that keep a valid combination", () => {
  const group = groupVideoFormats(SAMPLE_VIDEO).find((g) => g.key === "720")!;
  const all = getAdvancedOptions(group.formats, EMPTY_FILTERS, "video");
  assert.deepEqual(all.containers, ["mp4", "webm"]);
  assert.deepEqual(all.fps, [60, 30]);
  assert.deepEqual(all.codecs, ["H.264", "VP9"]);

  const webmOnly = getAdvancedOptions(
    group.formats,
    { ...EMPTY_FILTERS, container: "webm" },
    "video",
  );
  assert.deepEqual(webmOnly.fps, [60]);
  assert.deepEqual(webmOnly.codecs, ["VP9"]);
  // The container control still lists every container (own filter excluded).
  assert.deepEqual(webmOnly.containers, ["mp4", "webm"]);

  for (const container of all.containers) {
    for (const codec of getAdvancedOptions(
      group.formats,
      { ...EMPTY_FILTERS, container },
      "video",
    ).codecs) {
      assert.ok(
        filterFormatsByAdvanced(
          group.formats,
          { ...EMPTY_FILTERS, container, codec },
          "video",
        ).length > 0,
      );
    }
  }
});

test("filters that no longer match the tile fall back to Auto", () => {
  const groups = groupVideoFormats(SAMPLE_VIDEO);
  const g720 = groups.find((g) => g.key === "720")!;
  const g360 = groups.find((g) => g.key === "360")!;
  const filters = { container: "webm", fps: 60, codec: "VP9" };
  assert.deepEqual(reconcileFilters(g720.formats, filters, "video"), filters);
  assert.deepEqual(
    reconcileFilters(g360.formats, filters, "video"),
    EMPTY_FILTERS,
  );

  const resolved = resolveSelection(
    buildQualityGroups(SAMPLE_VIDEO, "video"),
    "video",
    {
      groupKey: "360",
      filters,
      variantId: null,
    },
  );
  assert.equal(resolved.selected?.formatId, "18");
  assert.deepEqual(resolved.filters, EMPTY_FILTERS);
});

test("an explicit variant keeps its underlying format ID", () => {
  const groups = buildQualityGroups(SAMPLE_VIDEO, "video");
  const resolved = resolveSelection(groups, "video", {
    groupKey: "720",
    filters: EMPTY_FILTERS,
    variantId: "247",
  });
  assert.equal(resolved.selected?.formatId, "247");
  assert.equal(resolved.explicitVariant, true);

  const stale = resolveSelection(groups, "video", {
    groupKey: "720",
    filters: EMPTY_FILTERS,
    variantId: "does-not-exist",
  });
  assert.equal(stale.selected?.formatId, "136");
  assert.equal(stale.explicitVariant, false);
});

test("no formats resolves to an empty selection instead of fabricating one", () => {
  const resolved = resolveSelection([], "video", EMPTY_SELECTION);
  assert.equal(resolved.selected, null);
  assert.equal(resolved.activeGroup, null);
  assert.equal(buildDownloadSummary(null, "video", []), null);
});

test("size estimate adds merged audio only when both sizes are known", () => {
  const audioOnly = [
    audio("140", 129, { sizeBytes: 100 }),
    audio("139", 48, { sizeBytes: 40 }),
  ];
  const v = video("137", 1080, { sizeBytes: 800 });
  const all = [v, ...audioOnly];
  assert.deepEqual(estimateDownloadSize(v, all), {
    bytes: 900,
    includesMergedAudio: true,
  });

  const noAudioSize = [v, audio("140", 129)];
  assert.equal(estimateDownloadSize(v, noAudioSize).bytes, null);
  assert.equal(estimateDownloadSize(video("x", 720), all).bytes, null);

  const muxed = video("18", 360, { audioCodec: "mp4a.40.2", sizeBytes: 150 });
  assert.deepEqual(estimateDownloadSize(muxed, all), {
    bytes: 150,
    includesMergedAudio: false,
  });
  assert.equal(estimateDownloadSize(null, all).bytes, null);
});

test("output extension reflects the real container", () => {
  assert.equal(getOutputExtension(video("v", 1080)), "mkv");
  assert.equal(
    getOutputExtension(video("m", 360, { audioCodec: "mp4a.40.2" })),
    "mp4",
  );
  assert.equal(getOutputExtension(audio("a", 129)), "m4a");
  assert.equal(
    getOutputExtension(video("n", 360, { ext: null, audioCodec: "aac" })),
    null,
  );
  assert.equal(getOutputExtension(null), null);
});

test("download summary exposes quality, container, fps, codec and size", () => {
  const v = video("137", 1080, { sizeBytes: 800 });
  const a = audio("140", 129.4, { sizeBytes: 100 });
  const summaryVideo = buildDownloadSummary(v, "video", [v, a]);
  assert.deepEqual(summaryVideo, {
    quality: "1080p",
    extension: "mkv",
    fps: 30,
    codec: "H.264",
    sizeBytes: 900,
    includesMergedAudio: true,
  });
  const summaryAudio = buildDownloadSummary(a, "audio", [v, a]);
  assert.equal(summaryAudio?.quality, "129 kbps");
  assert.equal(summaryAudio?.codec, "AAC-LC");
  assert.equal(summaryAudio?.fps, null);
});

test("filename editing strips media extensions and invalid characters", () => {
  assert.equal(stripMediaExtension("Song.MP4"), "Song");
  assert.equal(stripMediaExtension("Song.final"), "Song.final");
  assert.equal(normalizeEditedFilename("My: Video?.mkv"), "My_ Video_");
  assert.equal(normalizeEditedFilename("  .mp4 "), null);
  assert.equal(normalizeEditedFilename("   "), null);
  assert.equal(normalizeEditedFilename("a".repeat(300))?.length, 120);
});

test("YouTube enqueue request uses the analyzed URL and a clean name", () => {
  const info = {
    webpageUrl: "https://www.youtube.com/watch?v=abcdefghijk",
    title: "Original: Title",
    id: "abcdefghijk",
  };
  const selected = video("137", 1080);
  assert.deepEqual(
    buildYoutubeEnqueueRequest({
      analyzedUrl: "https://www.youtube.com/watch?v=OTHER",
      info,
      selected,
      mediaType: "video",
      customName: null,
    }),
    {
      url: info.webpageUrl,
      formatId: "137",
      title: "Original_ Title",
      mediaType: "video",
    },
  );
  assert.equal(
    buildYoutubeEnqueueRequest({
      analyzedUrl: info.webpageUrl,
      info: { ...info, title: null },
      selected,
      mediaType: "audio",
      customName: "  ",
    }).title,
    "abcdefghijk",
  );
  assert.equal(
    buildYoutubeEnqueueRequest({
      analyzedUrl: info.webpageUrl,
      info,
      selected,
      mediaType: "video",
      customName: "My name",
    }).title,
    "My name",
  );
});

test("only the latest analysis request may publish its result", () => {
  const guard = createRequestGuard();
  const first = guard.next();
  const second = guard.next();
  assert.equal(guard.isCurrent(first), false);
  assert.equal(guard.isCurrent(second), true);
  guard.invalidate();
  assert.equal(guard.isCurrent(second), false);
});

test("downloader screens only use translation keys present in both locales", () => {
  const read = (path: string) => readFileSync(path, "utf8");
  const en = JSON.parse(read("locales/en-US/translation.json")).mediaTools;
  const my = JSON.parse(read("locales/my-MM/translation.json")).mediaTools;
  const files = [
    "components/media-tools/MediaDownloader.tsx",
    ...readdirSync("components/media-tools/downloader").map(
      (name) => `components/media-tools/downloader/${name}`,
    ),
  ];
  const lookup = (root: Record<string, unknown>, path: string[]) =>
    path.reduce<unknown>(
      (node, key) =>
        node && typeof node === "object"
          ? (node as Record<string, unknown>)[key]
          : undefined,
      root,
    );
  const missing: string[] = [];
  for (const file of files) {
    for (const match of read(file).matchAll(
      /["'`]mediaTools\.([\w.]+)["'`]/g,
    )) {
      const path = match[1].split(".");
      for (const [name, root] of [
        ["en-US", en],
        ["my-MM", my],
      ] as const) {
        const value = lookup(root, path);
        const plural =
          lookup(root, [...path.slice(0, -1), `${path.at(-1)}_other`]) !==
          undefined;
        if (value === undefined && !plural) {
          missing.push(`${name}: mediaTools.${match[1]} (${file})`);
        }
      }
    }
  }
  assert.deepEqual(missing, []);
});

test("direct filenames split into an editable base and a fixed extension", () => {
  assert.deepEqual(splitMediaFilename("clip.MP4"), {
    base: "clip",
    extension: "mp4",
  });
  assert.deepEqual(splitMediaFilename("clip"), {
    base: "clip",
    extension: null,
  });
  assert.deepEqual(splitMediaFilename("a.b.mkv"), {
    base: "a.b",
    extension: "mkv",
  });
});
