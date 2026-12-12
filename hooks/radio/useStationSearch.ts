import type { StationSearch } from "@/utils/radioStationSearch";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

import { searchStations } from "@/services/radio/stationSearch";
import type { station } from "@/utils/models";
import { assignFallbackImages } from "@/utils/radioImages";
import { deduplicateRadioStations } from "@/utils/radioStations";

const PAGE_SIZE = 10;

export function useStationSearch({
  mode,
  name,
  country,
  language,
  tag,
}: StationSearch) {
  const [stations, setStations] = useState<station[]>([]);
  const [status, setStatus] = useState<
    "loading" | "refreshing" | "paging" | "idle"
  >("loading");
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const nextOffset = useRef<number | null>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (kind: "loading" | "refreshing" | "paging") => {
      const paging = kind === "paging";
      const start = paging ? nextOffset.current : 0;
      if (start === null || (paging && activeRequest.current)) return;

      if (debounce.current !== null) {
        clearTimeout(debounce.current);
        debounce.current = null;
      }
      activeRequest.current?.abort();
      const controller = new AbortController();
      activeRequest.current = controller;
      const timeout = setTimeout(() => controller.abort(), 12000);
      if (!paging) {
        nextOffset.current = null;
        setHasMore(false);
      }
      setFailed(false);
      setStatus(kind);

      try {
        const results = await searchStations(
          { mode, name, country, language, tag },
          start,
          PAGE_SIZE,
          controller.signal,
        );
        if (activeRequest.current !== controller || controller.signal.aborted)
          return;

        const withImages = assignFallbackImages(results);
        nextOffset.current =
          results.length === PAGE_SIZE ? start + results.length : null;
        setHasMore(nextOffset.current !== null);
        setStations((current) =>
          deduplicateRadioStations(
            paging ? [...current, ...withImages] : withImages,
          ),
        );
      } catch {
        if (activeRequest.current === controller) setFailed(true);
      } finally {
        clearTimeout(timeout);
        if (activeRequest.current === controller) {
          activeRequest.current = null;
          setStatus("idle");
        }
      }
    },
    [mode, name, country, language, tag],
  );

  useFocusEffect(
    useCallback(() => {
      setStations([]);
      setStatus("loading");
      setFailed(false);
      nextOffset.current = null;
      setHasMore(false);
      debounce.current = setTimeout(() => void load("loading"), 300);
      return () => {
        if (debounce.current !== null) clearTimeout(debounce.current);
        debounce.current = null;
        const pending = activeRequest.current;
        activeRequest.current = null;
        pending?.abort();
      };
    }, [load]),
  );

  return { stations, failed, hasMore, status, load };
}
