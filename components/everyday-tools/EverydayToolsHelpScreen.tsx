import {
  ActionButton,
  Panel,
  ScreenShell,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { Linking, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";

export default function EverydayToolsHelpScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  return (
    <ScreenShell title={t("everydayTools.helpTitle")} showHelp={false}>
      <ScrollView contentContainerStyle={commonStyles.content}>
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.helpIntro")}
          </ThemedText>
        </Panel>
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.help.currencyTitle")}
          </ThemedText>
          <ThemedText type={TextType.M}>
            {t("everydayTools.help.currencyDescription")}
          </ThemedText>
          <ActionButton
            label={t("everydayTools.currency.providerAttribution")}
            icon="open-outline"
            variant="secondary"
            onPress={() =>
              void Linking.openURL("https://www.exchangerate-api.com/docs/free")
            }
          />
        </Panel>
        <Panel>
          <ThemedText type={TextType.L} bold>
            {t("everydayTools.help.worldClockTitle")}
          </ThemedText>
          <ThemedText type={TextType.M}>
            {t("everydayTools.help.worldClockDescription")}
          </ThemedText>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.worldClock.cityDataCredit")}
          </ThemedText>
          <ActionButton
            label="GeoNames license (CC BY 4.0)"
            icon="open-outline"
            variant="secondary"
            onPress={() =>
              void Linking.openURL(
                "https://creativecommons.org/licenses/by/4.0/",
              )
            }
          />
        </Panel>
      </ScrollView>
    </ScreenShell>
  );
}
