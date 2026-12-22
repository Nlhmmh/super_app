import { useTranslation } from "react-i18next";
import { useAudioPlayer, type AudioTrack } from "@/contexts";
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, AppState, Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as MediaLibrary from "expo-media-library/legacy";
import {
  DEFAULT_MUSIC_LIBRARY_FILTERS,
  countActiveMusicFilters,
  type MusicLibraryFilters,
  type MinimumTrackDuration,
} from "@/utils/musicFilters";
import {
  loadMusicLibraryFilters,
  saveMusicLibraryFilters,
} from "@/services/music/musicFilterPreferences";
import type { labelValuePair } from "@/utils/models";
import {
  createMusicSortOptions,
  indexTrack,
  INDEX_PUBLISH_BATCH_SIZE,
  INITIAL_TRACK_PAGE_SIZE,
  LIBRARY_CACHE_MAX_AGE,
  mapMediaAsset,
  mergeTracks,
  MUSIC_FAVORITE_TRACKS_KEY,
  orderTracksByDiscovery,
  MUSIC_LIBRARY_CACHE_KEY,
  parseMusicLibraryCache,
  SCAN_TRACK_PAGE_SIZE,
  filterMusicTracks,
  sortMusicTracks,
  type IndexedMusicTrack,
  type MusicSort,
  type MusicLibraryCache,
} from "./musicLibraryUtils";
import { lookupMusicArtist } from "@/services/music/artist/artistLookup";
import { isUnknownArtist } from "@/utils/musicMetadata";
import {
  getPlaylistTracks,
  listPlaylists,
  type Playlist,
} from "@/services/music/playlistStore";
import {
  ALL_SONGS_SELECTION,
  orderTracksByPlaylist,
  resolveLibrarySelection,
  type MusicLibrarySelection,
} from "@/utils/musicLibrarySelection";
import { useMetadataOverrides } from "@/hooks/music/useMetadataOverrides";
import { applyMetadataOverride } from "@/services/music/ai-tagging/metadataOverrideStore";

// passive: reuse the cached index and never re-verify or rescan the media
// library (used by screens that only need track data, e.g. Playlists).
export const useMusicLibrary = ({ passive = false }: { passive?: boolean } = {}) => {
  const { t } = useTranslation();
  const { updateTrackArtist } = useAudioPlayer();
  const [libraryTracks, setLibraryTracks] = useState<IndexedMusicTrack[]>([]);
  const [searchText, setSearchText] = useState("");
  const [sortMode, setSortMode] = useState<MusicSort>("newest");
  const [favoriteTrackUris, setFavoriteTrackUris] = useState<string[]>([]);
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [filters, setFilters] = useState<MusicLibraryFilters>(
    DEFAULT_MUSIC_LIBRARY_FILTERS,
  );
  const filtersLoadedRef = useRef(false);
  const [displayLimit, setDisplayLimit] = useState(INITIAL_TRACK_PAGE_SIZE);
  const [viewMode, setViewMode] = useState<"grid" | "list">("list");
  const [librarySelection, setLibrarySelection] =
    useState<MusicLibrarySelection>(ALL_SONGS_SELECTION);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [playlistsLoading, setPlaylistsLoading] = useState(false);
  const [playlistRevision, setPlaylistRevision] = useState(0);
  const [playlistTrackState, setPlaylistTrackState] = useState<{
    playlistId: string;
    uris: string[];
  } | null>(null);
  const [permissionGranted, setPermissionGranted] = useState<boolean | null>(
    Platform.OS === "android" ? null : true,
  );
  const [canAskPermission, setCanAskPermission] = useState(true);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState(false);
  const [appIsActive, setAppIsActive] = useState(
    AppState.currentState === null || AppState.currentState === "active",
  );
  const { overrides } = useMetadataOverrides();
  const overridesRef = useRef(overrides);
  overridesRef.current = overrides;
  const deferredSearchText = useDeferredValue(searchText);
  const deferredSortMode = useDeferredValue(sortMode);
  const libraryTracksRef = useRef<IndexedMusicTrack[]>([]);
  const favoriteTrackUrisRef = useRef<string[]>([]);
  const persistedFavoriteTrackUrisRef = useRef<string[]>([]);
  const favoriteSaveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const cacheUpdatedAtRef = useRef(0);
  const scanIdRef = useRef(0);
  const mediaChangeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const libraryCacheSaveTimeoutRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const persistLibraryCache = useCallback(() => {
    if (libraryCacheSaveTimeoutRef.current) {
      clearTimeout(libraryCacheSaveTimeoutRef.current);
    }
    libraryCacheSaveTimeoutRef.current = setTimeout(() => {
      libraryCacheSaveTimeoutRef.current = null;
      void AsyncStorage.setItem(
        MUSIC_LIBRARY_CACHE_KEY,
        JSON.stringify({
          version: 2,
          updatedAt: cacheUpdatedAtRef.current,
          tracks: libraryTracksRef.current,
        } satisfies MusicLibraryCache),
      ).catch((cacheError) => {
        console.error("Failed to persist music artist metadata:", cacheError);
      });
    }, 350);
  }, []);

  useEffect(() => {
    let active = true;
    const loadFavoriteTracks = async () => {
      try {
        const storedFavorites = await AsyncStorage.getItem(
          MUSIC_FAVORITE_TRACKS_KEY,
        );
        const parsed: unknown = storedFavorites
          ? JSON.parse(storedFavorites)
          : [];
        if (
          !Array.isArray(parsed) ||
          !parsed.every((uri): uri is string => typeof uri === "string")
        ) {
          throw new Error("Invalid saved music favorites");
        }
        const uniqueUris = [...new Set(parsed)];
        if (!active) return;
        favoriteTrackUrisRef.current = uniqueUris;
        persistedFavoriteTrackUrisRef.current = uniqueUris;
        setFavoriteTrackUris(uniqueUris);
        setFavoritesLoaded(true);
      } catch (favoritesError) {
        console.error("Failed to load music favorites:", favoritesError);
        if (active) {
          Alert.alert(t("general.error"), t("music.favorites-load-error"));
        }
      }
    };

    void loadFavoriteTracks();
    return () => {
      active = false;
    };
  }, [t]);

  useEffect(() => {
    let active = true;
    void loadMusicLibraryFilters().then((storedFilters) => {
      if (!active) return;
      filtersLoadedRef.current = true;
      setFilters(storedFilters);
    });
    return () => {
      active = false;
    };
  }, []);

  // Persist only real user changes: the save effect skips the initial
  // defaults until the stored preferences have been hydrated.
  useEffect(() => {
    if (!filtersLoadedRef.current) return;
    void saveMusicLibraryFilters(filters).catch((error: unknown) => {
      console.error("Failed to save music filter preferences:", error);
    });
  }, [filters]);

  const setMinimumDurationSeconds = useCallback(
    (seconds: MinimumTrackDuration) =>
      setFilters((previous) =>
        previous.minimumDurationSeconds === seconds
          ? previous
          : { ...previous, minimumDurationSeconds: seconds },
      ),
    [],
  );
  const setHideCallRecordings = useCallback(
    (hide: boolean) =>
      setFilters((previous) =>
        previous.hideRecordings === hide
          ? previous
          : { ...previous, hideRecordings: hide },
      ),
    [],
  );
  const resetMusicFilters = useCallback(() => {
    setFilters((previous) =>
      previous.minimumDurationSeconds === 0 && !previous.hideRecordings
        ? previous
        : { minimumDurationSeconds: 0, hideRecordings: false },
    );
  }, []);
  const activeFilterCount = countActiveMusicFilters(filters);

  const refreshPlaylists = useCallback(async () => {
    setPlaylistsLoading(true);
    try {
      const items = await listPlaylists();
      setPlaylists(items);
      // A deleted selected playlist falls back to All songs.
      setLibrarySelection((previous) =>
        resolveLibrarySelection(
          previous,
          items.map((item) => item.id),
        ),
      );
      setPlaylistRevision((revision) => revision + 1);
    } catch (error) {
      console.error(
        "Failed to load playlists for the library selector:",
        error,
      );
    } finally {
      setPlaylistsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPlaylists();
  }, [refreshPlaylists]);

  const selectLibrary = useCallback(
    (selection: MusicLibrarySelection) => setLibrarySelection(selection),
    [],
  );

  // Membership of the selected playlist, reloaded when the playlist catalog
  // changes (creation, rename, deletion, track edits) or the selection
  // changes. The previous list stays visible meanwhile, so switching never
  // flashes an empty library.
  useEffect(() => {
    if (librarySelection.type !== "playlist") return;
    const playlistId = librarySelection.playlistId;
    let active = true;
    void getPlaylistTracks(playlistId)
      .then((items) => {
        if (active) {
          setPlaylistTrackState({
            playlistId,
            uris: items.map((item) => item.uri),
          });
        }
      })
      .catch((error: unknown) => {
        console.error("Failed to load the selected playlist tracks:", error);
        if (active) setPlaylistTrackState({ playlistId, uris: [] });
      });
    return () => {
      active = false;
    };
  }, [librarySelection, playlistRevision]);

  const persistFavoriteUris = useCallback((nextUris: string[]) => {
    favoriteTrackUrisRef.current = nextUris;
    setFavoriteTrackUris(nextUris);

    const save = favoriteSaveQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        await AsyncStorage.setItem(
          MUSIC_FAVORITE_TRACKS_KEY,
          JSON.stringify(nextUris),
        );
        persistedFavoriteTrackUrisRef.current = nextUris;
      });
    favoriteSaveQueueRef.current = save;
    return save;
  }, []);

  const toggleFavoriteTrack = useCallback(
    async (uri: string) => {
      if (!favoritesLoaded) return;
      const currentUris = favoriteTrackUrisRef.current;
      const nextUris = currentUris.includes(uri)
        ? currentUris.filter((favoriteUri) => favoriteUri !== uri)
        : [...currentUris, uri];

      try {
        await persistFavoriteUris(nextUris);
      } catch (favoritesError) {
        console.error("Failed to save music favorites:", favoritesError);
        if (favoriteTrackUrisRef.current === nextUris) {
          favoriteTrackUrisRef.current = persistedFavoriteTrackUrisRef.current;
          setFavoriteTrackUris(persistedFavoriteTrackUrisRef.current);
        }
        Alert.alert(t("general.error"), t("music.favorites-save-error"));
      }
    },
    [favoritesLoaded, persistFavoriteUris, t],
  );

  // Removes a permanently deleted track from the in-memory library, the
  // persisted favourites list and the cached library index so it cannot
  // reappear on restart. Playback, playlist and tagging cleanup are handled
  // by the caller after the file deletion itself has succeeded.
  const removeTrackFromLibrary = useCallback(
    (uri: string) => {
      if (!libraryTracksRef.current.some((track) => track.uri === uri)) {
        return;
      }
      libraryTracksRef.current = libraryTracksRef.current.filter(
        (track) => track.uri !== uri,
      );
      setLibraryTracks(libraryTracksRef.current);
      persistLibraryCache();
      if (favoriteTrackUrisRef.current.includes(uri)) {
        void persistFavoriteUris(
          favoriteTrackUrisRef.current.filter(
            (favoriteUri) => favoriteUri !== uri,
          ),
        ).catch((error: unknown) => {
          console.error(
            "Failed to persist favourites after track deletion:",
            error,
          );
        });
      }
    },
    [persistFavoriteUris, persistLibraryCache],
  );

  const scanMusicLibrary = useCallback(async (isManualRefresh = false) => {
    if (Platform.OS !== "android") return;
    const scanId = ++scanIdRef.current;
    setError(false);
    if (isManualRefresh) setRefreshing(true);
    if (libraryTracksRef.current.length === 0) setLoading(true);
    setScanning(true);

    const discoveredTracks: IndexedMusicTrack[] = [];
    // Stream batches only when nothing is shown yet. A rescan over a cached
    // library publishes once at the end instead of re-sorting and re-filtering
    // the whole library for every batch.
    const publishProgressively = libraryTracksRef.current.length === 0;
    let publishedTrackCount = 0;
    let after: string | undefined;
    let isFirstPage = true;

    try {
      let hasNextPage = true;
      while (hasNextPage) {
        const page = await MediaLibrary.getAssetsAsync({
          first: isFirstPage ? INITIAL_TRACK_PAGE_SIZE : SCAN_TRACK_PAGE_SIZE,
          after,
          mediaType: MediaLibrary.MediaType.audio,
          resolveWithFullInfo: false,
        });
        if (scanId !== scanIdRef.current) return;

        discoveredTracks.push(...page.assets.map(mapMediaAsset));
        after = page.endCursor || undefined;
        hasNextPage = page.hasNextPage;
        isFirstPage = false;
        if (hasNextPage && !after) {
          throw new Error("Music library returned no cursor for the next page");
        }

        const shouldPublish =
          publishProgressively &&
          hasNextPage &&
          (discoveredTracks.length === INITIAL_TRACK_PAGE_SIZE ||
            discoveredTracks.length - publishedTrackCount >=
              INDEX_PUBLISH_BATCH_SIZE);
        if (shouldPublish) {
          const newlyDiscovered = discoveredTracks.slice(publishedTrackCount);
          const updatedTracks = mergeTracks(
            libraryTracksRef.current,
            newlyDiscovered,
          );
          libraryTracksRef.current = updatedTracks;
          setLibraryTracks(updatedTracks);
          publishedTrackCount = discoveredTracks.length;
        }
      }

      if (scanId !== scanIdRef.current) return;

      const discoveredUris = new Set(
        discoveredTracks.map((track) => track.uri),
      );
      const existingTracks = libraryTracksRef.current.filter((track) =>
        discoveredUris.has(track.uri),
      );
      const refreshedTracks = orderTracksByDiscovery(
        mergeTracks(existingTracks, discoveredTracks),
        discoveredTracks,
      );
      libraryTracksRef.current = refreshedTracks;
      setLibraryTracks(refreshedTracks);
      const updatedAt = Date.now();
      cacheUpdatedAtRef.current = updatedAt;
      try {
        await AsyncStorage.setItem(
          MUSIC_LIBRARY_CACHE_KEY,
          JSON.stringify({
            version: 2,
            updatedAt,
            tracks: refreshedTracks,
          } satisfies MusicLibraryCache),
        );
      } catch (cacheError) {
        console.error("Failed to cache local music index:", cacheError);
      }
    } catch (loadError) {
      console.error("Failed to load local music:", loadError);
      if (scanId === scanIdRef.current) setError(true);
    } finally {
      if (scanId === scanIdRef.current) {
        setLoading(false);
        setRefreshing(false);
        setScanning(false);
      }
    }
  }, []);

  const cachedIndexHasChanged = useCallback(async () => {
    const page = await MediaLibrary.getAssetsAsync({
      first: INITIAL_TRACK_PAGE_SIZE,
      mediaType: MediaLibrary.MediaType.audio,
      resolveWithFullInfo: false,
    });
    const cachedUris = libraryTracksRef.current
      .slice(0, INITIAL_TRACK_PAGE_SIZE)
      .map((track) => track.uri);
    return (
      page.assets.length !== cachedUris.length ||
      page.assets.some((asset, index) => asset.uri !== cachedUris[index])
    );
  }, []);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    let active = true;

    const initializeLibrary = async () => {
      setLoading(true);
      try {
        const cachedIndex = parseMusicLibraryCache(
          await AsyncStorage.getItem(MUSIC_LIBRARY_CACHE_KEY),
        );
        if (active && cachedIndex) {
          cacheUpdatedAtRef.current = cachedIndex.updatedAt;
          const cachedTracks = mergeTracks(cachedIndex.tracks);
          libraryTracksRef.current = cachedTracks;
          setLibraryTracks(cachedTracks);
        }
      } catch (cacheError) {
        console.error("Failed to load cached music index:", cacheError);
      }
      if (!active) return;

      try {
        const permission = await MediaLibrary.getPermissionsAsync(false, [
          "audio",
        ]);
        if (!active) return;
        setPermissionGranted(permission.granted);
        setCanAskPermission(permission.canAskAgain);
        if (permission.granted) {
          let needsRefresh = passive
            ? libraryTracksRef.current.length === 0
            : Date.now() - cacheUpdatedAtRef.current >= LIBRARY_CACHE_MAX_AGE ||
              libraryTracksRef.current.length === 0;
          if (!needsRefresh && !passive) {
            try {
              needsRefresh = await cachedIndexHasChanged();
            } catch (refreshError) {
              console.error(
                "Failed to verify cached music index:",
                refreshError,
              );
            }
          }
          if (!active) return;
          if (needsRefresh) {
            void scanMusicLibrary();
          } else {
            setLoading(false);
          }
        } else {
          scanIdRef.current += 1;
          libraryTracksRef.current = [];
          setLibraryTracks([]);
          setLoading(false);
          setScanning(false);
        }
      } catch (permissionError) {
        console.error(
          "Failed to check audio library permission:",
          permissionError,
        );
        if (active) {
          scanIdRef.current += 1;
          libraryTracksRef.current = [];
          setLibraryTracks([]);
          setPermissionGranted(false);
        }
        setLoading(false);
      }
    };

    void initializeLibrary();

    return () => {
      active = false;
      scanIdRef.current += 1;
      if (mediaChangeTimeoutRef.current) {
        clearTimeout(mediaChangeTimeoutRef.current);
      }
      if (libraryCacheSaveTimeoutRef.current) {
        clearTimeout(libraryCacheSaveTimeoutRef.current);
      }
    };
  }, [cachedIndexHasChanged, passive, scanMusicLibrary]);

  useEffect(() => {
    if (Platform.OS !== "android" || passive) return;
    let active = true;
    const appStateSubscription = AppState.addEventListener(
      "change",
      (appState) => {
        if (appState !== "active") {
          setAppIsActive(false);
          return;
        }
        void MediaLibrary.getPermissionsAsync(false, ["audio"])
          .then((permission) => {
            if (!active) return;
            setPermissionGranted(permission.granted);
            setCanAskPermission(permission.canAskAgain);
            setAppIsActive(permission.granted);
            if (!permission.granted) {
              scanIdRef.current += 1;
              libraryTracksRef.current = [];
              setLibraryTracks([]);
              setLoading(false);
              setRefreshing(false);
              setScanning(false);
              return;
            }
            if (
              Date.now() - cacheUpdatedAtRef.current >= LIBRARY_CACHE_MAX_AGE ||
              libraryTracksRef.current.length === 0
            ) {
              void scanMusicLibrary();
              return;
            }
            void cachedIndexHasChanged()
              .then((hasChanged) => {
                if (active && hasChanged) void scanMusicLibrary();
              })
              .catch((refreshError) => {
                if (active) {
                  console.error(
                    "Failed to verify cached music index:",
                    refreshError,
                  );
                }
              });
          })
          .catch((permissionError) => {
            if (active) {
              setAppIsActive(false);
              console.error(
                "Failed to recheck audio library permission:",
                permissionError,
              );
            }
          });
      },
    );
    return () => {
      active = false;
      appStateSubscription.remove();
    };
  }, [cachedIndexHasChanged, passive, scanMusicLibrary]);

  useEffect(() => {
    if (Platform.OS !== "android" || !permissionGranted || passive) return;
    const subscription = MediaLibrary.addListener(() => {
      if (mediaChangeTimeoutRef.current) {
        clearTimeout(mediaChangeTimeoutRef.current);
      }
      mediaChangeTimeoutRef.current = setTimeout(() => {
        mediaChangeTimeoutRef.current = null;
        void scanMusicLibrary();
      }, 500);
    });
    return () => subscription.remove();
  }, [passive, permissionGranted, scanMusicLibrary]);

  const requestMusicPermission = async () => {
    try {
      const permission = await MediaLibrary.requestPermissionsAsync(false, [
        "audio",
      ]);
      setPermissionGranted(permission.granted);
      setCanAskPermission(permission.canAskAgain);
      if (permission.granted) await scanMusicLibrary(true);
      else {
        scanIdRef.current += 1;
        libraryTracksRef.current = [];
        setLibraryTracks([]);
        setLoading(false);
        setRefreshing(false);
        setScanning(false);
      }
    } catch (permissionError) {
      console.error(
        "Failed to request audio library permission:",
        permissionError,
      );
    }
  };

  // Central metadata resolution: user-approved overrides (priority 1) are
  // applied here so search, sorting, grouping and cards all show the same
  // corrected metadata, while cached/scanned tracks keep original values.
  // libraryTracks is already de-duplicated and indexed; only tracks with an
  // override are rebuilt, so unchanged tracks keep their identity.
  const tracks = useMemo(
    () =>
      overrides.size === 0
        ? libraryTracks
        : libraryTracks.map((track) => {
            const override = overrides.get(track.uri);
            return override
              ? indexTrack(applyMetadataOverride(track, override))
              : track;
          }),
    [libraryTracks, overrides],
  );
  const favoriteUriSet = useMemo(
    () => new Set(favoriteTrackUris),
    [favoriteTrackUris],
  );
  const favoriteTracks = useMemo(
    () => tracks.filter((track) => favoriteUriSet.has(track.uri)),
    [favoriteUriSet, tracks],
  );
  // Selected library or playlist first, then search/filters, then sorting.
  const collectionTracks = useMemo(() => {
    if (librarySelection.type === "favourites") {
      return tracks.filter((track) => favoriteUriSet.has(track.uri));
    }
    if (librarySelection.type === "playlist") {
      const playlistUris =
        playlistTrackState?.playlistId === librarySelection.playlistId
          ? playlistTrackState.uris
          : null;
      return playlistUris ? orderTracksByPlaylist(tracks, playlistUris) : [];
    }
    return tracks;
  }, [favoriteUriSet, librarySelection, playlistTrackState, tracks]);
  const sortedTracks = useMemo(
    () => sortMusicTracks(collectionTracks, deferredSortMode),
    [collectionTracks, deferredSortMode],
  );

  const visibleTracks = useMemo(
    () =>
      filterMusicTracks(sortedTracks, {
        query: deferredSearchText,
        showFavoritesOnly,
        favoriteUris: favoriteUriSet,
        minimumDurationSeconds: filters.minimumDurationSeconds,
        hideCallRecordings: filters.hideRecordings,
      }),
    [
    deferredSearchText,
    favoriteUriSet,
    filters,
    showFavoritesOnly,
    sortedTracks,
  ]);

  const displayedTracks = useMemo(
    () => visibleTracks.slice(0, displayLimit),
    [displayLimit, visibleTracks],
  );

  const lookupArtistForTrack = useCallback(
    (track: AudioTrack) => {
      // A user-approved override outranks artist lookup; never overwrite it.
      if (overridesRef.current.get(track.uri)?.overrideArtist) return;
      if (!isUnknownArtist(track.artist) && track.artwork) return;
      if (!appIsActive) {
        console.info("Skipping artist lookup: app is not active.");
        return;
      }
      if (permissionGranted !== true) {
        console.info(
          "Skipping artist lookup: music permission is unavailable.",
        );
        return;
      }

      console.info("Artist lookup requested from track playback.");
      void lookupMusicArtist(track)
        .then(({ artist, artwork }) => {
          if (!artist) return;
          const currentTrack = libraryTracksRef.current.find(
            (item) => item.uri === track.uri,
          );
          if (!currentTrack) {
            console.warn(
              "Artist match was found, but the track is no longer in the library.",
            );
            return;
          }
          const currentArtistMatchesResult =
            isUnknownArtist(currentTrack.artist) ||
            currentTrack.artist?.trim().toLocaleLowerCase() ===
              artist.trim().toLocaleLowerCase();
          const nextArtist = isUnknownArtist(currentTrack.artist)
            ? artist
            : (currentTrack.artist ?? artist);
          const nextArtwork =
            currentTrack.artwork ||
            (currentArtistMatchesResult ? artwork : undefined);
          if (
            nextArtist === currentTrack.artist &&
            nextArtwork === currentTrack.artwork
          ) {
            return;
          }

          const updatedTracks = libraryTracksRef.current.map((item) =>
            item.uri === track.uri
              ? indexTrack({
                  ...item,
                  artist: nextArtist,
                  artwork: nextArtwork,
                })
              : item,
          );
          libraryTracksRef.current = updatedTracks;
          setLibraryTracks(updatedTracks);
          persistLibraryCache();
          console.info(
            "Applying artist metadata and artwork to the music library and player.",
          );
          updateTrackArtist(track.uri, nextArtist, nextArtwork);
        })
        .catch((lookupError: unknown) => {
          console.warn("Failed to apply music artist metadata:", lookupError);
        });
    },
    [appIsActive, permissionGranted, persistLibraryCache, updateTrackArtist],
  );

  const sortOptions = useMemo(() => createMusicSortOptions(t), [t]);
  const selectedLibraryLabel = useMemo(() => {
    if (librarySelection.type === "favourites") {
      return t("music.library-favourites");
    }
    if (librarySelection.type === "playlist") {
      const selected = playlists.find(
        (playlist) => playlist.id === librarySelection.playlistId,
      );
      if (selected) return selected.name;
    }
    return t("music.library-all-songs");
  }, [librarySelection, playlists, t]);

  const handleRefresh = () => {
    if (Platform.OS !== "android") return;
    void scanMusicLibrary(true);
  };

  const handleSearchChange: React.Dispatch<React.SetStateAction<string>> = (
    value,
  ) => {
    setSearchText(value);
    setDisplayLimit(INITIAL_TRACK_PAGE_SIZE);
  };

  const handleSortChange = (option: labelValuePair) => {
    setSortMode(option.value as MusicSort);
    setDisplayLimit(INITIAL_TRACK_PAGE_SIZE);
  };

  const handleLoadMore = () => {
    if (displayLimit < visibleTracks.length || scanning) {
      setDisplayLimit((currentLimit) => currentLimit + INITIAL_TRACK_PAGE_SIZE);
    }
  };

  return {
    libraryTracks,
    tracks,
    hasMetadataOverride: (uri: string) => overrides.has(uri),
    lookupArtistForTrack,
    favoriteTracks,
    favoriteTrackUris,
    favoritesLoaded,
    showFavoritesOnly,
    visibleTracks,
    displayedTracks,
    searchText,
    sortMode,
    sortOptions,
    minimumDurationSeconds: filters.minimumDurationSeconds,
    hideCallRecordings: filters.hideRecordings,
    activeFilterCount,
    librarySelection,
    selectLibrary,
    selectedLibraryLabel,
    playlists,
    playlistsLoading,
    refreshPlaylists,
    allSongsCount: tracks.length,
    favoritesCount: favoriteTracks.length,
    collectionTracks,
    playlistTracksLoading:
      librarySelection.type === "playlist" &&
      playlistTrackState?.playlistId !== librarySelection.playlistId,
    displayLimit,
    viewMode,
    permissionGranted,
    canAskPermission,
    loading,
    refreshing,
    scanning,
    error,
    setMinimumDurationSeconds,
    setHideCallRecordings,
    resetMusicFilters,
    setShowFavoritesOnly,
    setViewMode,
    toggleFavoriteTrack,
    removeTrackFromLibrary,
    handleSearchChange,
    handleSortChange,
    handleLoadMore,
    handleRefresh,
    requestMusicPermission,
    scanMusicLibrary,
  };
};
