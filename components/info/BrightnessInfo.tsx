import InfoCard from "@/components/info/InfoCard";
import InfoSection from "@/components/info/InfoSection";
import { useTheme } from "@/theme/ThemeContext";
import { askBrightnessPermission } from "@/utils/permission";
import Slider from "@react-native-community/slider";
import * as Brightness from "expo-brightness";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { TextType, ThemedText } from "../ThemedText";

const BrightnessInfo = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const [brightnessLevel, setBrightnessLevel] = useState<number | null>(null);
  const [brightnessMode, setBrightnessMode] = useState(
    Brightness.BrightnessMode.UNKNOWN,
  );
  const [brightnessReady, setBrightnessReady] = useState(false);
  const [brightnessError, setBrightnessError] = useState<
    "read" | "change" | null
  >(null);

  useEffect(() => {
    let active = true;
    const loadBrightness = async () => {
      try {
        await askBrightnessPermission({
          alertTitle: t("info.permission-needed"),
          alertMessage: t("info.brightness-permission"),
        });
        const [level, mode] = await Promise.all([
          Brightness.getSystemBrightnessAsync(),
          Brightness.getSystemBrightnessModeAsync(),
        ]);
        if (!active) return;
        setBrightnessLevel(level);
        setBrightnessMode(mode);
      } catch (error) {
        console.error("Failed to load system brightness:", error);
        if (active) setBrightnessError("read");
      } finally {
        if (active) setBrightnessReady(true);
      }
    };
    void loadBrightness();
    return () => {
      active = false;
    };
  }, [t]);

  const formatBrightnessLevel = () => {
    return brightnessLevel === null
      ? t("info.unknown")
      : `${Math.round(brightnessLevel * 100)}%`;
  };

  const formatBrightnessMode = () => {
    switch (brightnessMode) {
      case Brightness.BrightnessMode.AUTOMATIC:
        return t("info.automatic");
      case Brightness.BrightnessMode.MANUAL:
        return t("info.manual");
      default:
        return t("info.unknown");
    }
  };

  useEffect(() => {
    if (!brightnessReady || brightnessLevel === null) return;
    void Brightness.setBrightnessAsync(brightnessLevel)
      .then(() => setBrightnessError(null))
      .catch((error) => {
        console.error("Failed to set screen brightness:", error);
        setBrightnessError("change");
      });
  }, [brightnessLevel, brightnessReady]);

  return (
    <InfoSection title={t("info.brightness-info")} icon="sunny-outline">
      <InfoCard
        title={t("info.current-brightness-level")}
        info={formatBrightnessLevel()}
      />
      <InfoCard
        title={t("info.current-brightness-mode")}
        info={formatBrightnessMode()}
      />

      {brightnessError && (
        <ThemedText type={TextType.ERROR}>
          {t(
            brightnessError === "read"
              ? "info.brightness-read-error"
              : "info.brightness-change-error",
          )}
        </ThemedText>
      )}

      <Slider
        minimumValue={0}
        maximumValue={1}
        value={brightnessLevel ?? 0}
        disabled={!brightnessReady || brightnessLevel === null}
        onValueChange={setBrightnessLevel}
        step={0.1}
        style={{ height: 24 }}
        minimumTrackTintColor={theme.onSecondaryContainer}
        maximumTrackTintColor={theme.onSecondaryContainer}
        thumbTintColor={theme.onSecondaryContainer}
      />
    </InfoSection>
  );
};

export default BrightnessInfo;
