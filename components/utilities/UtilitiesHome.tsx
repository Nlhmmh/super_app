import BackBtnWithTitle from "@/components/BackBtnWithTitle";
import CustomScrollView from "@/components/CustomScrollView";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useTranslation } from "react-i18next";
import TouchableOpacity from "@/components/PressedButton";
import { useFeatureUsage } from "@/features/useFeatureUsage";
import HeaderActionButton from "@/components/HeaderActionButton";

export default function UtilitiesHome() {
  useFeatureUsage("utilities");
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <BackBtnWithTitle
        title={t("utilities.title")}
        rightElement={
          <HeaderActionButton
            icon="help-circle-outline"
            accessibilityLabel={t("utilities.help.title")}
            onPress={() => router.push("/utilities/help")}
          />
        }
      />
      <CustomScrollView>
        <ThemedView style={{ padding: 16, gap: 12 }}>
          <ThemedText type={TextType.SM}>
            {t("utilities.description")}
          </ThemedText>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.phone-info.title")}
            onPress={() => router.push("/utilities/phone-info")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="phone-portrait-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.phone-info.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.phone-info.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.network.title")}
            onPress={() => router.push("/utilities/network")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="globe-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.network.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.network.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.speed-test.title")}
            onPress={() => router.push("/utilities/speed-test")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="speedometer-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.speed-test.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.speed-test.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.battery.title")}
            onPress={() => router.push("/utilities/battery")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="battery-charging-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.battery.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.battery.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.diagnostics.title")}
            onPress={() => router.push("/utilities/diagnostics")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="hardware-chip-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.diagnostics.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.diagnostics.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.flashlight.title")}
            onPress={() => router.push("/utilities/flashlight")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="flashlight-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.flashlight.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.flashlight.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel={t("utilities.screen-light.title")}
            onPress={() => router.push("/utilities/screen-light")}
            style={{
              minHeight: 112,
              flexDirection: "row",
              alignItems: "center",
              gap: 14,
              padding: 18,
              borderRadius: 20,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              backgroundColor: theme.surface,
            }}
          >
            <ThemedView
              style={{
                width: 52,
                height: 52,
                alignItems: "center",
                justifyContent: "center",
                borderRadius: 18,
                backgroundColor: theme.primaryContainer,
              }}
            >
              <Ionicons
                name="sunny-outline"
                size={27}
                color={theme.onPrimaryContainer}
              />
            </ThemedView>
            <ThemedView
              style={{ flex: 1, gap: 4, backgroundColor: "transparent" }}
            >
              <ThemedText type={TextType.L} bold>
                {t("utilities.screen-light.title")}
              </ThemedText>
              <ThemedText type={TextType.SM}>
                {t("utilities.screen-light.short-description")}
              </ThemedText>
            </ThemedView>
            <Ionicons
              name="chevron-forward"
              size={20}
              color={theme.onSurfaceVariant}
            />
          </TouchableOpacity>
        </ThemedView>
      </CustomScrollView>
    </ThemedView>
  );
}
