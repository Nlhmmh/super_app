import { useLocationFeed } from "@/hooks/sensor/useLocationFeed";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import * as Clipboard from "expo-clipboard";
import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Linking, Share } from "react-native";
import {
  LocationStatus,
  ToolPanel,
  ValueCard,
  ToolButton,
  Notice,
  locationMessageKey,
  openLocationSettings,
  formatNullable,
} from "./locationUi";

export function GpsInfoTool({ active }: { active: boolean }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { location, status, updatedAt, retry } = useLocationFeed(active);
  const [actionError, setActionError] = useState(false);
  const coords = location?.coords;
  const coordinateText = coords
    ? `${coords.latitude.toFixed(6)}, ${coords.longitude.toFixed(6)}`
    : null;
  const altitude = coords?.altitude ?? null;
  const altitudeAccuracy = coords?.altitudeAccuracy ?? null;
  const speed = coords?.speed ?? null;
  const heading = coords?.heading ?? null;

  const copyCoordinates = useCallback(async () => {
    if (!coordinateText) return;
    try {
      await Clipboard.setStringAsync(coordinateText);
      setActionError(false);
    } catch (error) {
      console.error("Failed to copy location coordinates:", error);
      setActionError(true);
    }
  }, [coordinateText]);

  const shareCoordinates = useCallback(async () => {
    if (!coordinateText) return;
    try {
      await Share.share({ message: coordinateText });
      setActionError(false);
    } catch (error) {
      console.error("Failed to share location coordinates:", error);
      setActionError(true);
    }
  }, [coordinateText]);

  const openMap = useCallback(async () => {
    if (!coords) return;
    try {
      await Linking.openURL(
        `geo:${coords.latitude},${coords.longitude}?q=${coords.latitude},${coords.longitude}`,
      );
      setActionError(false);
    } catch (error) {
      console.error("Failed to open external map:", error);
      setActionError(true);
    }
  }, [coords]);

  return (
    <ToolPanel>
      <LocationStatus status={status} />
      {coords ? (
        <>
          <ThemedView style={{ alignItems: "center", gap: 2 }}>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {t("sensor.location.coordinates")}
            </ThemedText>
            <ThemedText
              type={TextType.XL}
              bold
              style={{ textAlign: "center", color: theme.primary }}
            >
              {coordinateText}
            </ThemedText>
          </ThemedView>
          <ThemedView
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}
          >
            <ValueCard
              label={t("sensor.location.altitude")}
              value={formatNullable(altitude, 1)}
              unit=" m"
            />
            <ValueCard
              label={t("sensor.location.horizontal-accuracy")}
              value={formatNullable(coords.accuracy, 1)}
              unit=" m"
            />
            <ValueCard
              label={t("sensor.location.vertical-accuracy")}
              value={formatNullable(altitudeAccuracy, 1)}
              unit=" m"
            />
            <ValueCard
              label={t("sensor.location.speed")}
              value={formatNullable(speed === null ? null : speed * 3.6, 1)}
              unit=" km/h"
            />
            <ValueCard
              label={t("sensor.location.heading")}
              value={formatNullable(heading, 0)}
              unit="°"
            />
          </ThemedView>
          <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
            {updatedAt
              ? t("sensor.location.last-updated", {
                  time: new Date(updatedAt).toLocaleTimeString(),
                })
              : t("sensor.location.waiting-fix")}
          </ThemedText>
          <ThemedView style={{ flexDirection: "row", gap: 8 }}>
            <ToolButton
              icon="copy-outline"
              label={t("sensor.location.copy")}
              onPress={() => void copyCoordinates()}
              disabled={!coords}
            />
            <ToolButton
              icon="share-outline"
              label={t("sensor.location.share")}
              onPress={() => void shareCoordinates()}
              secondary
              disabled={!coords}
            />
          </ThemedView>
          <ToolButton
            icon="map-outline"
            label={t("sensor.location.open-map")}
            onPress={() => void openMap()}
            disabled={!coords}
          />
        </>
      ) : (
        <>
          <Notice message={t(locationMessageKey(status))} />
          {status === "permission-denied" && (
            <ToolButton
              icon="settings-outline"
              label={t("sensor.location.open-settings")}
              onPress={() => void openLocationSettings(setActionError)}
            />
          )}
          {(status === "searching" ||
            status === "permission-denied" ||
            status === "services-disabled" ||
            status === "error") && (
            <ToolButton
              icon="refresh-outline"
              label={t("sensor.location.retry")}
              onPress={retry}
              secondary
            />
          )}
        </>
      )}
      {actionError && <Notice message={t("sensor.location.action-error")} />}
    </ToolPanel>
  );
}
