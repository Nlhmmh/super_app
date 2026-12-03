import { useCallback, useEffect, useMemo, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { useTranslation } from "react-i18next";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import {
  getCityCatalog,
  getCityName,
  type City,
} from "@/services/everyday-tools/clock/cityService";
import {
  loadClockPreferences,
  saveClockPreferences,
  type ClockPreferences,
} from "@/services/everyday-tools/clock/clockStore";
import {
  findNextTimeZoneTransition,
  formatWallDate,
  formatWallTime,
  formatUtcOffset,
  getDayDifference,
  getTimeZoneOffsetMinutes,
  getZonedTime,
  isApproximateNight,
  isDaylightSaving,
  type TimeZoneTransition,
} from "@/utils/everyday-tools/timezoneMath";

type TransitionState = {
  key: string;
  byTimeZone: Map<string, TimeZoneTransition | null>;
};

type WorldClockCity = {
  city: City;
  cityName: string;
  localTime: ReturnType<typeof getZonedTime>;
  offsetLabel: string;
  timeLabel: string;
  dateLabel: string;
  statusLabel: string;
  transitionLabel: string | null;
  isReference: boolean;
  isNight: boolean;
};

export function useWorldClock() {
  const { t, i18n } = useTranslation();
  const locale = i18n.language || "en-US";
  const { recordFeatureUsage } = useFeaturePreferences();
  const [preferences, setPreferences] = useState<ClockPreferences | null>(
    null,
  );
  const [cities, setCities] = useState<City[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [loaded, setLoaded] = useState(false);
  const [citiesLoaded, setCitiesLoaded] = useState(false);
  const [transitionState, setTransitionState] =
    useState<TransitionState | null>(null);

  useEffect(() => {
    let active = true;
    void getCityCatalog()
      .then((catalog) => {
        if (!active) return;
        setCities(catalog);
        setCitiesLoaded(true);
        setLoaded(true);
      })
      .catch((error) =>
        console.error("Could not load world clock cities:", error),
      );
    return () => {
      active = false;
    };
  }, []);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadClockPreferences()
        .then((saved) => {
          if (!active) return;
          setPreferences(saved);
          setLoaded(true);
        })
        .catch((error) =>
          console.error("Could not load world clock preferences:", error),
        );
      return () => {
        active = false;
      };
    }, []),
  );

  useEffect(() => {
    const timer = setInterval(
      () => setNow(Date.now()),
      preferences?.showSeconds ? 1000 : 15_000,
    );
    return () => clearInterval(timer);
  }, [preferences?.showSeconds]);

  useEffect(() => {
    if (!loaded || !preferences) return;
    void saveClockPreferences(preferences).catch((error) =>
      console.error("Could not save world clock preferences:", error),
    );
  }, [loaded, preferences]);

  const cityById = useMemo(
    () => new Map(cities.map((city) => [city.id, city])),
    [cities],
  );
  const savedCities = useMemo(
    () =>
      (preferences?.cityIds ?? [])
        .map((id) => cityById.get(id))
        .filter((city): city is City => !!city),
    [cityById, preferences?.cityIds],
  );
  const referenceCity = cityById.get(preferences?.referenceCityId ?? "");
  const transitionZones = useMemo(
    () => [...new Set(savedCities.map((city) => city.timeZone))],
    [savedCities],
  );
  const transitionKey = useMemo(
    () => [...transitionZones].sort().join("|"),
    [transitionZones],
  );

  useEffect(() => {
    const zones = transitionKey ? transitionKey.split("|") : [];
    if (zones.length === 0) {
      setTransitionState({ key: transitionKey, byTimeZone: new Map() });
      return;
    }

    let active = true;
    let index = 0;
    let frame = 0;
    const byTimeZone = new Map<string, TimeZoneTransition | null>();
    const calculateNext = () => {
      if (!active) return;
      const timeZone = zones[index++];
      if (!timeZone) {
        setTransitionState({ key: transitionKey, byTimeZone });
        return;
      }
      byTimeZone.set(timeZone, findNextTimeZoneTransition(timeZone));
      frame = requestAnimationFrame(calculateNext);
    };

    frame = requestAnimationFrame(calculateNext);
    return () => {
      active = false;
      cancelAnimationFrame(frame);
    };
  }, [transitionKey]);

  const transitionsReady = transitionState?.key === transitionKey;
  const transitionLabels = useMemo(() => {
    if (!transitionsReady || !transitionState) return null;
    return new Map(
      transitionZones.map((timeZone) => {
        const transition = transitionState.byTimeZone.get(timeZone);
        const label = transition
          ? `${t("everydayTools.worldClock.nextTransition")}: ${new Intl.DateTimeFormat(
              locale,
              {
                dateStyle: "medium",
                timeStyle: "short",
                timeZone,
              },
            ).format(transition.at)}`
          : t("everydayTools.worldClock.noTransition");
        return [timeZone, label];
      }),
    );
  }, [locale, t, transitionState, transitionZones, transitionsReady]);

  const cityCards = useMemo<WorldClockCity[]>(() => {
    if (!preferences) return [];
    const referenceOffset = referenceCity
      ? getTimeZoneOffsetMinutes(now, referenceCity.timeZone)
      : null;
    return savedCities.map((city) => {
      const localTime = getZonedTime(now, city.timeZone);
      const offset = getTimeZoneOffsetMinutes(now, city.timeZone);
      const dayDifference = referenceCity
        ? getDayDifference(now, referenceCity.timeZone, city.timeZone)
        : 0;
      const timeDifferenceMinutes =
        referenceOffset === null ? 0 : offset - referenceOffset;
      const timeDifference = `${timeDifferenceMinutes < 0 ? "−" : "+"}${Math.floor(Math.abs(timeDifferenceMinutes) / 60)}h ${String(Math.abs(timeDifferenceMinutes) % 60).padStart(2, "0")}m`;
      const isReference = city.id === preferences.referenceCityId;
      const isNight = isApproximateNight(now, city.timeZone);
      const differenceLabel = isReference
        ? t("everydayTools.worldClock.reference")
        : `${t("everydayTools.worldClock.timeDifference", { value: timeDifference })}${dayDifference > 0 ? ` · ${t("everydayTools.worldClock.nextDay")}` : dayDifference < 0 ? ` · ${t("everydayTools.worldClock.previousDay")}` : ""}`;
      const daylightLabel = isDaylightSaving(now, city.timeZone)
        ? t("everydayTools.worldClock.daylightSaving")
        : t("everydayTools.worldClock.standardTime");
      const dayNightLabel = isNight
        ? t("everydayTools.worldClock.night")
        : t("everydayTools.worldClock.day");

      return {
        city,
        cityName: getCityName(city, locale),
        localTime,
        offsetLabel: `${city.timeZone} · ${formatUtcOffset(offset)}`,
        timeLabel: formatWallTime(
          now,
          city.timeZone,
          locale,
          preferences.hour12,
          preferences.showSeconds,
          preferences.useBurmeseNumerals,
        ),
        dateLabel: formatWallDate(now, city.timeZone, locale),
        statusLabel: `${differenceLabel} · ${daylightLabel} · ${dayNightLabel}`,
        transitionLabel:
          transitionLabels?.get(city.timeZone) ?? null,
        isReference,
        isNight,
      };
    });
  }, [
    locale,
    now,
    preferences,
    referenceCity,
    savedCities,
    t,
    transitionLabels,
  ]);

  const update = useCallback(
    (updater: (current: ClockPreferences) => ClockPreferences) => {
      setPreferences((current) => (current ? updater(current) : current));
    },
    [],
  );

  const addCity = useCallback(
    (city: City) => {
      update((current) => ({
        ...current,
        cityIds: current.cityIds.includes(city.id)
          ? current.cityIds
          : [...current.cityIds, city.id].slice(0, 50),
        referenceCityId: current.cityIds.length
          ? current.referenceCityId
          : city.id,
      }));
    },
    [update],
  );

  const reorderCity = useCallback(
    (cityId: string, direction: -1 | 1) => {
      update((current) => {
        const index = current.cityIds.indexOf(cityId);
        const nextIndex = index + direction;
        if (index < 0 || nextIndex < 0 || nextIndex >= current.cityIds.length)
          return current;
        const cityIds = [...current.cityIds];
        [cityIds[index], cityIds[nextIndex]] = [
          cityIds[nextIndex],
          cityIds[index],
        ];
        return { ...current, cityIds };
      });
    },
    [update],
  );

  const setReferenceCity = useCallback(
    (cityId: string) =>
      update((current) => ({ ...current, referenceCityId: cityId })),
    [update],
  );
  const removeCity = useCallback(
    (cityId: string) =>
      update((current) => {
        const cityIds = current.cityIds.filter((id) => id !== cityId);
        return {
          ...current,
          cityIds,
          referenceCityId:
            current.referenceCityId === cityId
              ? (cityIds[0] ?? "")
              : current.referenceCityId,
        };
      }),
    [update],
  );
  const openTimezoneConverter = useCallback(
    (cityId: string) => {
      recordFeatureUsage("timezone-converter");
      router.push({
        pathname: "/everyday-tools/timezone-converter",
        params: { source: cityId },
      });
    },
    [recordFeatureUsage],
  );
  return {
    cityCards,
    cityIds: preferences?.cityIds ?? [],
    clockMode: preferences?.clockMode ?? "digital",
    loading: !preferences || !citiesLoaded,
    pickerVisible,
    openCityPicker: () => setPickerVisible(true),
    closeCityPicker: () => setPickerVisible(false),
    addCity,
    setReferenceCity,
    openTimezoneConverter,
    reorderCity,
    removeCity,
  };
}
