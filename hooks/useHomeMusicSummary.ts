import { useEffect, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MUSIC_LIBRARY_CACHE_KEY } from "@/components/music/musicLibraryUtils";
import { countPlaylists } from "@/services/music/playlistStore";
import { countCachedLibraryTracks } from "@/utils/home/homeSummaries";

export type HomeMusicSummary = {
  songCount: number | null;
  playlistCount: number | null;
};

const REFRESH_INTERVAL_MS = 60_000;
/** Lets Home paint its first frame before reading storage. */
const DEFER_MS = 250;

/**
 * Song/playlist counts for the Music hero from data that already exists: the
 * Music screen's library index cache and a single-row playlist count. Never
 * starts a library scan; refreshes on focus at most once a minute, slightly
 * deferred so Home's first frame is not delayed. Unknown stays null.
 */
export function useHomeMusicSummary(focused: boolean): HomeMusicSummary {
  const [summary, setSummary] = useState<HomeMusicSummary>({
    songCount: null,
    playlistCount: null,
  });
  const lastLoadedAt = useRef(0);

  useEffect(() => {
    if (!focused) return;
    if (Date.now() - lastLoadedAt.current < REFRESH_INTERVAL_MS) return;
    let active = true;
    const timer = setTimeout(() => {
      lastLoadedAt.current = Date.now();
      void Promise.all([
        AsyncStorage.getItem(MUSIC_LIBRARY_CACHE_KEY)
          .then(countCachedLibraryTracks)
          .catch(() => null),
        countPlaylists().catch(() => null),
      ]).then(([songCount, playlistCount]) => {
        if (active) setSummary({ songCount, playlistCount });
      });
    }, DEFER_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [focused]);

  return summary;
}
