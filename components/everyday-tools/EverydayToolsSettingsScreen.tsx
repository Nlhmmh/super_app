import {
  ActionButton,
  ChoiceButton,
  Label,
  Panel,
  ScreenShell,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import {
  clearClockPreferences,
  createDefaultClockPreferences,
  loadClockPreferences,
  saveClockPreferences,
  type ClockPreferences,
} from "@/services/everyday-tools/clock/clockStore";
import {
  clearCurrencyPreferences,
  loadCurrencyPreferences,
  saveCurrencyPreferences,
} from "@/services/everyday-tools/currency/currencyStore";
import { exchangeRateService } from "@/services/everyday-tools/currency/exchangeRateClient";
import type {
  CurrencyPreferences,
  RateMode,
} from "@/services/everyday-tools/currency/types";
import { useTheme } from "@/theme/ThemeContext";
import { useEffect, useRef, useState } from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  Switch,
  View,
} from "react-native";
import { useTranslation } from "react-i18next";

const RATE_MODES: RateMode[] = [
  "reference",
  "official",
  "buy",
  "sell",
  "market",
];

export default function EverydayToolsSettingsScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const locale = i18n.language || "en-US";
  const [clockPreferences, setClockPreferences] =
    useState<ClockPreferences | null>(null);
  const [currencyPreferences, setCurrencyPreferences] =
    useState<CurrencyPreferences | null>(null);
  const [rateModeVisible, setRateModeVisible] = useState(false);
  const clockPreferencesRef = useRef<ClockPreferences | null>(null);
  const currencyPreferencesRef = useRef<CurrencyPreferences | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([loadClockPreferences(), loadCurrencyPreferences()])
      .then(([clock, currency]) => {
        if (!active) return;
        clockPreferencesRef.current = clock;
        currencyPreferencesRef.current = currency;
        setClockPreferences(clock);
        setCurrencyPreferences(currency);
      })
      .catch((error) => {
        console.error("Could not load Everyday Tools preferences:", error);
        Alert.alert(
          t("everydayTools.settingsTitle"),
          t("everydayTools.settingsError"),
        );
      });
    return () => {
      active = false;
    };
  }, [t]);

  function reportError(error: unknown) {
    console.error("Could not update Everyday Tools settings:", error);
    Alert.alert(
      t("everydayTools.settingsTitle"),
      t("everydayTools.settingsError"),
    );
  }

  async function saveClockUpdate(
    next: ClockPreferences,
    previous: ClockPreferences,
  ) {
    clockPreferencesRef.current = next;
    setClockPreferences(next);
    try {
      await saveClockPreferences(next);
    } catch (error) {
      if (clockPreferencesRef.current === next) {
        clockPreferencesRef.current = previous;
        setClockPreferences(previous);
      }
      throw error;
    }
  }

  async function updateClockPreferences(
    updater: (current: ClockPreferences) => ClockPreferences,
  ) {
    const current = clockPreferencesRef.current;
    if (!current) return;
    await saveClockUpdate(updater(current), current);
  }

  async function saveCurrencyUpdate(
    next: CurrencyPreferences,
    previous: CurrencyPreferences,
  ) {
    currencyPreferencesRef.current = next;
    setCurrencyPreferences(next);
    try {
      await saveCurrencyPreferences(next);
    } catch (error) {
      if (currencyPreferencesRef.current === next) {
        currencyPreferencesRef.current = previous;
        setCurrencyPreferences(previous);
      }
      throw error;
    }
  }

  async function updateCurrencyPreferences(
    updater: (current: CurrencyPreferences) => CurrencyPreferences,
  ) {
    const current = currencyPreferencesRef.current;
    if (!current) return;
    await saveCurrencyUpdate(updater(current), current);
  }

  async function perform(action: () => Promise<void>, successKey: string) {
    try {
      await action();
      Alert.alert(t("everydayTools.settingsTitle"), t(successKey));
    } catch (error) {
      reportError(error);
    }
  }
  function confirm(
    title: string,
    message: string,
    action: () => Promise<void>,
    successKey: string,
    confirmLabel = t("everydayTools.confirmDelete"),
  ) {
    Alert.alert(title, message, [
      { text: t("everydayTools.confirmCancel"), style: "cancel" },
      {
        text: confirmLabel,
        style: "destructive",
        onPress: () => void perform(action, successKey),
      },
    ]);
  }

  return (
    <ScreenShell
      title={t("everydayTools.settingsTitle")}
      helpRoute="/everyday-tools/help"
    >
      <ScrollView contentContainerStyle={commonStyles.content}>
        <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
          {t("everydayTools.settingsDescription")}
        </ThemedText>
        {clockPreferences && (
          <Panel>
            <ThemedText type={TextType.L} bold>
              {t("everydayTools.worldClock.title")}
            </ThemedText>
            <Label>{t("everydayTools.worldClock.clockStyle")}</Label>
            <View style={commonStyles.row}>
              <ActionButton
                label={t("everydayTools.worldClock.digital")}
                icon="time-outline"
                compact
                style={{ flex: 1 }}
                variant={
                  clockPreferences.clockMode === "digital"
                    ? "primary"
                    : "secondary"
                }
                selected={clockPreferences.clockMode === "digital"}
                onPress={() =>
                  void updateClockPreferences((current) => ({
                    ...current,
                    clockMode: "digital",
                  })).catch(reportError)
                }
              />
              <ActionButton
                label={t("everydayTools.worldClock.analog")}
                icon="watch-outline"
                compact
                style={{ flex: 1 }}
                variant={
                  clockPreferences.clockMode === "analog"
                    ? "primary"
                    : "secondary"
                }
                selected={clockPreferences.clockMode === "analog"}
                onPress={() =>
                  void updateClockPreferences((current) => ({
                    ...current,
                    clockMode: "analog",
                  })).catch(reportError)
                }
              />
            </View>
            <Label>{t("everydayTools.worldClock.hourFormat")}</Label>
            <View style={commonStyles.row}>
              <ActionButton
                label={t("everydayTools.worldClock.12Hour")}
                compact
                style={{ flex: 1 }}
                variant={clockPreferences.hour12 ? "primary" : "secondary"}
                selected={clockPreferences.hour12}
                onPress={() =>
                  void updateClockPreferences((current) => ({
                    ...current,
                    hour12: true,
                  })).catch(reportError)
                }
              />
              <ActionButton
                label={t("everydayTools.worldClock.24Hour")}
                compact
                style={{ flex: 1 }}
                variant={!clockPreferences.hour12 ? "primary" : "secondary"}
                selected={!clockPreferences.hour12}
                onPress={() =>
                  void updateClockPreferences((current) => ({
                    ...current,
                    hour12: false,
                  })).catch(reportError)
                }
              />
            </View>
            <View
              style={[commonStyles.row, { justifyContent: "space-between" }]}
            >
              <ThemedText>
                {t("everydayTools.worldClock.showSeconds")}
              </ThemedText>
              <Switch
                value={clockPreferences.showSeconds}
                onValueChange={(showSeconds) =>
                  void updateClockPreferences((current) => ({
                    ...current,
                    showSeconds,
                  })).catch(reportError)
                }
              />
            </View>
            {locale.toLowerCase().startsWith("my") && (
              <View
                style={[commonStyles.row, { justifyContent: "space-between" }]}
              >
                <ThemedText>
                  {t("everydayTools.worldClock.burmeseNumerals")}
                </ThemedText>
                <Switch
                  value={clockPreferences.useBurmeseNumerals}
                  onValueChange={(useBurmeseNumerals) =>
                    void updateClockPreferences((current) => ({
                      ...current,
                      useBurmeseNumerals,
                    })).catch(reportError)
                  }
                />
              </View>
            )}
            <ActionButton
              label={t("everydayTools.worldClock.resetDefaults")}
              icon="refresh"
              variant="secondary"
              onPress={() =>
                confirm(
                  t("everydayTools.worldClock.resetDefaults"),
                  t("everydayTools.worldClock.resetConfirm"),
                  async () => {
                    const defaults = createDefaultClockPreferences();
                    await updateClockPreferences((current) => ({
                      ...current,
                      cityIds: defaults.cityIds,
                      referenceCityId: defaults.referenceCityId,
                    }));
                  },
                  "everydayTools.worldClock.resetCitiesDone",
                  t("everydayTools.confirmReset"),
                )
              }
            />
          </Panel>
        )}
        {currencyPreferences && (
          <Panel>
            <ThemedText type={TextType.L} bold>
              {t("everydayTools.currency.title")}
            </ThemedText>
            <ChoiceButton
              label={t("everydayTools.currency.rateMode")}
              value={t(
                `everydayTools.currency.${currencyPreferences.rateMode}`,
              )}
              onPress={() => setRateModeVisible(true)}
            />
          </Panel>
        )}
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.currency.history")}
          </ThemedText>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {t("everydayTools.currency.clearHistoryConfirm")}
          </ThemedText>
          <ActionButton
            label={t("everydayTools.currency.settingsClearHistory")}
            icon="trash-outline"
            variant="danger"
            onPress={() =>
              confirm(
                t("everydayTools.currency.settingsClearHistory"),
                t("everydayTools.currency.clearHistoryConfirm"),
                async () => {
                  const preferences = await loadCurrencyPreferences();
                  const next = { ...preferences, conversions: [] };
                  await saveCurrencyPreferences(next);
                  currencyPreferencesRef.current = next;
                  setCurrencyPreferences(next);
                },
                "everydayTools.currency.settingsHistoryDone",
              )
            }
          />
        </Panel>
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.currency.rateSource")}
          </ThemedText>
          <ActionButton
            label={t("everydayTools.currency.settingsClearCache")}
            icon="cloud-offline-outline"
            variant="danger"
            onPress={() =>
              confirm(
                t("everydayTools.currency.settingsClearCache"),
                t("everydayTools.currency.refreshFailed"),
                () => exchangeRateService.clearCache(),
                "everydayTools.currency.settingsCacheDone",
              )
            }
          />
        </Panel>
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.currency.title")}
          </ThemedText>
          <ActionButton
            label={t("everydayTools.currency.settingsClearPreferences")}
            icon="options-outline"
            variant="danger"
            onPress={() =>
              confirm(
                t("everydayTools.currency.settingsClearPreferences"),
                t("everydayTools.currency.settingsResetConfirm"),
                async () => {
                  await clearCurrencyPreferences();
                  const next = await loadCurrencyPreferences();
                  currencyPreferencesRef.current = next;
                  setCurrencyPreferences(next);
                },
                "everydayTools.currency.settingsPreferencesDone",
              )
            }
          />
        </Panel>
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.worldClock.title")}
          </ThemedText>
          <ActionButton
            label={t("everydayTools.settingsClearClockPreferences")}
            icon="earth-outline"
            variant="danger"
            onPress={() =>
              confirm(
                t("everydayTools.settingsClearClockPreferences"),
                t("everydayTools.settingsClockResetConfirm"),
                async () => {
                  await clearClockPreferences();
                  const next = await loadClockPreferences();
                  await saveClockPreferences(next);
                  clockPreferencesRef.current = next;
                  setClockPreferences(next);
                },
                "everydayTools.settingsClockDone",
              )
            }
          />
        </Panel>
      </ScrollView>
      <Modal
        transparent
        visible={rateModeVisible}
        animationType="fade"
        onRequestClose={() => setRateModeVisible(false)}
      >
        <View
          style={{
            flex: 1,
            justifyContent: "center",
            padding: 24,
            backgroundColor: "rgba(0,0,0,0.5)",
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("everydayTools.closePicker")}
            onPress={() => setRateModeVisible(false)}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
            }}
          />
          <Panel style={{ maxHeight: "80%" }}>
            <ThemedText type={TextType.L} bold>
              {t("everydayTools.currency.rateMode")}
            </ThemedText>
            <ScrollView>
              {RATE_MODES.map((mode) => (
                <ActionButton
                  key={mode}
                  label={t(`everydayTools.currency.${mode}`)}
                  icon={
                    mode === currencyPreferences?.rateMode
                      ? "checkmark"
                      : undefined
                  }
                  variant={
                    mode === currencyPreferences?.rateMode
                      ? "primary"
                      : "secondary"
                  }
                  selected={mode === currencyPreferences?.rateMode}
                  style={{ alignSelf: "stretch", width: "100%" }}
                  onPress={() => {
                    void updateCurrencyPreferences((current) => ({
                      ...current,
                      rateMode: mode,
                    }))
                      .then(() => setRateModeVisible(false))
                      .catch(reportError);
                  }}
                />
              ))}
            </ScrollView>
            <ActionButton
              label={t("everydayTools.confirmCancel")}
              variant="secondary"
              style={{ alignSelf: "stretch", width: "100%" }}
              onPress={() => setRateModeVisible(false)}
            />
          </Panel>
        </View>
      </Modal>
    </ScreenShell>
  );
}
