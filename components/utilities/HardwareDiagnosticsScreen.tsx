import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import * as Location from "expo-location";
import {
  Accelerometer,
  Barometer,
  DeviceMotion,
  Gyroscope,
  Magnetometer,
  Pedometer,
} from "expo-sensors";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Platform } from "react-native";
import TouchableOpacity from "@/components/PressedButton";

type CheckStatus = "checking" | "available" | "unavailable" | "error";
type PermissionStatus = "granted" | "denied" | "undetermined" | "error";

const SENSOR_CHECKS = [
  { id: "accelerometer", check: () => Accelerometer.isAvailableAsync() },
  { id: "gyroscope", check: () => Gyroscope.isAvailableAsync() },
  { id: "magnetometer", check: () => Magnetometer.isAvailableAsync() },
  { id: "barometer", check: () => Barometer.isAvailableAsync() },
  { id: "device-motion", check: () => DeviceMotion.isAvailableAsync() },
  { id: "pedometer", check: () => Pedometer.isAvailableAsync() },
] as const;

const INITIAL_SENSOR_STATUS = Object.fromEntries(
  SENSOR_CHECKS.map(({ id }) => [id, "checking"]),
) as Record<(typeof SENSOR_CHECKS)[number]["id"], CheckStatus>;

export default function HardwareDiagnosticsScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [sensorStatuses, setSensorStatuses] = useState(INITIAL_SENSOR_STATUS);
  const [locationServices, setLocationServices] =
    useState<CheckStatus>("checking");
  const [locationPermission, setLocationPermission] =
    useState<PermissionStatus>("undetermined");
  const [checking, setChecking] = useState(true);
  const [permissionBusy, setPermissionBusy] = useState(false);

  const checkLocationPermission = useCallback(async () => {
    try {
      const permission = await Location.getForegroundPermissionsAsync();
      setLocationPermission(
        permission.granted
          ? "granted"
          : permission.canAskAgain
            ? "undetermined"
            : "denied",
      );
    } catch (error) {
      console.error("Failed to check location permission:", error);
      setLocationPermission("error");
    }
  }, []);

  const runDiagnostics = useCallback(async () => {
    setChecking(true);
    setSensorStatuses(
      Object.fromEntries(
        SENSOR_CHECKS.map(({ id }) => [id, "checking"]),
      ) as typeof INITIAL_SENSOR_STATUS,
    );
    setLocationServices("checking");
    const sensorResults = await Promise.all(
      SENSOR_CHECKS.map(async ({ id, check }) => {
        try {
          return [id, (await check()) ? "available" : "unavailable"] as const;
        } catch (error) {
          console.error(`Failed to check ${id} availability:`, error);
          return [id, "error"] as const;
        }
      }),
    );
    setSensorStatuses(
      Object.fromEntries(sensorResults) as typeof INITIAL_SENSOR_STATUS,
    );
    try {
      setLocationServices(
        (await Location.hasServicesEnabledAsync())
          ? "available"
          : "unavailable",
      );
    } catch (error) {
      console.error("Failed to check location services:", error);
      setLocationServices("error");
    }
    await checkLocationPermission();
    setChecking(false);
  }, [checkLocationPermission]);

  useEffect(() => {
    void runDiagnostics();
  }, [runDiagnostics]);

  const requestLocationPermission = async () => {
    setPermissionBusy(true);
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      setLocationPermission(
        permission.granted
          ? "granted"
          : permission.canAskAgain
            ? "undetermined"
            : "denied",
      );
    } catch (error) {
      console.error("Failed to request location permission:", error);
      setLocationPermission("error");
    } finally {
      setPermissionBusy(false);
    }
  };

  const deviceType = Device.deviceType;
  const deviceTypeLabel =
    deviceType === Device.DeviceType.PHONE
      ? t("utilities.diagnostics.device-phone")
      : deviceType === Device.DeviceType.TABLET
        ? t("utilities.diagnostics.device-tablet")
        : deviceType === Device.DeviceType.DESKTOP
          ? t("utilities.diagnostics.device-desktop")
          : t("utilities.diagnostics.device-other");

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.diagnostics.title")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 16 }}>
          <ThemedText type={TextType.SM}>
            {t("utilities.diagnostics.description")}
          </ThemedText>

          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 10,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.diagnostics.device")}
            </ThemedText>
            <DiagnosticRow
              label={t("utilities.diagnostics.model")}
              value={Device.modelName ?? t("utilities.diagnostics.unknown")}
            />
            <DiagnosticRow
              label={t("utilities.diagnostics.manufacturer")}
              value={Device.manufacturer ?? t("utilities.diagnostics.unknown")}
            />
            <DiagnosticRow
              label={t("utilities.diagnostics.type")}
              value={deviceTypeLabel}
            />
            <DiagnosticRow
              label={t("utilities.diagnostics.platform")}
              value={`${Platform.OS} ${Device.osVersion ?? ""}`.trim()}
            />
            <DiagnosticRow
              label={t("utilities.diagnostics.physical-device")}
              value={t(
                Device.isDevice
                  ? "utilities.diagnostics.yes"
                  : "utilities.diagnostics.no",
              )}
            />
          </ThemedView>

          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 10,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.diagnostics.sensors")}
            </ThemedText>
            <ThemedText type={TextType.XSM}>
              {t("utilities.diagnostics.sensor-note")}
            </ThemedText>
            {SENSOR_CHECKS.map(({ id }) => (
              <DiagnosticRow
                key={id}
                label={t(`utilities.diagnostics.sensor.${id}`)}
                value={t(`utilities.diagnostics.status.${sensorStatuses[id]}`)}
                status={sensorStatuses[id]}
              />
            ))}
          </ThemedView>

          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 10,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.L} bold>
              {t("utilities.diagnostics.location")}
            </ThemedText>
            <DiagnosticRow
              label={t("utilities.diagnostics.location-services")}
              value={t(`utilities.diagnostics.status.${locationServices}`)}
              status={locationServices}
            />
            <DiagnosticRow
              label={t("utilities.diagnostics.permission")}
              value={t(
                `utilities.diagnostics.permission-state.${locationPermission}`,
              )}
              status={
                locationPermission === "granted"
                  ? "available"
                  : locationPermission === "error"
                    ? "error"
                    : "unavailable"
              }
            />
            {locationPermission !== "granted" && (
              <TouchableOpacity
                accessibilityRole="button"
                disabled={
                  checking || permissionBusy || locationPermission === "denied"
                }
                onPress={() => void requestLocationPermission()}
                style={{
                  minHeight: 46,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                  borderRadius: 14,
                  backgroundColor: theme.primaryContainer,
                  opacity:
                    checking ||
                    permissionBusy ||
                    locationPermission === "denied"
                      ? 0.6
                      : 1,
                }}
              >
                {permissionBusy && <ActivityIndicator />}
                <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
                  {t("utilities.diagnostics.request-permission")}
                </ThemedText>
              </TouchableOpacity>
            )}
          </ThemedView>

          <TouchableOpacity
            accessibilityRole="button"
            disabled={checking}
            onPress={() => void runDiagnostics()}
            style={{
              minHeight: 52,
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
              borderRadius: 16,
              backgroundColor: theme.primaryContainer,
              opacity: checking ? 0.6 : 1,
            }}
          >
            {checking && <ActivityIndicator />}
            <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
              {t("utilities.diagnostics.run-again")}
            </ThemedText>
          </TouchableOpacity>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

function DiagnosticRow({
  label,
  value,
  status,
}: {
  label: string;
  value: string;
  status?: CheckStatus;
}) {
  const { theme } = useTheme();
  const icon =
    status === "checking"
      ? "time-outline"
      : status === "available"
        ? "checkmark-circle-outline"
        : status === "error"
          ? "warning-outline"
          : status === "unavailable"
            ? "close-circle-outline"
            : null;
  const color =
    status === "available"
      ? theme.primary
      : status === "error" || status === "unavailable"
        ? theme.error
        : theme.onSurfaceVariant;
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        backgroundColor: "transparent",
      }}
    >
      <ThemedText type={TextType.SM} style={{ flex: 1 }}>
        {label}
      </ThemedText>
      <ThemedText type={TextType.SM}>{value}</ThemedText>
      {icon && <Ionicons name={icon} size={18} color={color} />}
    </ThemedView>
  );
}
