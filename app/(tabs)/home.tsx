import DiscoverSection from "@/components/home/DiscoverSection";
import FavouriteToolsSection from "@/components/home/FavouriteToolsSection";
import HomeHeader from "@/components/home/HomeHeader";
import HomeMiniPlayer from "@/components/home/HomeMiniPlayer";
import HomeSearchBar from "@/components/home/HomeSearchBar";
import {
  HOME_FLOATING_GAP,
  HOME_SPACING,
  HomeSectionHeader,
} from "@/components/home/homeShared";
import MediaToolsHeroCard from "@/components/home/MediaToolsHeroCard";
import MusicHeroCard from "@/components/home/MusicHeroCard";
import RecentToolsSection from "@/components/home/RecentToolsSection";
import UsefulAppsSection from "@/components/home/UsefulAppsSection";
import UtilityToolbox from "@/components/home/UtilityToolbox";
import IconButton from "@/components/IconButton";
import { ThemedView } from "@/components/ThemedView";
import ScrollReveal from "@/components/animations/ScrollReveal";
import StaggeredEntrance from "@/components/animations/StaggeredEntrance";
import {
  HOME_TAB_BAR_BOTTOM_OFFSET,
  useHomeScrollOffset,
  useHomeTabBarHeight,
} from "@/contexts/HomeScrollContext";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import type { DashboardSection } from "@/features/featurePreferences";
import { useHomeMusicSummary } from "@/hooks/useHomeMusicSummary";
import { useHomePage } from "@/hooks/useHomePage";
import { useTheme } from "@/theme/ThemeContext";
import {
  getStaggerDelay,
  motion,
  resolveMotionPreferences,
} from "@/theme/motion";
import { triggerHapticFeedback } from "@/utils/haptics";
import { getGreetingKey } from "@/utils/home/homeSummaries";
import { useIsFocused } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, StyleSheet, View } from "react-native";
import Animated, {
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from "react-native-reanimated";

/**
 * Entertainment-first Home. Sections follow the saved dashboard order; the
 * featured section always renders Music Player before Media Tools. Playback
 * and download state are subscribed only by the small components that show
 * them, so the dashboard does not rerender on player or progress updates.
 */
export default function HomePage() {
  const { t } = useTranslation();
  const isFocused = useIsFocused();
  const { theme } = useTheme();
  const { hapticsEnabled, hapticsReady, reducedMotion, motionPreferences } =
    useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const contextualScrollOffset = useHomeScrollOffset();
  const localScrollOffset = useSharedValue(0);
  const scrollOffset = contextualScrollOffset ?? localScrollOffset;
  const tabBarHeight = useHomeTabBarHeight();
  const scrollViewRef =
    useRef<React.ElementRef<typeof Animated.ScrollView>>(null);
  const lastScrollToTopPress = useRef(0);
  const {
    username,
    dashboard,
    preferencesLoaded,
    favourites,
    recent,
    weather,
    weatherStatus,
    weatherLocationName,
    openFeature,
    openFeatureById,
    openWeather,
    openSearch,
    openDashboardEditor,
    manageFavourites,
    clearRecent,
    openUsefulApp,
  } = useHomePage();
  const musicSummary = useHomeMusicSummary(isFocused);
  const [entranceActive, setEntranceActive] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const [showScrollToTop, setShowScrollToTop] = useState(false);
  const [miniPlayerHeight, setMiniPlayerHeight] = useState(0);
  const [greetingKey, setGreetingKey] = useState(() =>
    getGreetingKey(new Date().getHours()),
  );
  const visible = isFocused && appActive;
  // Continuous decoration (vinyl, radio waves) follows the playback-indicator
  // motion preference; functional motion follows the transition duration.
  const decorativeMotion = motionSettings.playbackIndicator;
  const functionalMotion = motionSettings.transitionDuration > 0;

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollOffset.value = event.contentOffset.y;
    },
  });
  const setScrollToTopVisibility = useCallback((nextVisible: boolean) => {
    setShowScrollToTop(nextVisible);
  }, []);
  useAnimatedReaction(
    () => scrollOffset.value >= motion.scroll.scrollToTopThreshold,
    (nextVisible, wasVisible) => {
      if (nextVisible !== wasVisible) {
        runOnJS(setScrollToTopVisibility)(nextVisible);
      }
    },
    [setScrollToTopVisibility],
  );
  const headerMotionStyle = useAnimatedStyle(() => {
    const collapse = motionSettings.collapsingHeader
      ? Math.min(scrollOffset.value / motion.scroll.collapseDistance, 1)
      : 0;
    return { opacity: 1 - collapse * 0.15 };
  }, [motionSettings.collapsingHeader]);
  const floatingScrollTopStyle = useAnimatedStyle(() => {
    const progress = !functionalMotion
      ? scrollOffset.value >= motion.scroll.scrollToTopThreshold
        ? 1
        : 0
      : Math.max(
          0,
          Math.min(
            (scrollOffset.value - motion.scroll.scrollToTopThreshold) / 80,
            1,
          ),
        );
    return {
      opacity: progress,
      transform: [{ scale: 0.85 + progress * 0.15 }],
    };
  }, [functionalMotion]);

  const scrollToTop = useCallback(() => {
    const now = Date.now();
    if (now - lastScrollToTopPress.current < 400) return;
    lastScrollToTopPress.current = now;
    triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
    scrollViewRef.current?.scrollTo({ y: 0, animated: functionalMotion });
  }, [functionalMotion, hapticsEnabled, hapticsReady]);

  useEffect(() => {
    if (preferencesLoaded) setEntranceActive(true);
  }, [preferencesLoaded]);

  useEffect(() => {
    if (!isFocused) return;
    const next = getGreetingKey(new Date().getHours());
    setGreetingKey((current) => (current === next ? current : next));
  }, [isFocused]);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      setAppActive(state === "active");
    });
    return () => subscription.remove();
  }, []);

  const renderedSections = dashboard.filter(
    (section) =>
      section.visible &&
      !(section.id === "favourites" && favourites.length === 0) &&
      !(section.id === "recent" && recent.length === 0),
  );
  const stickySearchIndex = renderedSections.findIndex(
    (section) => section.id === "search",
  );

  // Floating surfaces: tab bar, then the mini-player above it. Scroll
  // padding reserves both measured heights so every item stays reachable.
  const miniPlayerBottom =
    HOME_TAB_BAR_BOTTOM_OFFSET + tabBarHeight + HOME_FLOATING_GAP;
  const bottomPadding =
    miniPlayerBottom +
    (miniPlayerHeight > 0 ? miniPlayerHeight + HOME_FLOATING_GAP : 0) +
    HOME_SPACING.screen;

  const renderSection = (section: DashboardSection) => {
    switch (section.id) {
      case "profile":
        return (
          <Animated.View style={headerMotionStyle}>
            <HomeHeader
              username={username}
              greetingKey={greetingKey}
              weather={weather}
              weatherStatus={weatherStatus}
              locationName={weatherLocationName}
              onOpenWeather={openWeather}
            />
          </Animated.View>
        );
      case "search":
        return (
          <HomeSearchBar
            scrollOffset={scrollOffset}
            scrolled={showScrollToTop}
            animate={functionalMotion}
            onOpenSearch={openSearch}
            onCustomize={openDashboardEditor}
            onScrollToTop={scrollToTop}
          />
        );
      case "featured":
        return (
          <View style={styles.featured}>
            <MusicHeroCard
              summary={musicSummary}
              visible={visible}
              motionAllowed={decorativeMotion}
              onOpenMusic={() => openFeatureById("music")}
              onOpenPlaylists={() => openFeatureById("music-playlists")}
            />
            <MediaToolsHeroCard
              visible={visible}
              motionAllowed={functionalMotion}
              onOpenFeature={openFeatureById}
            />
          </View>
        );
      case "discover":
        return (
          <View style={styles.block}>
            <HomeSectionHeader title={t("home.discover.title")} />
            <DiscoverSection
              visible={visible}
              motionAllowed={decorativeMotion}
              onOpenFeature={openFeatureById}
            />
          </View>
        );
      case "favourites":
        return (
          <FavouriteToolsSection
            favourites={favourites}
            onOpenFeature={openFeature}
            onManage={manageFavourites}
          />
        );
      case "utilities":
        return (
          <UtilityToolbox
            onOpenFeature={openFeatureById}
            onOpenAllTools={openSearch}
          />
        );
      case "recent":
        return (
          <RecentToolsSection
            recent={recent}
            onOpenFeature={openFeature}
            onClearRecent={clearRecent}
          />
        );
      case "useful-links":
        return <UsefulAppsSection onOpenUsefulApp={openUsefulApp} />;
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
          { paddingBottom: bottomPadding },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {renderedSections.map((section, index) => (
          <ScrollReveal
            key={section.id}
            enabled={
              motionSettings.scrollRevealAnimations && section.id !== "search"
            }
            duration={motionSettings.transitionDuration}
          >
            <StaggeredEntrance
              active={entranceActive}
              focused={visible}
              delay={getStaggerDelay(index)}
            >
              {renderSection(section)}
            </StaggeredEntrance>
          </ScrollReveal>
        ))}
      </Animated.ScrollView>

      <HomeMiniPlayer
        bottom={miniPlayerBottom}
        visible={visible}
        transitionDuration={motionSettings.transitionDuration}
        playbackIndicator={motionSettings.playbackIndicator}
        onHeightChange={setMiniPlayerHeight}
      />

      {stickySearchIndex < 0 && (
        <Animated.View
          pointerEvents={showScrollToTop ? "auto" : "none"}
          accessibilityElementsHidden={!showScrollToTop}
          importantForAccessibility={
            showScrollToTop ? "auto" : "no-hide-descendants"
          }
          style={[
            styles.floatingScrollToTop,
            {
              bottom:
                miniPlayerBottom +
                (miniPlayerHeight > 0
                  ? miniPlayerHeight + HOME_FLOATING_GAP
                  : 0),
            },
            floatingScrollTopStyle,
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
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: HOME_SPACING.screen,
    paddingTop: 12,
    gap: HOME_SPACING.section - 4,
  },
  featured: {
    gap: HOME_SPACING.card,
  },
  block: {
    gap: 8,
  },
  floatingScrollToTop: {
    position: "absolute",
    right: HOME_SPACING.screen,
  },
  scrollToTopButton: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 24,
  },
});
