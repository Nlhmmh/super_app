import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import FilteredSelectionModal from "@/components/FilteredSelectionModal";
import IconButton from "@/components/IconButton";
import Loading from "@/components/Loading";
import NoData from "@/components/NoData";
import Pad from "@/components/Pad";
import RadioPlayerOverlay from "@/components/radio/RadioPlayerOverlay";
import StationCard from "@/components/radio/StationCard";
import SearchBar from "@/components/SearchBar";
import SelectBox from "@/components/SelectBox";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useCountryCode } from "@/contexts/CountryCodeContext";
import { useLanguageCode } from "@/contexts/LanguageCodeContext";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { useFavouriteStations } from "@/contexts/FavouriteStationsContext";
import { useTheme } from "@/theme/ThemeContext";
import { get, safeAPICall } from "@/utils/api";
import {
  COUNTRY_CODES,
  LANGUAGES,
  RADIO_API_BASE_URL,
} from "@/utils/constants";
import { ADDITIONAL_STATIONS } from "../../utils/additionalStations";
import { labelValuePair, station } from "@/utils/models";
import { deduplicateRadioStations } from "@/utils/radioStations";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { askNotificationPermission } from "@/utils/permission";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, Linking } from "react-native";
import { assignFallbackImages } from "@/utils/radioImages";

type RadioMode = "burmese" | "international";

const RadioPage = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const { mode: modeParam } = useLocalSearchParams<{ mode?: string }>();
  const mode: RadioMode = modeParam === "burmese" ? "burmese" : "international";
  const { countryCode, saveCountryCode } = useCountryCode();
  const { languageCode, saveLanguageCode } = useLanguageCode();
  const { currentTrack, isPlaying, isLoading, play, pause } = useAudioPlayer();
  const { isFavouriteRadioStation, toggleFavouriteRadioStation } =
    useFavouriteStations();
  const [searchTerm, setSearchTerm] = useState("");
  const [stations, setStations] = useState<station[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing] = useState(false);
  const limit = 10;
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const offsetRef = useRef(0);
  const hasMoreRef = useRef(true);
  const loadingMoreRef = useRef(false);
  const requestInFlightRef = useRef(false);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [tags, setTags] = useState<labelValuePair[]>([]);
  const [selTag, setSelTag] = useState<labelValuePair | null>(null);
  const [openCountryModal, setOpenCountryModal] = useState(false);
  const [selCountry, setSelCountry] = useState<labelValuePair | undefined>(
    undefined,
  );
  const [openLanguageModal, setOpenLanguageModal] = useState(false);
  const [selLanguage, setSelLanguage] = useState<labelValuePair | undefined>(
    undefined,
  );
  const visibleAdditionalStations =
    mode === "burmese" ? ADDITIONAL_STATIONS : [];
  const deduplicatedAdditionalStations = deduplicateRadioStations(
    visibleAdditionalStations,
  );
  const deduplicatedStations = deduplicateRadioStations([
    ...deduplicatedAdditionalStations,
    ...stations,
  ]).slice(deduplicatedAdditionalStations.length);
  const currentRadioTrack = currentTrack?.station ? currentTrack : null;
  const currentRadioStation = currentRadioTrack?.station;

  const fetchStations = useCallback(
    async (reset: boolean = false) => {
      if (requestInFlightRef.current) return;
      if (!reset && loadingMoreRef.current) return;
      if (!reset && !hasMoreRef.current) return;

      requestInFlightRef.current = true;

      safeAPICall({
        fn: async () => {
          setError(null);
          if (reset) {
            setLoading(true);
            setStations([]);
            offsetRef.current = 0;
            setOffset(0);
            hasMoreRef.current = true;
            setHasMore(true);
          } else {
            setLoadingMore(true);
            loadingMoreRef.current = true;
          }

          const currentOffset = reset ? 0 : offsetRef.current;
          const API_URL = `${RADIO_API_BASE_URL}/stations/search`;
          let url = `${API_URL}?limit=${limit}&offset=${currentOffset}&hidebroken=true&order=votes&reverse=true`;
          if (mode === "burmese") {
            url += "&countrycode=MM";
          } else {
            if (searchTerm.trim() !== "") url += `&name=${searchTerm}`;
            if (selCountry && selCountry.value !== "unselected") {
              url += `&countrycode=${selCountry.value}`;
            }
            if (selLanguage && selLanguage.value !== "unselected") {
              const langs: any[] = await get(`${RADIO_API_BASE_URL}/languages`);
              const langObj = langs.find(
                (l) => l.iso_639! === selLanguage.value,
              );
              if (langObj) url += `&language=${langObj.name!}`;
            }
            if (selTag) {
              url += `&tag=${selTag.value}`;
            }
          }
          const newStations: station[] = await get(url);
          if (!newStations) return;
          const stationsWithFallbacks = assignFallbackImages(newStations);

          if (reset) {
            setStations(deduplicateRadioStations(stationsWithFallbacks));
          } else {
            setStations((prev) =>
              deduplicateRadioStations([...prev, ...stationsWithFallbacks]),
            );
          }

          const nextHasMore = newStations.length === limit;
          hasMoreRef.current = nextHasMore;
          setHasMore(nextHasMore);
          if (!reset) {
            offsetRef.current += limit;
            setOffset(offsetRef.current);
          }
        },
        catchCb: (error) => {
          setError(t("radio.api-error"));
        },
        finallyCb: () => {
          requestInFlightRef.current = false;
          loadingMoreRef.current = false;
          setLoading(false);
          setLoadingMore(false);
        },
      });
    },
    [searchTerm, selCountry, selLanguage, selTag, mode, limit, t],
  );

  const fetchTags = useCallback(async () => {
    safeAPICall({
      fn: async () => {
        const tags: any[] = await get(
          `${RADIO_API_BASE_URL}/tags?order=stationcount&hidebroken=true&limit=100`,
        );
        if (tags) {
          const tagNames: labelValuePair[] = tags.map((tag: any) => {
            return { label: tag.name, value: tag.name } as labelValuePair;
          });
          setTags(tagNames);
        }
      },
      catchCb: (error) => {
        console.error("Error fetching tags:", error);
      },
    });
  }, []);

  const handleScroll = (event: any) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const paddingToBottom = 200;
    const isCloseToBottom =
      Math.ceil(layoutMeasurement.height + contentOffset.y) >=
      contentSize.height - (paddingToBottom * (offset || 20)) / limit;
    if (isCloseToBottom && !loadingMore && hasMore) {
      fetchStations(false);
    }
  };

  const onPressStation = async (station: station) => {
    const streamUrl = station.url_resolved || station.url;
    if (!streamUrl && station.homepage) {
      await onPressAdditionalStation(station.homepage);
      return;
    }
    if (!streamUrl) {
      Alert.alert(t("general.error"), t("radio.stream-unavailable"));
      return;
    }

    if (currentTrack?.uri === streamUrl && isPlaying) {
      await pause();
      return;
    }

    await askNotificationPermission();
    await play({
      uri: streamUrl,
      title: station.name,
      artist: t("general.app-name"),
      artwork: station.favicon,
      station,
    });
  };

  const onPressAdditionalStation = async (playerUrl: string) => {
    try {
      await Linking.openURL(playerUrl);
    } catch (error) {
      console.error("Error opening radio station player:", error);
      Alert.alert(
        t("general.error"),
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  useEffect(() => {
    if (mode !== "international") return;
    fetchTags();
  }, [fetchTags, mode]);

  useEffect(() => {
    setOffset(0);
    offsetRef.current = 0;
    setHasMore(true);
    hasMoreRef.current = true;
    const delayDebounceFn = setTimeout(() => {
      fetchStations(true);
    }, 300);
    return () => clearTimeout(delayDebounceFn);
  }, [mode, searchTerm, selCountry, selLanguage, selTag, fetchStations]);

  useEffect(() => {
    if (!countryCode) return;
    const normalizedCountryCode = countryCode.trim().toLowerCase();
    setSelCountry(
      COUNTRY_CODES.find(
        (option) =>
          String(option.value).trim().toLowerCase() === normalizedCountryCode ||
          option.label.toLowerCase() === normalizedCountryCode,
      ),
    );
  }, [countryCode]);

  useEffect(() => {
    if (!languageCode) return;
    setSelLanguage(LANGUAGES.find((v) => v.value === languageCode));
  }, [languageCode]);

  useEffect(() => {
    setOpenCountryModal(false);
    saveCountryCode(selCountry?.value || "");
  }, [selCountry, saveCountryCode]);

  useEffect(() => {
    setOpenLanguageModal(false);
    saveLanguageCode?.(selLanguage?.value || "");
  }, [selLanguage, saveLanguageCode]);

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("home.radio")} />

      <ThemedView style={{ flex: 1, padding: 16, gap: 12 }}>
        {mode === "burmese" && (
          <ThemedView
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
              borderRadius: 22,
              backgroundColor: theme.primaryContainer,
              ...commonStyles.lightShadow,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.background,
              }}
            >
              <Ionicons
                name="radio"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView style={{ flex: 1, gap: 2 }}>
              <ThemedText
                type={TextType.L}
                bold
                style={{ color: theme.onPrimaryContainer }}
              >
                {t("radio.burmese-only")}
              </ThemedText>
              <ThemedText
                type={TextType.SM}
                style={{ color: theme.onPrimaryContainer }}
              >
                {t("radio.burmese-description")}
              </ThemedText>
            </ThemedView>
          </ThemedView>
        )}

        {mode === "international" && (
          <>
            <SearchBar
              placeholder={t("radio.search-stations")}
              searchText={searchTerm}
              setSearchText={setSearchTerm}
              onPressCountryOptions={() => setOpenCountryModal(true)}
              onPressLanguageOptions={() => setOpenLanguageModal(true)}
              onPressFavourites={() => router.push("/radio/favourites")}
            />
            <ThemedView
              style={{
                padding: 10,
                borderRadius: 18,
                borderWidth: 1,
                borderColor: theme.outlineVariant,
                backgroundColor: theme.surface,
                ...commonStyles.lightShadow,
              }}
            >
              <SelectBox
                options={tags}
                sel={selTag}
                setSel={setSelTag}
                isScrollable
                isWrap
              />
            </ThemedView>
          </>
        )}

        <ThemedView
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 2,
          }}
        >
          <ThemedText type={TextType.L} bold>
            {t("radio.station-list-title")}
          </ThemedText>
          <ThemedView style={{ flexDirection: "row", gap: 4 }}>
            <IconButton
              isOn={viewMode === "grid"}
              onIcon="grid"
              offIcon="grid-outline"
              size={22}
              onPress={() => setViewMode("grid")}
              accessibilityLabel={t("radio.grid-view")}
              accessibilityState={{ selected: viewMode === "grid" }}
              color={
                viewMode === "grid" ? theme.onPrimaryContainer : theme.textTint
              }
              style={{
                width: 36,
                height: 36,
              }}
            />
            <IconButton
              isOn={viewMode === "list"}
              onIcon="list"
              offIcon="list-outline"
              size={22}
              onPress={() => setViewMode("list")}
              accessibilityLabel={t("radio.list-view")}
              accessibilityState={{ selected: viewMode === "list" }}
              color={
                viewMode === "list" ? theme.onPrimaryContainer : theme.textTint
              }
              style={{
                width: 36,
                height: 36,
              }}
            />
          </ThemedView>
        </ThemedView>

        <CustomScrollView
          childGrow
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: currentRadioTrack ? 120 : 16,
          }}
          refreshing={refreshing}
          onRefresh={() => fetchStations(true)}
          onScroll={handleScroll}
          scrollEventThrottle={400}
        >
          <ThemedView
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            {deduplicatedAdditionalStations.length > 0 && (
              <ThemedText
                type={TextType.SM}
                bold
                style={{ width: "100%", color: theme.textTint }}
              >
                {t("radio.additional-stations")}
              </ThemedText>
            )}
            {deduplicatedAdditionalStations.map((station) => (
              <StationCard
                key={station.stationuuid}
                station={station}
                layout={viewMode}
                onPress={() => onPressStation(station)}
              />
            ))}
            {deduplicatedStations.length > 0 &&
              deduplicatedStations.map((station) => {
                return (
                  <StationCard
                    key={station.stationuuid}
                    station={station}
                    layout={viewMode}
                    onPress={async () => onPressStation(station)}
                  />
                );
              })}
          </ThemedView>
          {loading && <Loading />}
          {loadingMore && !loading && (
            <ThemedText style={{ textAlign: "center", marginTop: 8 }}>
              {t("radio.loading-more")}
            </ThemedText>
          )}
          {error && <ThemedText type={TextType.ERROR}>{error}</ThemedText>}
          {!loading &&
            deduplicatedStations.length === 0 &&
            deduplicatedAdditionalStations.length === 0 &&
            !error && <NoData />}
        </CustomScrollView>
      </ThemedView>
      <Pad height={16} />

      {currentRadioTrack && currentRadioStation && (
        <RadioPlayerOverlay
          track={currentRadioTrack}
          isPlaying={isPlaying}
          isLoading={isLoading}
          isFavourite={isFavouriteRadioStation(currentRadioStation)}
          onPlayPause={() =>
            void (isPlaying ? pause() : play(currentRadioTrack))
          }
          onToggleFavourite={() =>
            void toggleFavouriteRadioStation(currentRadioStation)
          }
        />
      )}

      {mode === "international" && (
        <>
          <FilteredSelectionModal
            open={openCountryModal}
            setOpen={setOpenCountryModal}
            title={t("radio.select-country")}
            placeholder={t("radio.search-country")}
            allOptions={COUNTRY_CODES}
            selectedValue={selCountry}
            onSelect={setSelCountry}
            defaultOption={COUNTRY_CODES[0]}
          />

          <FilteredSelectionModal
            open={openLanguageModal}
            setOpen={setOpenLanguageModal}
            title={t("radio.select-language")}
            placeholder={t("radio.search-language")}
            allOptions={LANGUAGES}
            selectedValue={selLanguage}
            onSelect={setSelLanguage}
            defaultOption={LANGUAGES[0]}
          />
        </>
      )}
    </ThemedView>
  );
};

export default RadioPage;
