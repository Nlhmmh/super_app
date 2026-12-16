import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useDownloadManager } from "@/contexts/DownloadManagerContext";
import {
  getDownloaderEngineInfo,
  type DownloaderEngineInfo,
} from "@/modules/media-downloader/src";
import { useTheme } from "@/theme/ThemeContext";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Switch,
  View,
} from "react-native";
import {
  formatBytes,
  reportMediaAction,
  ActionButton,
  SurfaceCard,
} from "./mediaShared";

export function MediaSettings() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const manager = useDownloadManager();
  const [engineInfo, setEngineInfo] = useState<DownloaderEngineInfo | null>(
    null,
  );
  const [engineChecking, setEngineChecking] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const bytesUsed = manager.downloads
    .filter((item) => item.status === "completed")
    .reduce((sum, item) => sum + item.downloadedBytes, 0);
  const confirmClear = () =>
    Alert.alert(
      t("mediaTools.clearHistory"),
      t("mediaTools.clearHistoryConfirm"),
      [
        { text: t("general.cancel"), style: "cancel" },
        {
          text: t("mediaTools.clearHistory"),
          style: "destructive",
          onPress: () => reportMediaAction(manager.clearHistory(), t),
        },
      ],
    );
  const checkEngine = async () => {
    setEngineChecking(true);
    setEngineError(null);
    try {
      setEngineInfo(await getDownloaderEngineInfo());
    } catch (error) {
      console.error("Could not check the YouTube downloader engine:", error);
      setEngineError(
        error instanceof Error
          ? error.message
          : t("mediaTools.engineCheckFailed"),
      );
    } finally {
      setEngineChecking(false);
    }
  };
  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("mediaTools.settings")} />
      <FlatList
        data={[]}
        renderItem={() => null}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 32 }}
        ListHeaderComponent={
          <ThemedView style={{ gap: 12 }}>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.downloadPreferences")}
              </ThemedText>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <ThemedView style={{ flex: 1 }}>
                  <ThemedText bold>{t("mediaTools.wifiOnly")}</ThemedText>
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.textTint }}
                  >
                    {t("mediaTools.wifiOnlyDescription")}
                  </ThemedText>
                </ThemedView>
                <Switch
                  value={manager.wifiOnly}
                  onValueChange={(value) =>
                    reportMediaAction(manager.setWifiOnly(value), t)
                  }
                />
              </View>
              {(
                [
                  ["backgroundEnabled", "backgroundEnabled"],
                  ["progressNotifications", "progressNotifications"],
                  ["completionNotifications", "completionNotifications"],
                  ["failureNotifications", "failureNotifications"],
                  ["autoRecover", "autoRecover"],
                ] as const
              ).map(([key, labelKey]) => (
                <View
                  key={key}
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 12,
                  }}
                >
                  <ThemedView style={{ flex: 1 }}>
                    <ThemedText bold>
                      {t(`mediaTools.${labelKey}`)}
                    </ThemedText>
                    <ThemedText
                      type={TextType.SM}
                      style={{ color: theme.textTint }}
                    >
                      {t(`mediaTools.${labelKey}Description`)}
                    </ThemedText>
                  </ThemedView>
                  <Switch
                    value={manager.downloadSettings[key]}
                    onValueChange={(value) =>
                      reportMediaAction(
                        manager.updateDownloadSettings({ [key]: value }),
                        t,
                      )
                    }
                  />
                </View>
              ))}
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                }}
              >
                <ThemedView style={{ flex: 1 }}>
                  <ThemedText bold>{t("mediaTools.maxRetries")}</ThemedText>
                  <ThemedText
                    type={TextType.SM}
                    style={{ color: theme.textTint }}
                  >
                    {t("mediaTools.maxRetriesDescription", {
                      count: manager.downloadSettings.maxRetries,
                    })}
                  </ThemedText>
                </ThemedView>
                <ActionButton
                  label="-"
                  icon="remove-circle-outline"
                  tone="secondary"
                  disabled={manager.downloadSettings.maxRetries <= 0}
                  onPress={() =>
                    reportMediaAction(
                      manager.updateDownloadSettings({
                        maxRetries: manager.downloadSettings.maxRetries - 1,
                      }),
                      t,
                    )
                  }
                />
                <ActionButton
                  label="+"
                  icon="add-circle-outline"
                  tone="secondary"
                  disabled={manager.downloadSettings.maxRetries >= 5}
                  onPress={() =>
                    reportMediaAction(
                      manager.updateDownloadSettings({
                        maxRetries: manager.downloadSettings.maxRetries + 1,
                      }),
                      t,
                    )
                  }
                />
              </View>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.storageLocation")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.qualitySetting")}
              </ThemedText>
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.storageUsage")}
              </ThemedText>
              <ThemedText>{formatBytes(bytesUsed)}</ThemedText>
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.engineStatus")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {Platform.OS === "android"
                  ? engineInfo
                    ? `${t("mediaTools.ytDlpVersion")}: ${engineInfo.ytDlpVersion} · ${t("mediaTools.ejsVersion")}: ${engineInfo.ytDlpEjsVersion} · Python ${engineInfo.pythonVersion}`
                    : t("mediaTools.engineNotChecked")
                  : t("mediaTools.engineAndroidOnly")}
              </ThemedText>
              {engineInfo ? (
                <ThemedText
                  type={TextType.SM}
                  style={{
                    color:
                      engineInfo.quickJsAvailable && engineInfo.ffmpegAvailable
                        ? theme.primary
                        : theme.error,
                  }}
                >
                  {engineInfo.quickJsAvailable && engineInfo.ffmpegAvailable
                    ? t("mediaTools.engineCompatible")
                    : t("mediaTools.engineIncompatible")}
                </ThemedText>
              ) : null}
              {engineError ? (
                <ThemedText type={TextType.ERROR}>{engineError}</ThemedText>
              ) : null}
              <View
                style={{ flexDirection: "row", alignItems: "center", gap: 10 }}
              >
                <ActionButton
                  label={t("mediaTools.checkEngine")}
                  icon="checkmark-circle-outline"
                  tone="secondary"
                  disabled={Platform.OS !== "android" || engineChecking}
                  onPress={() => void checkEngine()}
                />
                {engineChecking ? (
                  <ActivityIndicator color={theme.primary} />
                ) : null}
              </View>
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.historySettings")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.clearHistoryHelp")}
              </ThemedText>
              <ActionButton
                label={t("mediaTools.clearHistory")}
                icon="trash-outline"
                tone="danger"
                onPress={confirmClear}
              />
            </SurfaceCard>
            <SurfaceCard>
              <ThemedText type={TextType.L} bold>
                {t("mediaTools.currentLimitations")}
              </ThemedText>
              <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
                {t("mediaTools.settingsLimitations")}
              </ThemedText>
            </SurfaceCard>
          </ThemedView>
        }
      />
    </ThemedView>
  );
}
