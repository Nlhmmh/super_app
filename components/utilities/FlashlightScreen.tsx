import {
  BATTERY_THRESHOLDS,
  DURATION_OPTIONS,
  useFlashlight,
} from "@/hooks/utilities/useFlashlight";
import { Ionicons } from "@expo/vector-icons";
import { CameraView } from "expo-camera";
import { useTranslation } from "react-i18next";
import type { TFunction } from "i18next";
import { ActivityIndicator, Alert, Switch, TextInput } from "react-native";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import CustomButton from "@/components/CustomButton";
import { useTheme } from "@/theme/ThemeContext";

function formatDuration(seconds: number, t: TFunction) {
  if (seconds < 60)
    return t("utilities.flashlight.seconds", { count: seconds });
  return t("utilities.flashlight.minutes", { count: Math.ceil(seconds / 60) });
}

export default function FlashlightScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const {
    active,
    busy,
    cameraSessionId,
    cameraTorchEnabled,
    customMinutes,
    error,
    flashlightActive,
    handleCameraError,
    handleCameraReady,
    loading,
    permission,
    preferences,
    remainingSeconds,
    saveCustomDuration,
    selectDuration,
    setCustomMinutes,
    sosActive,
    start,
    toggle,
    updatePreferences,
  } = useFlashlight();

  const confirmSos = () => {
    Alert.alert(
      t("utilities.flashlight.sos-warning-title"),
      t("utilities.flashlight.sos-warning"),
      [
        { text: t("utilities.flashlight.cancel"), style: "cancel" },
        {
          text: t("utilities.flashlight.start-sos"),
          style: "destructive",
          onPress: () => void start(true),
        },
      ],
    );
  };

  const formatCountdown = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      {cameraSessionId !== null && (
        <CameraView
          accessibilityElementsHidden
          key={cameraSessionId}
          active
          enableTorch={cameraTorchEnabled}
          facing="back"
          importantForAccessibility="no-hide-descendants"
          onCameraReady={() => handleCameraReady(cameraSessionId)}
          onMountError={(event) => handleCameraError(cameraSessionId, event)}
          pointerEvents="none"
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            width: 1,
            height: 1,
            opacity: 0,
            zIndex: -1,
          }}
        />
      )}
      <BackBtnWithTitle title={t("utilities.flashlight.title")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 16 }}>
          <ThemedView
            style={{
              padding: 16,
              borderRadius: 18,
              gap: 8,
              backgroundColor: theme.surfaceVariant,
            }}
          >
            <ThemedText type={TextType.SM}>
              {t("utilities.flashlight.disclosure")}
            </ThemedText>
            <ThemedText type={TextType.XSM}>
              {t("utilities.flashlight.camera-note")}
            </ThemedText>
          </ThemedView>
          <ThemedView
            style={{
              alignItems: "center",
              gap: 12,
              padding: 24,
              borderRadius: 20,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons
              name={flashlightActive ? "flashlight" : "flashlight-outline"}
              size={60}
              color={flashlightActive ? theme.primary : theme.onSurfaceVariant}
            />
            <ThemedText type={TextType.XXL} bold>
              {sosActive
                ? t("utilities.flashlight.sos-active")
                : active
                  ? formatCountdown(remainingSeconds)
                  : t("utilities.flashlight.off")}
            </ThemedText>
            {sosActive && (
              <ThemedText type={TextType.SM}>
                {t("utilities.flashlight.auto-off-in", {
                  duration: formatCountdown(remainingSeconds),
                })}
              </ThemedText>
            )}
            <ThemedText type={TextType.SM}>
              {flashlightActive
                ? t("utilities.flashlight.on")
                : t("utilities.flashlight.off")}
            </ThemedText>
          </ThemedView>
          {loading ? (
            <ActivityIndicator color={theme.primary} />
          ) : (
            <>
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>
                  {t("utilities.flashlight.duration")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    backgroundColor: "transparent",
                  }}
                >
                  {DURATION_OPTIONS.map((seconds) => (
                    <TouchableOpacity
                      key={seconds}
                      accessibilityRole="radio"
                      accessibilityLabel={formatDuration(seconds, t)}
                      accessibilityState={{
                        selected: preferences.durationSeconds === seconds,
                        disabled: flashlightActive || busy,
                        checked: preferences.durationSeconds === seconds,
                      }}
                      disabled={flashlightActive || busy}
                      onPress={() => selectDuration(seconds)}
                      style={{
                        minHeight: 44,
                        minWidth: 68,
                        paddingHorizontal: 12,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor:
                          preferences.durationSeconds === seconds
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                      }}
                    >
                      <ThemedText type={TextType.SM} bold>
                        {formatDuration(seconds, t)}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    gap: 8,
                    alignItems: "center",
                    backgroundColor: "transparent",
                  }}
                >
                  <TextInput
                    value={customMinutes}
                    onChangeText={setCustomMinutes}
                    keyboardType="number-pad"
                    accessibilityLabel={t(
                      "utilities.flashlight.custom-minutes",
                    )}
                    editable={!flashlightActive && !busy}
                    placeholder={t("utilities.flashlight.custom-minutes")}
                    placeholderTextColor={theme.onSurfaceVariant}
                    style={{
                      flex: 1,
                      minHeight: 44,
                      color: theme.onSurface,
                      borderColor: theme.outlineVariant,
                      borderWidth: 1,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                    }}
                  />
                  <CustomButton
                    title={t("utilities.flashlight.set-custom")}
                    onPress={saveCustomDuration}
                    variant="secondary"
                    size="small"
                    disabled={flashlightActive || busy}
                  />
                </ThemedView>
              </ThemedView>
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L} bold>
                  {t("utilities.flashlight.low-battery-threshold")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    flexWrap: "wrap",
                    gap: 8,
                    backgroundColor: "transparent",
                  }}
                >
                  {BATTERY_THRESHOLDS.map((threshold) => (
                    <TouchableOpacity
                      key={threshold}
                      accessibilityRole="radio"
                      accessibilityLabel={
                        threshold === 0
                          ? t("utilities.flashlight.disabled")
                          : `${threshold}%`
                      }
                      accessibilityState={{
                        selected: preferences.lowBatteryThreshold === threshold,
                        checked: preferences.lowBatteryThreshold === threshold,
                      }}
                      onPress={() =>
                        updatePreferences({ lowBatteryThreshold: threshold })
                      }
                      style={{
                        minHeight: 44,
                        minWidth: 60,
                        paddingHorizontal: 12,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor:
                          preferences.lowBatteryThreshold === threshold
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                      }}
                    >
                      <ThemedText type={TextType.SM} bold>
                        {threshold === 0
                          ? t("utilities.flashlight.disabled")
                          : `${threshold}%`}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
              </ThemedView>
              <PreferenceSwitch
                label={t("utilities.flashlight.keep-awake")}
                value={preferences.keepAwake}
                theme={theme}
                onValueChange={(keepAwake) => updatePreferences({ keepAwake })}
              />
              <PreferenceSwitch
                label={t("utilities.flashlight.haptics")}
                value={preferences.haptics}
                theme={theme}
                onValueChange={(haptics) => updatePreferences({ haptics })}
              />
            </>
          )}
          {error !== "" && (
            <ThemedText type={TextType.ERROR}>{error}</ThemedText>
          )}
          {!permission?.granted && !loading && (
            <ThemedText type={TextType.XSM}>
              {t("utilities.flashlight.permission-note")}
            </ThemedText>
          )}
          <CustomButton
            title={
              flashlightActive
                ? t("utilities.flashlight.stop")
                : busy
                  ? t("utilities.flashlight.starting")
                  : t("utilities.flashlight.start")
            }
            onPress={toggle}
            variant={flashlightActive ? "destructive" : "primary"}
            size="large"
            loading={busy}
            disabled={loading}
            selected={flashlightActive}
          />
          <CustomButton
            title={t("utilities.flashlight.sos")}
            onPress={confirmSos}
            variant="secondary"
            disabled={loading || busy || flashlightActive}
          />
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}

function PreferenceSwitch({
  label,
  value,
  theme,
  onValueChange,
}: {
  label: string;
  value: boolean;
  theme: ReturnType<typeof useTheme>["theme"];
  onValueChange: (value: boolean) => void;
}) {
  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        paddingHorizontal: 4,
        backgroundColor: "transparent",
      }}
    >
      <ThemedText type={TextType.L}>{label}</ThemedText>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: theme.outlineVariant, true: theme.primary }}
        thumbColor={theme.surface}
      />
    </ThemedView>
  );
}
