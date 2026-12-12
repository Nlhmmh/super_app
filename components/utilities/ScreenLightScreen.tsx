import {
  DURATION_OPTIONS,
  MIN_BRIGHTNESS,
  useScreenLight,
} from "@/hooks/utilities/useScreenLight";
import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import Slider from "@react-native-community/slider";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { ActivityIndicator, Switch } from "react-native";
import TouchableOpacity from "@/components/PressedButton";
import CustomButton from "@/components/CustomButton";

function formatPercent(value: number, useBurmese: boolean) {
  const formatted = String(Math.round(value * 100));
  return useBurmese
    ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
    : formatted;
}

export default function ScreenLightScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const useBurmese = i18n.language.toLowerCase().startsWith("my");
  const {
    active,
    available,
    brightness,
    changeBrightness,
    durationMinutes,
    error,
    keepAwake,
    loading,
    remainingSeconds,
    setBrightness,
    setDurationMinutes,
    setKeepAwake,
    starting,
    startLight,
    stopping,
    stopLight,
  } = useScreenLight();

  const formatCountdown = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remaining = seconds % 60;
    const formatted = `${String(minutes).padStart(2, "0")}:${String(remaining).padStart(2, "0")}`;
    return useBurmese
      ? formatted.replace(/[0-9]/g, (digit) => "၀၁၂၃၄၅၆၇၈၉"[Number(digit)])
      : formatted;
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("utilities.screen-light.title")} />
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
              {t("utilities.screen-light.disclosure")}
            </ThemedText>
          </ThemedView>

          <ThemedView
            style={{
              alignItems: "center",
              gap: 12,
              padding: 20,
              borderRadius: 20,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons
              name={active ? "sunny" : "sunny-outline"}
              size={54}
              color={theme.primary}
            />
            <ThemedText type={TextType.XXL} bold>
              {formatCountdown(remainingSeconds)}
            </ThemedText>
            <ThemedText type={TextType.SM}>
              {active
                ? t("utilities.screen-light.active")
                : t("utilities.screen-light.inactive")}
            </ThemedText>
          </ThemedView>

          {loading ? (
            <ActivityIndicator color={theme.primary} />
          ) : available === false ? (
            <ThemedText type={TextType.ERROR}>
              {t("utilities.screen-light.unavailable")}
            </ThemedText>
          ) : (
            <>
              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    justifyContent: "space-between",
                    backgroundColor: "transparent",
                  }}
                >
                  <ThemedText type={TextType.L}>
                    {t("utilities.screen-light.brightness")}
                  </ThemedText>
                  <ThemedText type={TextType.L} bold>
                    {formatPercent(brightness, useBurmese)}%
                  </ThemedText>
                </ThemedView>
                <Slider
                  accessibilityLabel={t("utilities.screen-light.brightness")}
                  disabled={!active}
                  minimumValue={MIN_BRIGHTNESS}
                  maximumValue={1}
                  step={0.05}
                  value={brightness}
                  onValueChange={setBrightness}
                  onSlidingComplete={(value) => void changeBrightness(value)}
                  minimumTrackTintColor={theme.primary}
                  maximumTrackTintColor={theme.outlineVariant}
                  thumbTintColor={theme.primary}
                />
              </ThemedView>

              <ThemedView style={{ gap: 8, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.L}>
                  {t("utilities.screen-light.duration")}
                </ThemedText>
                <ThemedView
                  style={{
                    flexDirection: "row",
                    gap: 8,
                    backgroundColor: "transparent",
                  }}
                >
                  {DURATION_OPTIONS.map((minutes) => (
                    <TouchableOpacity
                      key={minutes}
                      accessibilityRole="radio"
                      accessibilityLabel={t("utilities.screen-light.minutes", {
                        count: minutes,
                      })}
                      accessibilityState={{
                        selected: durationMinutes === minutes,
                        disabled: active || starting,
                        checked: durationMinutes === minutes,
                      }}
                      disabled={active || starting}
                      onPress={() => setDurationMinutes(minutes)}
                      style={{
                        flex: 1,
                        minHeight: 44,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 14,
                        backgroundColor:
                          durationMinutes === minutes
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                        opacity: active || starting ? 0.6 : 1,
                      }}
                    >
                      <ThemedText type={TextType.SM} bold>
                        {t("utilities.screen-light.minutes", {
                          count: minutes,
                        })}
                      </ThemedText>
                    </TouchableOpacity>
                  ))}
                </ThemedView>
              </ThemedView>

              <ThemedView
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingHorizontal: 4,
                  backgroundColor: "transparent",
                }}
              >
                <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                  <ThemedText type={TextType.L}>
                    {t("utilities.screen-light.keep-awake")}
                  </ThemedText>
                  <ThemedText type={TextType.XSM}>
                    {t("utilities.screen-light.keep-awake-description")}
                  </ThemedText>
                </ThemedView>
                <Switch
                  value={keepAwake}
                  onValueChange={setKeepAwake}
                  trackColor={{
                    false: theme.outlineVariant,
                    true: theme.primary,
                  }}
                  thumbColor={theme.surface}
                />
              </ThemedView>
            </>
          )}

          {error !== "" && (
            <ThemedText type={TextType.ERROR}>{error}</ThemedText>
          )}

          <CustomButton
            title={
              stopping
                ? t("utilities.screen-light.restoring")
                : active
                  ? t("utilities.screen-light.stop")
                  : t("utilities.screen-light.start")
            }
            onPress={() => void (active ? stopLight() : startLight())}
            variant={active ? "destructive" : "primary"}
            size="large"
            loading={starting || stopping}
            disabled={loading || available === false}
            selected={active}
          />
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
