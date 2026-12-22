import { memo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import CustomButton from "@/components/CustomButton";
import { TextType } from "@/components/ThemedText";
import type { FeatureDefinition } from "@/features/featureRegistry";
import HomeToolChip from "./HomeToolChip";
import { HomeSectionHeader } from "./homeShared";

/** Saved favourites in their saved order; management stays on /favourites. */
function FavouriteToolsSection({
  favourites,
  onOpenFeature,
  onManage,
}: {
  favourites: FeatureDefinition[];
  onOpenFeature: (feature: FeatureDefinition) => void;
  onManage: () => void;
}) {
  const { t } = useTranslation();
  return (
    <View style={styles.section}>
      <HomeSectionHeader
        title={t("featurePreferences.favouriteTools")}
        action={
          <CustomButton
            title={t("featurePreferences.manage")}
            textType={TextType.SM}
            size="small"
            variant="tertiary"
            hapticFeedback="light"
            pressCooldownMs={400}
            accessibilityLabel={t("featurePreferences.manageFavourites")}
            onPress={onManage}
          />
        }
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.list}
      >
        {favourites.map((feature) => (
          <HomeToolChip
            key={feature.id}
            feature={feature}
            tone="favourite"
            onOpenFeature={onOpenFeature}
          />
        ))}
      </ScrollView>
    </View>
  );
}

export default memo(FavouriteToolsSection);

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  list: {
    gap: 8,
    paddingRight: 16,
  },
});
