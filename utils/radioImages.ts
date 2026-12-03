export const RADIO_FALLBACK_IMAGES = [
  require("@/assets/images/radio/fallback-01.png"),
  require("@/assets/images/radio/fallback-02.png"),
  require("@/assets/images/radio/fallback-03.png"),
  require("@/assets/images/radio/fallback-04.png"),
  require("@/assets/images/radio/fallback-05.png"),
  require("@/assets/images/radio/fallback-06.png"),
  require("@/assets/images/radio/fallback-07.png"),
  require("@/assets/images/radio/fallback-08.png"),
  require("@/assets/images/radio/fallback-09.png"),
  require("@/assets/images/radio/fallback-10.png"),
  require("@/assets/images/radio/fallback-11.png"),
  require("@/assets/images/radio/fallback-12.png"),
  require("@/assets/images/radio/fallback-13.png"),
  require("@/assets/images/radio/fallback-14.png"),
  require("@/assets/images/radio/fallback-15.png"),
  require("@/assets/images/radio/fallback-16.png"),
  require("@/assets/images/radio/fallback-17.png"),
  require("@/assets/images/radio/fallback-18.png"),
  require("@/assets/images/radio/fallback-19.png"),
  require("@/assets/images/radio/fallback-20.png"),
];

export const getRandomRadioFallbackImage = () =>
  RADIO_FALLBACK_IMAGES[
    Math.floor(Math.random() * RADIO_FALLBACK_IMAGES.length)
  ];

const stationFallbackImages = new Map<string, number>();

export const assignStationFallbackImage = (station: {
  stationuuid: string;
  fallbackImage?: number;
}) => {
  if (station.fallbackImage !== undefined) {
    stationFallbackImages.set(station.stationuuid, station.fallbackImage);
    return station.fallbackImage;
  }

  const existing = stationFallbackImages.get(station.stationuuid);
  const fallbackImage =
    existing === undefined ? getRandomRadioFallbackImage() : existing;
  station.fallbackImage = fallbackImage;
  stationFallbackImages.set(station.stationuuid, fallbackImage);
  return fallbackImage;
};

export const assignFallbackImages = <T extends {
  stationuuid: string;
  favicon: string;
  fallbackImage?: number;
}>(stations: T[]) =>
  stations.map((station) => {
    assignStationFallbackImage(station);
    return station;
  });
