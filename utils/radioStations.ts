import type { station } from "./models";

const normalizeStreamUrl = (value: string) =>
  value.trim().replace(/\/+$/, "").toLowerCase();

export const deduplicateRadioStations = (stations: station[]): station[] => {
  const seenIds = new Set<string>();
  const seenStreams = new Set<string>();

  return stations.filter((station) => {
    const id = station.stationuuid.trim().toLowerCase();
    const stream = normalizeStreamUrl(station.url_resolved || station.url);
    const isDuplicate =
      (id.length > 0 && seenIds.has(id)) ||
      (stream.length > 0 && seenStreams.has(stream));

    if (id.length > 0) seenIds.add(id);
    if (stream.length > 0) seenStreams.add(stream);

    return !isDuplicate;
  });
};
