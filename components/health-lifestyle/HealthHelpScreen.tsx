import { TextType, ThemedText } from "@/components/ThemedText";
import {
  HealthCard,
  HealthHeading,
  HealthNotice,
  HealthPage,
} from "./HealthUI";
import { useTranslation } from "react-i18next";

const HELP_SECTIONS = [
  "bmi",
  "bmiLimitations",
  "bmiReferences",
  "bmr",
  "tdee",
  "activity",
  "calorieTargets",
  "macros",
  "privacy",
] as const;

export default function HealthHelpScreen() {
  const { t } = useTranslation();
  return (
    <HealthPage title={t("healthLifestyle.helpTitle")} showSettings>
      <HealthNotice>{t("healthLifestyle.disclaimer")}</HealthNotice>
      {HELP_SECTIONS.map((section) => (
        <HealthCard key={section}>
          <HealthHeading>
            {t(`healthLifestyle.help.${section}.title`)}
          </HealthHeading>
          <ThemedText type={TextType.SM}>
            {t(`healthLifestyle.help.${section}.body`)}
          </ThemedText>
        </HealthCard>
      ))}
    </HealthPage>
  );
}
