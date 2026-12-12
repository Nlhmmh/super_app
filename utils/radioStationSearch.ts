export type StationSearch = {
  mode: "burmese" | "international";
  name: string;
  country?: string;
  language?: string;
  tag?: string;
};

export function buildStationSearchQuery(
  search: StationSearch,
  offset: number,
  limit: number,
  languageName?: string,
): URLSearchParams {
  const query = new URLSearchParams({
    offset: String(offset),
    limit: String(limit),
    hidebroken: "true",
    order: "votes",
    reverse: "true",
  });

  if (search.mode === "burmese") {
    query.set("countrycode", "MM");
  } else {
    if (search.name.trim()) query.set("name", search.name.trim());
    if (search.country && search.country !== "unselected") {
      query.set("countrycode", search.country);
    }
    if (languageName) query.set("language", languageName);
    if (search.tag) query.set("tag", search.tag);
  }

  return query;
}
