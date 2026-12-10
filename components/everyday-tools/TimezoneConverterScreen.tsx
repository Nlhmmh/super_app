import CityPicker from "@/components/everyday-tools/CityPicker";
import {
  ActionButton,
  ChoiceButton,
  DisclosurePanel,
  Field,
  Panel,
  RemovableChip,
  ScreenShell,
  SectionTitle,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import {
  loadClockPreferences,
  saveClockPreferences,
  type ClockPreferences,
} from "@/services/everyday-tools/clock/clockStore";
import {
  getCityCatalog,
  getCityName,
  type City,
} from "@/services/everyday-tools/clock/cityService";
import {
  formatWallDate,
  formatWallTime,
  formatUtcOffset,
  getDayDifference,
  getPossibleInstants,
  getZonedDateInput,
  getZonedTime,
  parseDateTimeInput,
} from "@/utils/everyday-tools/timezoneMath";
import { useTheme } from "@/theme/ThemeContext";
import { useLocalSearchParams } from "expo-router";
import * as Clipboard from "expo-clipboard";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, Share, View } from "react-native";
import { useTranslation } from "react-i18next";

type PickerTarget = "source" | "target" | null;

export default function TimezoneConverterScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const params = useLocalSearchParams<{ source?: string }>();
  const locale = i18n.language || "en-US";
  const [preferences, setPreferences] = useState<ClockPreferences | null>(null);
  const [catalog, setCatalog] = useState<City[]>([]);
  const [sourceId, setSourceId] = useState("");
  const [targetIds, setTargetIds] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [picker, setPicker] = useState<PickerTarget>(null);
  const [fold, setFold] = useState(0);
  const [instants, setInstants] = useState<number[]>([]);
  const [computedAt, setComputedAt] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [savedPairsOpen, setSavedPairsOpen] = useState(false);

  useEffect(() => {
    let active = true;
    void Promise.all([loadClockPreferences(), getCityCatalog()])
      .then(([saved, cities]) => {
        if (!active) return;
        setPreferences(saved);
        setCatalog(cities);
        const byId = new Map(cities.map((city) => [city.id, city]));
        const source =
          (typeof params.source === "string" && byId.has(params.source)
            ? params.source
            : saved.referenceCityId) ||
          saved.cityIds[0] ||
          "";
        setSourceId(source);
        setTargetIds(saved.cityIds.filter((id) => id !== source).slice(0, 5));
        const city = byId.get(source);
        if (city) {
          const now = getZonedDateInput(Date.now(), city.timeZone);
          setDate(now.date);
          setTime(now.time);
        }
      })
      .catch((cause) =>
        console.error("Could not load timezone converter:", cause),
      );
    return () => {
      active = false;
    };
  }, [params.source]);

  const cityById = useMemo(
    () => new Map(catalog.map((city) => [city.id, city])),
    [catalog],
  );
  const sourceCity = cityById.get(sourceId);
  const targets = targetIds
    .map((id) => cityById.get(id))
    .filter((city): city is City => !!city);
  const selectedInstant =
    instants.length > 1 ? computedAt : (instants[0] ?? null);

  function chooseSource(city: City) {
    setSourceId(city.id);
    setComputedAt(null);
    setInstants([]);
    setError("");
    const next = getZonedDateInput(Date.now(), city.timeZone);
    setDate(next.date);
    setTime(next.time);
    setTargetIds((current) => current.filter((id) => id !== city.id));
  }

  function chooseTarget(city: City) {
    if (city.id === sourceId) return;
    setTargetIds((current) =>
      current.includes(city.id)
        ? current.filter((id) => id !== city.id)
        : [...current, city.id].slice(0, 8),
    );
  }

  function convert() {
    if (!sourceCity) return;
    const wallTime = parseDateTimeInput(date, time);
    if (!wallTime) {
      setError(t("everydayTools.timezone.invalidDateTime"));
      setInstants([]);
      setComputedAt(null);
      return;
    }
    const found = getPossibleInstants(wallTime, sourceCity.timeZone);
    setInstants(found);
    setFold(0);
    setComputedAt(found.length === 1 ? found[0] : null);
    setError(found.length ? "" : t("everydayTools.timezone.nonexistent"));
  }

  const shareText =
    selectedInstant && sourceCity
      ? `${getCityName(sourceCity, locale)} ${date} ${time} (${sourceCity.timeZone})\n${targets.map((city) => `${getCityName(city, locale)}: ${formatWallDate(selectedInstant, city.timeZone, locale)}, ${formatWallTime(selectedInstant, city.timeZone, locale, true)} (${formatUtcOffset(getZonedTime(selectedInstant, city.timeZone).offsetMinutes)})`).join("\n")}`
      : "";

  return (
    <ScreenShell
      title={t("everydayTools.timezone.title")}
      helpRoute="/everyday-tools/help"
    >
      <ScrollView
        contentContainerStyle={commonStyles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Panel>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("everydayTools.timezone.description")}
          </ThemedText>
          <View style={{ alignSelf: "stretch" }}>
            <ChoiceButton
              label={t("everydayTools.timezone.sourceCity")}
              value={
                sourceCity
                  ? `${getCityName(sourceCity, locale)} · ${sourceCity.countryCode}`
                  : t("everydayTools.timezone.selectSource")
              }
              onPress={() => setPicker("source")}
            />
          </View>
          <ActionButton
            label={t("everydayTools.timezone.selectTargets")}
            icon="add"
            variant="secondary"
            style={{ alignSelf: "stretch", width: "100%" }}
            onPress={() => setPicker("target")}
          />
          {targets.length > 0 && (
            <View style={commonStyles.wrap}>
              {targets.map((city) => (
                <RemovableChip
                  key={city.id}
                  label={`${getCityName(city, locale)} · ${city.countryCode}`}
                  onRemove={() => chooseTarget(city)}
                />
              ))}
            </View>
          )}
          {targets.length === 0 && (
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("everydayTools.timezone.selectAtLeastOne")}
            </ThemedText>
          )}
          <View style={commonStyles.row}>
            <Field
              label={t("everydayTools.timezone.date")}
              value={date}
              onChangeText={(value) => {
                setDate(value);
                setInstants([]);
                setComputedAt(null);
              }}
              placeholder="YYYY-MM-DD"
              keyboardType="numbers-and-punctuation"
            />
            <Field
              label={t("everydayTools.timezone.time")}
              value={time}
              onChangeText={(value) => {
                setTime(value);
                setInstants([]);
                setComputedAt(null);
              }}
              placeholder="HH:MM"
              keyboardType="numbers-and-punctuation"
            />
          </View>
          <View style={commonStyles.wrap}>
            <ActionButton
              label={t("everydayTools.timezone.convert")}
              icon="swap-horizontal"
              disabled={!sourceCity || !targets.length}
              onPress={convert}
            />
            <ActionButton
              label={t("everydayTools.timezone.useNow")}
              icon="time-outline"
              variant="secondary"
              onPress={() => {
                if (!sourceCity) return;
                const next = getZonedDateInput(Date.now(), sourceCity.timeZone);
                setDate(next.date);
                setTime(next.time);
                setInstants([]);
                setComputedAt(null);
                setError("");
              }}
            />
          </View>
          {instants.length > 1 && (
            <View style={{ gap: 6 }}>
              <ThemedText>{t("everydayTools.timezone.ambiguous")}</ThemedText>
              {instants.map((instant, index) => (
                <ActionButton
                  key={instant}
                  label={t(
                    index === 0
                      ? "everydayTools.timezone.firstOccurrence"
                      : "everydayTools.timezone.secondOccurrence",
                    {
                      offset: formatUtcOffset(
                        getZonedTime(instant, sourceCity?.timeZone ?? "UTC")
                          .offsetMinutes,
                      ),
                    },
                  )}
                  variant={fold === index ? "primary" : "secondary"}
                  selected={fold === index}
                  onPress={() => {
                    setFold(index);
                    setComputedAt(instant);
                    setError("");
                  }}
                />
              ))}
            </View>
          )}
          {error ? (
            <ThemedText type={TextType.SM} style={{ color: theme.error }}>
              {error}
            </ThemedText>
          ) : null}
        </Panel>

        {selectedInstant &&
          sourceCity &&
          targets.map((city) => {
            const local = getZonedTime(selectedInstant, city.timeZone);
            const dayDifference = getDayDifference(
              selectedInstant,
              sourceCity.timeZone,
              city.timeZone,
            );
            return (
              <Panel key={city.id}>
                <SectionTitle>
                  {getCityName(city, locale)} · {city.countryCode}
                </SectionTitle>
                <ThemedText type={TextType.XXL} bold>
                  {formatWallTime(selectedInstant, city.timeZone, locale, true)}
                </ThemedText>
                <ThemedText>
                  {formatWallDate(selectedInstant, city.timeZone, locale)}
                </ThemedText>
                <ThemedText
                  type={TextType.SM}
                  style={{ color: theme.textTint }}
                >
                  {formatUtcOffset(local.offsetMinutes)}
                  {" · "}
                  {dayDifference === 0
                    ? t("everydayTools.timezone.sameDate")
                    : dayDifference > 0
                      ? t("everydayTools.timezone.daysLater", {
                          count: dayDifference,
                        })
                      : t("everydayTools.timezone.daysEarlier", {
                          count: Math.abs(dayDifference),
                        })}
                </ThemedText>
              </Panel>
            );
          })}
        {selectedInstant && sourceCity && (
          <Panel>
            <View style={commonStyles.wrap}>
              <ActionButton
                label={t("everydayTools.timezone.copy")}
                icon="copy-outline"
                variant="secondary"
                onPress={() => void Clipboard.setStringAsync(shareText)}
              />
              <ActionButton
                label={t("everydayTools.timezone.share")}
                icon="share-outline"
                variant="secondary"
                onPress={() => void Share.share({ message: shareText })}
              />
              <ActionButton
                label={t("everydayTools.timezone.savedPair")}
                icon="bookmark-outline"
                variant="secondary"
                onPress={() => {
                  if (!sourceCity || !preferences) return;
                  const pair = {
                    id: `${Date.now()}`,
                    sourceCityId: sourceCity.id,
                    targetCityIds: targets.map((city) => city.id),
                  };
                  const next = {
                    ...preferences,
                    timezonePairs: [pair, ...preferences.timezonePairs].slice(
                      0,
                      20,
                    ),
                  };
                  setPreferences(next);
                  void saveClockPreferences(next).catch((cause) =>
                    console.error("Could not save timezone pair:", cause),
                  );
                }}
                disabled={!targets.length}
              />
            </View>
          </Panel>
        )}
        {preferences?.timezonePairs.length ? (
          <DisclosurePanel
            title={t("everydayTools.timezone.savedPairs")}
            expanded={savedPairsOpen}
            onToggle={() => setSavedPairsOpen((current) => !current)}
          >
            {preferences.timezonePairs.map((pair) => {
              const savedSource = cityById.get(pair.sourceCityId);
              if (!savedSource) return null;
              const targetNames = pair.targetCityIds
                .map((id) => cityById.get(id))
                .filter((city): city is City => !!city)
                .map((city) => getCityName(city, locale));
              return (
                <ActionButton
                  key={pair.id}
                  label={`${getCityName(savedSource, locale)} → ${targetNames.join(", ")}`}
                  icon="bookmark"
                  variant="secondary"
                  style={{ alignSelf: "stretch", width: "100%" }}
                  onPress={() => {
                    setSourceId(pair.sourceCityId);
                    setTargetIds(pair.targetCityIds);
                    const current = getZonedDateInput(
                      Date.now(),
                      savedSource.timeZone,
                    );
                    setDate(current.date);
                    setTime(current.time);
                    setInstants([]);
                    setComputedAt(null);
                    setError("");
                  }}
                />
              );
            })}
          </DisclosurePanel>
        ) : null}
      </ScrollView>
      <CityPicker
        visible={picker !== null}
        locale={locale}
        selectedIds={picker === "source" ? [sourceId] : targetIds}
        title={
          picker === "source"
            ? t("everydayTools.timezone.sourceCity")
            : t("everydayTools.timezone.targetCities")
        }
        searchPlaceholder={t("everydayTools.worldClock.searchCity")}
        emptyMessage={t("everydayTools.worldClock.noCityResults")}
        closeLabel={t("everydayTools.closePicker")}
        multi={picker === "target"}
        onSelect={(city) =>
          picker === "source" ? chooseSource(city) : chooseTarget(city)
        }
        onClose={() => setPicker(null)}
      />
    </ScreenShell>
  );
}
