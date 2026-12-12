import type { ReactNode } from "react";
import { StyleSheet, type StyleProp, type ViewStyle } from "react-native";
import CommonButton from "@/components/CommonButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import type { FeatureDefinition } from "@/features/featureRegistry";

type Props = {
  features: FeatureDefinition[];
  openFeature: (feature: FeatureDefinition) => void;
  withEntrance: (
    key: string,
    child: ReactNode,
    style?: StyleProp<ViewStyle>,
  ) => ReactNode;
  translate: (key: string) => string;
  pressedBackgroundColor: string;
};

// The dashboard invokes this in section order to assign entrance delays.
export function renderHomeModules({
  features,
  openFeature,
  withEntrance,
  translate,
  pressedBackgroundColor,
}: Props) {
  return (
    <ThemedView>
      {withEntrance(
        "modules-heading",
        <ThemedText type={TextType.L} style={styles.sectionTitle}>
          {translate("home.explore")}
        </ThemedText>,
      )}
      <ThemedView style={styles.shortcutGrid}>
        {features.map((feature) =>
          withEntrance(
            `module:${feature.id}`,
            <CommonButton
              featureId={feature.id}
              iconName={feature.icon}
              text={translate(feature.nameKey)}
              onPress={() => openFeature(feature)}
              variant="secondary"
              style={styles.shortcut}
              animatePress
              animateIcon
              hapticFeedback="light"
              pressCooldownMs={400}
              pressedBackgroundColor={pressedBackgroundColor}
            />,
            styles.moduleCardLayout,
          ),
        )}
      </ThemedView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  sectionTitle: {
    marginTop: 12,
    marginBottom: 2,
  },
  shortcutGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  shortcut: {
    minHeight: 112,
    borderRadius: 20,
  },
  moduleCardLayout: {
    flexBasis: "45%",
    flexGrow: 1,
  },
});
