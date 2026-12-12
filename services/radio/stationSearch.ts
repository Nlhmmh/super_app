import {
  buildStationSearchQuery,
  type StationSearch,
} from "@/utils/radioStationSearch";
import { RADIO_API_BASE_URL } from "@/utils/constants";
import type { station } from "@/utils/models";

async function readRadioResponse<T>(
  path: string,
  signal: AbortSignal,
): Promise<T> {
  const response = await fetch(`${RADIO_API_BASE_URL}${path}`, { signal });
  if (!response.ok)
    throw new Error(`Radio Browser returned ${response.status}`);
  return response.json();
}

export async function searchStations(
  search: StationSearch,
  offset: number,
  limit: number,
  signal: AbortSignal,
): Promise<station[]> {
  let languageName: string | undefined;
  if (
    search.mode === "international" &&
    search.language &&
    search.language !== "unselected"
  ) {
    const languages = await readRadioResponse<
      { iso_639: string; name: string }[]
    >("/languages", signal);
    const language = languages.find(
      (entry) => entry.iso_639 === search.language,
    );
    languageName = language?.name;
  }
  const query = buildStationSearchQuery(search, offset, limit, languageName);
  return readRadioResponse<station[]>(`/stations/search?${query}`, signal);
}

export function getStationTags(
  signal: AbortSignal,
): Promise<{ name: string }[]> {
  return readRadioResponse(
    "/tags?order=stationcount&hidebroken=true&limit=100",
    signal,
  );
}
