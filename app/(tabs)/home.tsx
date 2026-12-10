import CommonButton from "@/components/CommonButton";
import CustomButton from "@/components/CustomButton";
import IconButton from "@/components/IconButton";
import Pad from "@/components/Pad";
import TrackPlayer from "@/components/radio/TrackPlayer";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { Ionicons } from "@expo/vector-icons";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useIsFocused } from "expo-router";
import TouchableOpacity from "@/components/PressedButton";
import ScrollReveal from "@/components/animations/ScrollReveal";
import { useHomeScrollOffset } from "@/contexts/HomeScrollContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { triggerHapticFeedback } from "@/utils/haptics";
import {
  getStaggerDelay,
  motion,
  resolveMotionPreferences,
} from "@/theme/motion";
import {
  AppState,
  ScrollView,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeInUp,
  FadeOutDown,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useHomePage } from "@/hooks/useHomePage";
import StaggeredEntrance from "@/components/animations/StaggeredEntrance";
import type { DashboardSection } from "@/features/featurePreferences";

export default function HomePage() {
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const { theme } = useTheme();
  const insets = useSafeAreaInsets();
  const commonStyles = useCommonStyles();
  const {
    hapticsEnabled,
    hapticsReady,
    reducedMotion,
    motionPreferences,
  } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const contextualScrollOffset = useHomeScrollOffset();
  const localScrollOffset = useSharedValue(0);
  const scrollOffset = contextualScrollOffset ?? localScrollOffset;
  const scrollViewRef =
    useRef<React.ElementRef<typeof Animated.ScrollView>>(null);
  const lastScrollToTopPress = useRef(0);
  const {
    username,
    currentTrack,
    dashboard,
    preferencesLoaded,
    favourites,
    recent,
    modules,
    weather,
    openFeature,
    openWeather,
    openSearch,
    manageFavourites,
    clearRecent,
    openUsefulApp,
  } = useHomePage();
  const [entranceActive, setEntranceActive] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const [showScrollToTop, setShowScrollToTop] = useState(false);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollOffset.value = event.contentOffset.y;
    },
  });
  const setScrollToTopVisibility = useCallback((visible: boolean) => {
    setShowScrollToTop(visible);
  }, []);
  useAnimatedReaction(
    () => scrollOffset.value >= motion.scroll.scrollToTopThreshold,
    (visible, wasVisible) => {
      if (visible !== wasVisible) {
        runOnJS(setScrollToTopVisibility)(visible);
      }
    },
    [setScrollToTopVisibility],
  );
  const profileCardMotionStyle = useAnimatedStyle(() => {
    const collapse = motionSettings.collapsingHeader
      ? Math.min(scrollOffset.value / motion.scroll.collapseDistance, 1)
      : 0;
    return {
      opacity: 1 - collapse * 0.12,
      transform: [{ scale: 1 - collapse * 0.035 }],
    };
  }, [motionSettings.collapsingHeader]);
  const profileImageMotionStyle = useAnimatedStyle(() => {
    const collapse = motionSettings.collapsingHeader
      ? Math.min(scrollOffset.value / motion.scroll.collapseDistance, 1)
      : 0;
    return { transform: [{ scale: 1 - collapse * 0.25 }] };
  }, [motionSettings.collapsingHeader]);
  const profileCopyMotionStyle = useAnimatedStyle(() => {
    const collapse = motionSettings.collapsingHeader
      ? Math.min(scrollOffset.value / motion.scroll.collapseDistance, 1)
      : 0;
    return { opacity: 1 - collapse * 0.2 };
  }, [motionSettings.collapsingHeader]);
  const scrollToTopMotionStyle = useAnimatedStyle(() => {
    if (motionSettings.transitionDuration === 0) {
      return {
        opacity:
          scrollOffset.value >= motion.scroll.scrollToTopThreshold ? 1 : 0,
        width:
          scrollOffset.value >= motion.scroll.scrollToTopThreshold ? 48 : 0,
        transform: [{ scale: 1 }],
      };
    }
    const progress = Math.max(
      0,
      Math.min(
        (scrollOffset.value - motion.scroll.scrollToTopThreshold) / 80,
        1,
      ),
    );
    return {
      opacity: progress,
      width: progress * 48,
      transform: [{ scale: 0.85 + progress * 0.15 }],
    };
  }, [motionSettings.transitionDuration]);
  const scrollToTop = useCallback(() => {
    const now = Date.now();
    if (now - lastScrollToTopPress.current < 400) return;
    lastScrollToTopPress.current = now;
    triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
    scrollViewRef.current?.scrollTo({
      y: 0,
      animated: motionSettings.transitionDuration > 0,
    });
  }, [
    hapticsEnabled,
    hapticsReady,
    motionSettings.transitionDuration,
  ]);

  useEffect(() => {
    if (preferencesLoaded) setEntranceActive(true);
  }, [preferencesLoaded]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, [scrollOffset]);

  const renderedSections = dashboard.filter(
    (section) =>
      section.visible &&
      !(section.id === "favourites" && favourites.length === 0) &&
      !(section.id === "recent" && recent.length === 0),
  );
  const stickySearchIndex = renderedSections.findIndex(
    (section) => section.id === "search",
  );

  let entranceIndex = 0;
  const withEntrance = (
    key: string,
    children: React.ReactNode,
    style?: StyleProp<ViewStyle>,
  ) => (
    <StaggeredEntrance
      key={key}
      active={entranceActive}
      focused={isFocused && appActive}
      delay={getStaggerDelay(entranceIndex++)}
      style={style}
    >
      {children}
    </StaggeredEntrance>
  );

  const scrollToTopButton = (
    <Animated.View
      pointerEvents={showScrollToTop ? "auto" : "none"}
      accessibilityElementsHidden={!showScrollToTop}
      importantForAccessibility={
        showScrollToTop ? "auto" : "no-hide-descendants"
      }
      style={[
        stickySearchIndex >= 0
          ? styles.scrollToTop
          : [
              styles.scrollToTop,
              styles.floatingScrollToTop,
              { bottom: (currentTrack ? 180 : 88) + insets.bottom },
            ],
        scrollToTopMotionStyle,
      ]}
    >
      <IconButton
        onIcon="arrow-up"
        offIcon="arrow-up"
        variant="primary"
        accessibilityLabel={t("home.scrollToTop")}
        animatePress
        onPress={scrollToTop}
        style={[
          styles.scrollToTopButton,
          { backgroundColor: theme.primaryContainer },
        ]}
      />
    </Animated.View>
  );

  const renderSection = (section: DashboardSection) => {
    if (!section.visible) return null;

    switch (section.id) {
      case "profile":
        return (
          <ThemedView key={section.id}>
            {withEntrance(
              "profile",
              <Animated.View
                style={[
                  styles.profileCard,
                  { backgroundColor: theme.primaryContainer },
                  commonStyles.lightShadow,
                  profileCardMotionStyle,
                ]}
              >
                <ThemedView style={styles.profileHeader}>
                  <Animated.Image
                    source={require("../../assets/images/icon.png")}
                    style={[styles.appIcon, profileImageMotionStyle]}
                    accessibilityLabel={t("general.app-name")}
                  />
                  <Animated.View
                    style={[styles.profileCopy, profileCopyMotionStyle]}
                  >
                    <ThemedText
                      type={TextType.XL}
                      bold
                      style={{ color: theme.onPrimaryContainer }}
                    >
                      {t("general.app-name")}
                    </ThemedText>
                    <ThemedText
                      type={TextType.SM}
                      bold
                      style={{ color: theme.onPrimaryContainer }}
                    >
                      {`${t("home.welcome")} ${username || t("general.guest")}!`}
                    </ThemedText>
                  </Animated.View>
                </ThemedView>
                <Animated.View style={profileCopyMotionStyle}>
                  <ThemedText
                    type={TextType.SM}
                    style={[
                      styles.tagline,
                      { color: theme.onPrimaryContainer },
                    ]}
                  >
                    {t("about.tagline")}
                  </ThemedText>
                </Animated.View>
                {weather && (
                  <TouchableOpacity
                    animatePress
                    hapticFeedback="light"
                    pressCooldownMs={400}
                    pressedBackgroundColor={theme.surfaceVariant}
                    accessibilityRole="button"
                    accessibilityLabel={`${t("weatherAstronomy.viewWeather")}: ${weather.locationName}`}
                    onPress={openWeather}
                    style={[
                      styles.homeWeatherRow,
                      {
                        backgroundColor: theme.surface,
                        borderColor: theme.outlineVariant,
                      },
                    ]}
                  >
                    <ThemedView
                      style={[
                        styles.weatherIcon,
                        { backgroundColor: theme.primaryContainer },
                      ]}
                    >
                      <Ionicons
                        name={weather.iconName}
                        size={25}
                        color={theme.onPrimaryContainer}
                      />
                    </ThemedView>
                    <ThemedView style={styles.weatherSummary}>
                      <ThemedText
                        type={TextType.M}
                        bold
                        style={{ color: theme.text }}
                      >
                        {weather.temperature}
                      </ThemedText>
                      <ThemedText
                        type={TextType.XSM}
                        numberOfLines={1}
                        style={{ color: theme.textTint }}
                      >
                        {t(
                          `weatherAstronomy.conditions.${weather.conditionKey}`,
                        )}
                        {" · "}
                        {weather.locationName}
                      </ThemedText>
                    </ThemedView>
                    <Ionicons
                      name="chevron-forward"
                      size={18}
                      color={theme.textTint}
                    />
                  </TouchableOpacity>
                )}
              </Animated.View>,
            )}
          </ThemedView>
        );
      case "search":
        return (
          <ThemedView
            key={section.id}
            style={{ backgroundColor: theme.background }}
          >
            {withEntrance(
              "search",
              <ThemedView style={styles.searchRow}>
                <TouchableOpacity
                  animatePress
                  hapticFeedback="light"
                  pressCooldownMs={400}
                  pressedBackgroundColor={theme.surfaceVariant}
                  accessibilityRole="button"
                  accessibilityLabel={t("featurePreferences.searchTitle")}
                  onPress={openSearch}
                  style={[
                    styles.searchEntry,
                    {
                      borderColor: theme.outlineVariant,
                      backgroundColor: theme.surface,
                    },
                    commonStyles.lightShadow,
                  ]}
                >
                  <Ionicons name="search" size={23} color={theme.textTint} />
                  <ThemedText style={{ flex: 1, color: theme.textTint }}>
                    {t("featurePreferences.searchPlaceholder")}
                  </ThemedText>
                  <Ionicons
                    name="options-outline"
                    size={20}
                    color={theme.primary}
                  />
                </TouchableOpacity>
                {scrollToTopButton}
              </ThemedView>,
            )}
          </ThemedView>
        );
      case "favourites":
        if (favourites.length === 0) return null;
        return (
          <ThemedView key={section.id} style={styles.sectionBlock}>
            {withEntrance(
              "favourites-heading",
              <ThemedView style={styles.sectionHeader}>
                <ThemedText
                  type={TextType.L}
                  bold
                  style={styles.sectionHeaderTitle}
                >
                  {t("featurePreferences.favouriteTools")}
                </ThemedText>
                <CustomButton
                  title={t("featurePreferences.manage")}
                  textType={TextType.SM}
                  size="small"
                  variant="primary"
                  animatePress
                  hapticFeedback="light"
                  pressCooldownMs={400}
                  accessibilityLabel={t("featurePreferences.manageFavourites")}
                  onPress={manageFavourites}
                />
              </ThemedView>,
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {favourites.map((feature) =>
                withEntrance(
                  `favourite:${feature.id}`,
                  <CommonButton
                    featureId={feature.id}
                    iconName={feature.icon}
                    text={t(feature.nameKey)}
                    onPress={() => openFeature(feature)}
                    variant="secondary"
                    iconSize={26}
                    textType={TextType.SM}
                    bold
                    animatePress
                    animateIcon
                    hapticFeedback="light"
                    pressCooldownMs={400}
                    pressedBackgroundColor={theme.primaryContainer}
                    style={styles.homeTool}
                  />,
                ),
              )}
            </ScrollView>
          </ThemedView>
        );
      case "recent":
        if (recent.length === 0) return null;
        return (
          <ThemedView key={section.id} style={styles.sectionBlock}>
            {withEntrance(
              "recent-heading",
              <ThemedView style={styles.sectionHeader}>
                <ThemedText
                  type={TextType.L}
                  bold
                  style={styles.sectionHeaderTitle}
                >
                  {t("featurePreferences.recentTools")}
                </ThemedText>
                <CustomButton
                  title={t("featurePreferences.clearHistory")}
                  textType={TextType.SM}
                  size="small"
                  variant="primary"
                  animatePress
                  hapticFeedback="light"
                  pressCooldownMs={400}
                  accessibilityLabel={t("featurePreferences.clearHistory")}
                  onPress={clearRecent}
                />
              </ThemedView>,
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.horizontalList}
            >
              {recent.map((feature) =>
                withEntrance(
                  `recent:${feature.id}`,
                  <CommonButton
                    featureId={feature.id}
                    iconName={feature.icon}
                    text={t(feature.nameKey)}
                    onPress={() => openFeature(feature)}
                    variant="secondary"
                    iconSize={26}
                    textType={TextType.SM}
                    textColor={theme.onSurfaceVariant}
                    iconColor={theme.onSurfaceVariant}
                    bold
                    animatePress
                    animateIcon
                    hapticFeedback="light"
                    pressCooldownMs={400}
                    pressedBackgroundColor={theme.primaryContainer}
                    style={[
                      styles.homeTool,
                      { backgroundColor: theme.surfaceVariant },
                    ]}
                  />,
                ),
              )}
            </ScrollView>
          </ThemedView>
        );
      case "modules":
        return (
          <ThemedView key={section.id}>
            {withEntrance(
              "modules-heading",
              <ThemedText type={TextType.L} style={styles.sectionTitle}>
                {t("home.explore")}
              </ThemedText>,
            )}
            <ThemedView style={styles.shortcutGrid}>
              {modules.map((feature) =>
                withEntrance(
                  `module:${feature.id}`,
                  <CommonButton
                    featureId={feature.id}
                    iconName={feature.icon}
                    text={t(feature.nameKey)}
                    onPress={() => openFeature(feature)}
                    variant="secondary"
                    style={styles.shortcut}
                    animatePress
                    animateIcon
                    hapticFeedback="light"
                    pressCooldownMs={400}
                    pressedBackgroundColor={theme.primaryContainer}
                  />,
                  styles.moduleCardLayout,
                ),
              )}
            </ThemedView>
          </ThemedView>
        );
      case "useful-links":
        return (
          <ThemedView key={section.id}>
            {withEntrance(
              "useful-apps-heading",
              <ThemedText type={TextType.L} style={styles.sectionTitle}>
                {t("home.useful-apps")}
              </ThemedText>,
            )}
            <ThemedView style={styles.usefulAppsGrid}>
              {(
                [
                  ["facebook", "logo-facebook", t("home.facebook")],
                  ["messenger", "chatbubbles", t("home.messenger")],
                  ["maps", "location", t("home.google-maps")],
                  ["google", "globe", t("home.google")],
                ] as const
              ).map(([shortcut, iconName, text]) =>
                withEntrance(
                  `useful-app:${shortcut}`,
                  <AppCard
                    iconName={iconName}
                    text={text}
                    onPress={() => openUsefulApp(shortcut)}
                  />,
                  styles.appCardLayout,
                ),
              )}
            </ThemedView>
          </ThemedView>
        );
    }
  };

  return (
    <ThemedView style={{ flex: 1 }} useTheme>
      <Animated.ScrollView
        ref={scrollViewRef}
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        stickyHeaderIndices={
          stickySearchIndex >= 0 ? [stickySearchIndex] : undefined
        }
        contentContainerStyle={[
          styles.content,
          { paddingBottom: currentTrack ? 180 : 110 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {renderedSections.map((section) => (
          <ScrollReveal
            key={section.id}
            enabled={motionSettings.scrollRevealAnimations}
            duration={motionSettings.transitionDuration}
          >
            {renderSection(section)}
          </ScrollReveal>
        ))}
      </Animated.ScrollView>

      <Pad height={currentTrack ? 50 : 20} />

      {currentTrack && (
        <Animated.View
          style={{ position: "absolute", bottom: 90, alignSelf: "center" }}
          entering={
            motionSettings.transitionDuration > 0
              ? FadeInUp.duration(motionSettings.transitionDuration)
              : undefined
          }
          exiting={
            motionSettings.transitionDuration > 0
              ? FadeOutDown.duration(motionSettings.transitionDuration)
              : undefined
          }
        >
          <TrackPlayer isHomeVisible={isFocused && appActive} />
        </Animated.View>
      )}
      {stickySearchIndex < 0 && scrollToTopButton}
    </ThemedView>
  );
}

const AppCard = ({
  iconName,
  text,
  onPress,
}: {
  iconName: keyof typeof Ionicons.glyphMap;
  text: string;
  onPress: () => void;
}) => {
  const { theme } = useTheme();
  return (
    <CommonButton
      iconName={iconName}
      text={text}
      accessibilityLabel={text}
      variant="secondary"
      size="medium"
      iconSize={25}
      textType={TextType.SM}
      oneLineMode
      iconColor={theme.onSecondaryContainer}
      textColor={theme.onSecondaryContainer}
      animatePress
      hapticFeedback="light"
      pressCooldownMs={400}
      pressedBackgroundColor={theme.primaryContainer}
      onPress={onPress}
      style={[
        {
          minHeight: 72,
          paddingHorizontal: 4,
          paddingVertical: 8,
          borderRadius: 14,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.outlineVariant,
          backgroundColor: theme.secondaryContainer,
        },
      ]}
    />
  );
};

const styles = StyleSheet.create({
  content: {
    padding: 18,
    gap: 12,
  },
  profileCard: {
    gap: 12,
    padding: 16,
    borderRadius: 24,
  },
  profileHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  profileCopy: {
    flex: 1,
    gap: 1,
    backgroundColor: "transparent",
  },
  tagline: {
    marginLeft: 70,
    marginTop: -8,
  },
  appIcon: {
    width: 56,
    height: 56,
    borderRadius: 17,
  },
  homeWeatherRow: {
    minHeight: 64,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  weatherIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  weatherSummary: {
    flex: 1,
    minWidth: 0,
    backgroundColor: "transparent",
  },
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
  appCardLayout: {
    flexBasis: "22%",
    flexGrow: 1,
  },
  usefulAppsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  sectionBlock: {
    gap: 8,
  },
  sectionHeader: {
    minHeight: 36,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
    rowGap: 8,
  },
  sectionHeaderTitle: {
    flexGrow: 1,
    flexShrink: 1,
  },
  horizontalList: {
    gap: 10,
    paddingRight: 16,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchEntry: {
    flex: 1,
    minWidth: 0,
    minHeight: 56,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
  },
  homeTool: {
    width: 112,
    height: 104,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 10,
  },
  scrollToTop: {
    flexShrink: 0,
    height: 48,
    overflow: "hidden",
  },
  floatingScrollToTop: {
    position: "absolute",
    right: 18,
  },
  scrollToTopButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
});
