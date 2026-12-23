import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import { useTranslation } from "react-i18next";
import { ScrollView, StyleSheet } from "react-native";

const featureSections = [
  {
    icon: "radio-outline",
    titleKey: "about.features.radio.title",
    descriptionKey: "about.features.radio.description",
  },
  {
    icon: "musical-notes-outline",
    titleKey: "about.features.music.title",
    descriptionKey: "about.features.music.description",
  },
  {
    icon: "film-outline",
    titleKey: "about.features.media-tools.title",
    descriptionKey: "about.features.media-tools.description",
  },
  {
    icon: "sparkles-outline",
    titleKey: "about.features.ai-assistant.title",
    descriptionKey: "about.features.ai-assistant.description",
  },
  {
    icon: "calendar-outline",
    titleKey: "about.features.calendar.title",
    descriptionKey: "about.features.calendar.description",
  },
  {
    icon: "partly-sunny-outline",
    titleKey: "about.features.weather.title",
    descriptionKey: "about.features.weather.description",
  },
  {
    icon: "time-outline",
    titleKey: "about.features.everyday-tools.title",
    descriptionKey: "about.features.everyday-tools.description",
  },
  {
    icon: "fitness-outline",
    titleKey: "about.features.health-lifestyle.title",
    descriptionKey: "about.features.health-lifestyle.description",
  },
  {
    icon: "phone-portrait-outline",
    titleKey: "about.features.device-tools.title",
    descriptionKey: "about.features.device-tools.description",
  },
  {
    icon: "compass-outline",
    titleKey: "about.features.sensors.title",
    descriptionKey: "about.features.sensors.description",
  },
  {
    icon: "options-outline",
    titleKey: "about.features.personalization.title",
    descriptionKey: "about.features.personalization.description",
  },
] as const;

// Version comes from app.json via the embedded Expo config, so it stays in sync with releases.
const appVersion = Constants.expoConfig?.version;

const AboutPage = () => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle title={t("settings.about")} />
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <ThemedView
          style={{
            minHeight: 208,
            justifyContent: "center",
            overflow: "hidden",
            borderRadius: 28,
            padding: 24,
            backgroundColor: theme.primaryContainer,
            ...commonStyles.lightShadow,
          }}
        >
          <ThemedView
            style={{
              position: "absolute",
              width: 180,
              height: 180,
              borderRadius: 90,
              right: -66,
              top: -68,
              backgroundColor: theme.onPrimaryContainer,
              opacity: 0.06,
            }}
          />
          <ThemedView
            style={{
              width: 60,
              height: 60,
              borderRadius: 20,
              alignItems: "center",
              justifyContent: "center",
              marginBottom: 18,
              backgroundColor: theme.surface,
            }}
          >
            <Ionicons name="apps" size={30} color={theme.onPrimaryContainer} />
          </ThemedView>
          <ThemedText type={TextType.XXL} bold style={{ lineHeight: 34 }}>
            {t("general.app-name")}
          </ThemedText>
          <ThemedText
            style={{
              marginTop: 6,
              opacity: 0.8,
            }}
          >
            {t("about.tagline")}
          </ThemedText>
        </ThemedView>

        <ThemedText
          type={TextType.L}
          style={{ marginTop: 28, marginBottom: 8 }}
        >
          {t("about.motivation-title")}
        </ThemedText>
        <ThemedText
          style={{
            color: theme.onSecondaryContainer,
            lineHeight: 23,
            marginBottom: 12,
          }}
        >
          {t("about.motivation-description")}
        </ThemedText>

        <ThemedText type={TextType.L} style={{ marginTop: 12, marginBottom: 12 }}>
          {t("about.features-title")}
        </ThemedText>
        <ThemedView style={{ gap: 10 }}>
          {featureSections.map((feature) => (
            <ThemedView
              key={feature.titleKey}
              style={[
                styles.featureCard,
                {
                  borderColor: theme.outlineVariant,
                  backgroundColor: theme.surface,
                  ...commonStyles.lightShadow,
                },
              ]}
            >
              <ThemedView
                style={[
                  styles.featureIcon,
                  { backgroundColor: theme.secondaryContainer },
                ]}
              >
                <Ionicons
                  name={feature.icon}
                  size={22}
                  color={theme.onSecondaryContainer}
                />
              </ThemedView>
              <ThemedView style={styles.featureText}>
                <ThemedText bold>{t(feature.titleKey)}</ThemedText>
                <ThemedText
                  type={TextType.SM}
                  style={{
                    color: theme.onSecondaryContainer,
                    lineHeight: 20,
                  }}
                >
                  {t(feature.descriptionKey)}
                </ThemedText>
              </ThemedView>
            </ThemedView>
          ))}
        </ThemedView>

        <ThemedText
          type={TextType.L}
          style={{ marginTop: 28, marginBottom: 12 }}
        >
          {t("about.app-details")}
        </ThemedText>
        <ThemedView
          style={{
            borderWidth: 1,
            borderColor: theme.outlineVariant,
            borderRadius: 20,
            paddingHorizontal: 16,
            backgroundColor: theme.surface,
            ...commonStyles.lightShadow,
          }}
        >
          <ThemedView style={styles.detailRow}>
            <ThemedView
              style={[
                styles.detailIcon,
                { backgroundColor: theme.secondaryContainer },
              ]}
            >
              <Ionicons
                name="information-circle-outline"
                size={22}
                color={theme.onSecondaryContainer}
              />
            </ThemedView>
            <ThemedView style={styles.detailText}>
              <ThemedText type={TextType.SM}>
                {t("about.app-version")}
              </ThemedText>
              <ThemedText bold>
                {appVersion ?? t("about.app-version-unavailable")}
              </ThemedText>
            </ThemedView>
          </ThemedView>
          <ThemedView
            style={{
              height: StyleSheet.hairlineWidth,
              marginLeft: 52,
              backgroundColor: theme.outlineVariant,
            }}
          />
          <ThemedView style={styles.detailRow}>
            <ThemedView
              style={[
                styles.detailIcon,
                { backgroundColor: theme.tertiaryContainer },
              ]}
            >
              <Ionicons
                name="heart-outline"
                size={22}
                color={theme.onTertiaryContainer}
              />
            </ThemedView>
            <ThemedView style={styles.detailText}>
              <ThemedText type={TextType.SM}>
                {t("about.developed-by")}
              </ThemedText>
              <ThemedText bold>Nlhmmh</ThemedText>
            </ThemedView>
          </ThemedView>
        </ThemedView>
      </ScrollView>
    </ThemedView>
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 20,
    paddingBottom: 36,
    gap: 4,
  },
  detailRow: {
    minHeight: 78,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  detailIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  detailText: {
    flex: 1,
    gap: 1,
  },
  featureCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 14,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
  },
  featureIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: {
    flex: 1,
    gap: 5,
    paddingTop: 1,
  },
});

export default AboutPage;
