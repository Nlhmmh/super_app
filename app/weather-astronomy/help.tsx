import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useTranslation } from "react-i18next";

export default function WeatherAstronomyHelp() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const sections = [
    ["weatherData", "weatherDataHelp"],
    ["solarHelpTitle", "solarHelp"],
    ["moonHelpTitle", "moonHelp"],
    ["locationHelpTitle", "locationHelp"],
    ["offlineHelpTitle", "offlineHelp"],
  ] as const;

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("weatherAstronomy.help")} />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          {sections.map(([titleKey, contentKey]) => (
            <ThemedView key={titleKey} style={{ borderRadius: 18, borderWidth: 1, borderColor: theme.outlineVariant, backgroundColor: theme.surface, padding: 14, gap: 6 }}>
              <ThemedText type={TextType.L} bold>{t(`weatherAstronomy.${titleKey}`)}</ThemedText>
              <ThemedText style={{ lineHeight: 22 }}>{t(`weatherAstronomy.${contentKey}`)}</ThemedText>
            </ThemedView>
          ))}
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
