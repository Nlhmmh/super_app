import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import NoData from "@/components/NoData";
import RadioPlayerOverlay from "@/components/radio/RadioPlayerOverlay";
import StationCard from "@/components/radio/StationCard";
import { ThemedView } from "@/components/ThemedView";
import { useAudioPlayer } from "@/contexts/AudioPlayerContext";
import { useFavouriteStations } from "@/contexts/FavouriteStationsContext";
import { askNotificationPermission } from "@/utils/permission";
import { station } from "@/utils/models";
import { Alert } from "react-native";
import { useTranslation } from "react-i18next";

const RadioFavouritesPage = () => {
  const { t } = useTranslation();
  const {
    favouriteRadioStations,
    isFavouriteRadioStation,
    toggleFavouriteRadioStation,
  } = useFavouriteStations();
  const { currentTrack, isPlaying, isLoading, play, pause } = useAudioPlayer();
  const currentRadioTrack = currentTrack?.station ? currentTrack : null;
  const currentRadioStation = currentRadioTrack?.station;

  const onPressStation = async (station: station) => {
    const streamUrl = station.url_resolved || station.url;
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

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("radio.radio-favorites")} />
      <ThemedView style={{ flex: 1, padding: 12 }}>
        <CustomScrollView
          childGrow
          contentContainerStyle={{
            flexGrow: 1,
            paddingBottom: currentRadioTrack ? 120 : 0,
          }}
        >
          <ThemedView
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            {favouriteRadioStations &&
              favouriteRadioStations?.length > 0 &&
              favouriteRadioStations?.map((station, index) => {
                return (
                  <StationCard
                    key={index}
                    station={station}
                    onPress={async () => onPressStation(station)}
                  />
                );
              })}
          </ThemedView>
          {(!favouriteRadioStations ||
            favouriteRadioStations?.length === 0) && (
            <NoData text={t("radio.no-favourites")} />
          )}
        </CustomScrollView>
      </ThemedView>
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
    </ThemedView>
  );
};

export default RadioFavouritesPage;
