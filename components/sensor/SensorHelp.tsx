import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import TouchableOpacity from "@/components/PressedButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useState, type ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import {
  Modal,
  Pressable,
  ScrollView,
  useWindowDimensions,
  View,
} from "react-native";

type ToolIconName = ComponentProps<typeof Ionicons>["name"];
type GuideSectionKey =
  | "overview"
  | "use-cases"
  | "steps"
  | "measurements"
  | "accuracy"
  | "limitations";

const TOOL_ICONS: Record<string, ToolIconName> = {
  compass: "compass-outline",
  level: "git-compare-outline",
  inclinometer: "phone-portrait-outline",
  motion: "walk-outline",
  vibration: "pulse-outline",
  magnetic: "magnet-outline",
  light: "sunny-outline",
  gps: "navigate-outline",
  speedometer: "speedometer-outline",
  distance: "trail-sign-outline",
  altimeter: "airplane-outline",
  sound: "mic-outline",
  steps: "walk-outline",
  barometer: "speedometer-outline",
  rotation: "sync-outline",
};

const GUIDE_SECTIONS: {
  key: GuideSectionKey;
  icon: ToolIconName;
}[] = [
  { key: "overview", icon: "information-circle-outline" },
  { key: "use-cases", icon: "briefcase-outline" },
  { key: "steps", icon: "list-outline" },
  { key: "measurements", icon: "analytics-outline" },
  { key: "accuracy", icon: "bulb-outline" },
  { key: "limitations", icon: "warning-outline" },
];

export default function SensorHelp({
  tool,
  title,
}: {
  tool: string;
  title: string;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const close = () => setVisible(false);
  const guidePrefix = `sensor.help.guides.${tool}`;

  return (
    <>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={t("sensor.help.open")}
        accessibilityHint={t("sensor.help.open-hint")}
        hitSlop={8}
        onPress={() => setVisible(true)}
        style={{
          width: 42,
          height: 42,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 21,
          backgroundColor: theme.primaryContainer,
        }}
      >
        <Ionicons
          name="help-circle-outline"
          size={24}
          color={theme.onPrimaryContainer}
        />
      </TouchableOpacity>

      <Modal
        visible={visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={close}
      >
        <View
          style={{
            flex: 1,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: 16,
            paddingVertical: 24,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("sensor.help.close")}
            onPress={close}
            style={{
              position: "absolute",
              top: 0,
              right: 0,
              bottom: 0,
              left: 0,
              backgroundColor: "rgba(0,0,0,0.56)",
            }}
          />
          <ThemedView
            accessibilityViewIsModal
            style={{
              width: Math.min(width - 32, 560),
              maxHeight: height * 0.9,
              overflow: "hidden",
              borderRadius: 24,
              backgroundColor: theme.surface,
              borderWidth: 1,
              borderColor: theme.outlineVariant,
              elevation: 12,
              shadowColor: theme.shadow,
              shadowOpacity: 0.28,
              shadowRadius: 16,
              shadowOffset: { width: 0, height: 8 },
            }}
          >
            <ThemedView
              style={{
                minHeight: 64,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
                paddingLeft: 18,
                paddingRight: 12,
                borderBottomWidth: 1,
                borderBottomColor: theme.outlineVariant,
              }}
            >
              <ThemedView style={{ flex: 1, backgroundColor: "transparent" }}>
                <ThemedText type={TextType.XL} bold numberOfLines={2}>
                  {t("sensor.help.title", { tool: title })}
                </ThemedText>
              </ThemedView>
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel={t("sensor.help.close")}
                onPress={close}
                style={{
                  width: 42,
                  height: 42,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 21,
                  backgroundColor: theme.surfaceVariant,
                }}
              >
                <Ionicons
                  name="close"
                  size={24}
                  color={theme.onSurfaceVariant}
                />
              </TouchableOpacity>
            </ThemedView>

            <ScrollView
              contentContainerStyle={{ padding: 16, gap: 12 }}
              showsVerticalScrollIndicator
            >
              <SensorHelpIllustration tool={tool} />
              {GUIDE_SECTIONS.map((section) => (
                <GuideSection
                  key={section.key}
                  icon={section.icon}
                  title={t(`sensor.help.sections.${section.key}`)}
                  content={t(`${guidePrefix}.${section.key}`)}
                  numbered={section.key === "steps"}
                  bulleted={
                    section.key === "use-cases" ||
                    section.key === "accuracy" ||
                    section.key === "limitations"
                  }
                />
              ))}
            </ScrollView>
          </ThemedView>
        </View>
      </Modal>
    </>
  );
}

function SensorHelpIllustration({ tool }: { tool: string }) {
  const { t } = useTranslation();
  const { theme } = useTheme();

  return (
    <ThemedView
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 14,
        padding: 14,
        borderRadius: 18,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <View
        accessible={false}
        style={{
          width: 70,
          height: 70,
          alignItems: "center",
          justifyContent: "center",
          borderRadius: 18,
          backgroundColor: theme.primaryContainer,
        }}
      >
        {tool === "level" ? (
          <View
            style={{
              width: 54,
              height: 24,
              alignItems: "center",
              justifyContent: "center",
              borderWidth: 3,
              borderColor: theme.onPrimaryContainer,
              borderRadius: 14,
            }}
          >
            <View
              style={{
                position: "absolute",
                width: 3,
                height: 12,
                backgroundColor: theme.onPrimaryContainer,
              }}
            />
            <View
              style={{
                position: "absolute",
                left: 18,
                width: 14,
                height: 14,
                borderRadius: 7,
                backgroundColor: theme.primary,
              }}
            />
          </View>
        ) : tool === "inclinometer" ? (
          <View style={{ alignItems: "center", justifyContent: "center" }}>
            <View
              style={{
                position: "absolute",
                bottom: 4,
                width: 52,
                height: 2,
                backgroundColor: theme.onPrimaryContainer,
              }}
            />
            <Ionicons
              name="phone-portrait-outline"
              size={42}
              color={theme.onPrimaryContainer}
              style={{ transform: [{ rotate: "12deg" }] }}
            />
          </View>
        ) : (
          <Ionicons
            name={TOOL_ICONS[tool] ?? "help-circle-outline"}
            size={38}
            color={theme.onPrimaryContainer}
          />
        )}
      </View>
      <ThemedText
        type={TextType.SM}
        style={{ flex: 1, color: theme.onSurfaceVariant, lineHeight: 22 }}
      >
        {t(`sensor.tool.${tool}.description`)}
      </ThemedText>
    </ThemedView>
  );
}

function GuideSection({
  icon,
  title,
  content,
  numbered,
  bulleted,
}: {
  icon: ToolIconName;
  title: string;
  content: string;
  numbered: boolean;
  bulleted: boolean;
}) {
  const { theme } = useTheme();
  const lines = content
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <ThemedView
      style={{
        padding: 14,
        gap: 10,
        borderRadius: 18,
        backgroundColor: theme.surfaceVariant,
      }}
    >
      <ThemedView
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: 8,
          backgroundColor: "transparent",
        }}
      >
        <Ionicons
          name={icon}
          size={20}
          color={numbered ? theme.primary : theme.onSurfaceVariant}
        />
        <ThemedText type={TextType.M} bold>
          {title}
        </ThemedText>
      </ThemedView>
      <ThemedView style={{ gap: 9, backgroundColor: "transparent" }}>
        {lines.map((line, index) =>
          numbered || bulleted ? (
            <ThemedView
              key={`${index}-${line}`}
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                gap: 9,
                backgroundColor: "transparent",
              }}
            >
              <ThemedView
                style={{
                  width: 24,
                  height: 24,
                  alignItems: "center",
                  justifyContent: "center",
                  borderRadius: 12,
                  backgroundColor: numbered
                    ? theme.primaryContainer
                    : theme.surface,
                }}
              >
                <ThemedText type={TextType.XSM} bold>
                  {numbered ? index + 1 : "•"}
                </ThemedText>
              </ThemedView>
              <ThemedText
                type={TextType.SM}
                style={{ flex: 1, lineHeight: 22, color: theme.textTint }}
              >
                {line}
              </ThemedText>
            </ThemedView>
          ) : (
            <ThemedText
              key={`${index}-${line}`}
              type={TextType.SM}
              style={{ lineHeight: 22, color: theme.textTint }}
            >
              {line}
            </ThemedText>
          ),
        )}
      </ThemedView>
    </ThemedView>
  );
}
