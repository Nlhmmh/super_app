import { getStationTags } from "@/services/radio/stationSearch";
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
import { COUNTRY_CODES, LANGUAGES } from "@/utils/constants";
import { ADDITIONAL_STATIONS } from "../../utils/additionalStations";
import { labelValuePair, station } from "@/utils/models";
import { deduplicateRadioStations } from "@/utils/radioStations";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { askNotificationPermission } from "@/utils/permission";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  Linking,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { useStationSearch } from "@/hooks/radio/useStationSearch";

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
  const { stations, failed, hasMore, status, load } = useStationSearch({
    mode,
    name: searchTerm,
    country: selCountry?.value,
    language: selLanguage?.value,
    tag: selTag?.value,
  });
  const loading = status === "loading";
  const loadingMore = status === "paging";
  const refreshing = status === "refreshing";
  const error = failed ? t("radio.api-error") : null;
  const deduplicatedAdditionalStations = useMemo(
    () =>
      mode === "burmese" ? deduplicateRadioStations(ADDITIONAL_STATIONS) : [],
    [mode],
  );
  const deduplicatedStations = useMemo(
    () =>
      deduplicateRadioStations([
        ...deduplicatedAdditionalStations,
        ...stations,
      ]).slice(deduplicatedAdditionalStations.length),
    [deduplicatedAdditionalStations, stations],
  );
  const currentRadioTrack = currentTrack?.station ? currentTrack : null;
  const currentRadioStation = currentRadioTrack?.station;

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const paddingToBottom = 200;
    const isCloseToBottom =
      Math.ceil(layoutMeasurement.height + contentOffset.y) >=
      contentSize.height - paddingToBottom;
    if (isCloseToBottom && !loadingMore && hasMore) {
      void load("paging");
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
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    void getStationTags(controller.signal)
      .then((results) => {
        if (!controller.signal.aborted) {
          setTags(results.map(({ name }) => ({ label: name, value: name })));
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          console.error("Error fetching tags:", error);
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [mode]);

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
          onRefresh={() => void load("refreshing")}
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
