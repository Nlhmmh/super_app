import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import {
  HOME_TAB_BAR_BOTTOM_OFFSET,
  HOME_TAB_BAR_FALLBACK_HEIGHT,
  HomeScrollProvider,
  HomeTabBarHeightProvider,
  useHomeScrollOffset,
} from "@/contexts/HomeScrollContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion, resolveMotionPreferences } from "@/theme/motion";
import { useCommonStyles } from "@/utils/useCommonStyles";
import { triggerHapticFeedback } from "@/utils/haptics";
import AnimatedFeatureIcon from "@/components/animations/AnimatedFeatureIcon";
import { Ionicons } from "@expo/vector-icons";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Tabs } from "expo-router";
import type { BottomTabBarProps } from "expo-router/build/layouts/Tabs";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AppState,
  AccessibilityInfo,
  StyleSheet,
  useWindowDimensions,
  type LayoutChangeEvent,
} from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import PressedButton from "@/components/PressedButton";

type MeasuredTabLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export default function TabLayout() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const homeScrollY = useSharedValue(0);
  const [tabBarHeight, setTabBarHeight] = useState(
    HOME_TAB_BAR_FALLBACK_HEIGHT,
  );
  return (
    <HomeScrollProvider value={homeScrollY}>
      <HomeTabBarHeightProvider value={tabBarHeight}>
      <Tabs
        screenOptions={{ headerShown: false }}
        tabBar={(props) => (
          <CustomTabBar {...props} onHeightChange={setTabBarHeight} />
        )}
      >
        <Tabs.Screen
          name="home"
          options={{
            title: t("home.home"),
            tabBarIcon: ({ focused, size }) => (
              <NavIcon
                iconName="home"
                focused={focused}
                color={focused ? theme.onPrimaryContainer : theme.textTint}
                size={size}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="setting"
          options={{
            title: t("settings.settings"),
            tabBarIcon: ({ focused, size }) => (
              <NavIcon
                iconName="settings"
                focused={focused}
                color={focused ? theme.onPrimaryContainer : theme.textTint}
                size={size}
              />
            ),
          }}
        />
      </Tabs>
      </HomeTabBarHeightProvider>
    </HomeScrollProvider>
  );
}

function NavIcon({
  iconName,
  focused,
  size,
  color,
}: {
  iconName: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  size: number;
  color: string;
}) {
  const iconNameOutline =
    `${iconName}-outline` as keyof typeof Ionicons.glyphMap;
  const name = focused ? iconName : iconNameOutline;
  return iconName === "settings" ? (
    <AnimatedFeatureIcon
      featureId="settings"
      name={name}
      size={size}
      color={color}
      pressed={focused}
    />
  ) : (
    <Ionicons name={name} size={size} color={color} />
  );
}

function CustomTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  onHeightChange,
}: BottomTabBarProps & { onHeightChange: (height: number) => void }) {
  const { theme } = useTheme();
  const commonStyles = useCommonStyles();
  const { width: screenWidth } = useWindowDimensions();
  const { hapticsEnabled, hapticsReady, reducedMotion, motionPreferences } =
    useInteractionPreferences();
  const homeScrollOffset = useHomeScrollOffset();
  const fallbackScrollOffset = useSharedValue(0);
  const scrollOffset = homeScrollOffset ?? fallbackScrollOffset;
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const [layouts, setLayouts] = useState<Record<string, MeasuredTabLayout>>({});
  const [navigationHidden, setNavigationHidden] = useState(false);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  const indicatorX = useSharedValue(0);
  const indicatorY = useSharedValue(0);
  const indicatorWidth = useSharedValue(0);
  const indicatorHeight = useSharedValue(0);
  const indicatorOpacity = useSharedValue(0);
  const navigationOffset = useSharedValue(0);
  const navigationIsHidden = useSharedValue(false);
  const scrollDirectionDistance = useSharedValue(0);
  const initialized = useRef(false);
  const focusedRoute = state.routes[state.index];
  const focusedLayout = focusedRoute ? layouts[focusedRoute.key] : undefined;
  const shouldAutoHideNavigation =
    motionSettings.autoHideBottomNavigation &&
    focusedRoute?.name === "home" &&
    !screenReaderEnabled &&
    appActive;
  const updateNavigationVisibility = useCallback((hidden: boolean) => {
    setNavigationHidden(hidden);
  }, []);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (active) setScreenReaderEnabled(enabled);
      })
      .catch((error: unknown) => {
        console.error("Could not read screen reader status:", error);
      });
    const subscription = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setScreenReaderEnabled,
    );
    const appStateSubscription = AppState.addEventListener("change", (state) =>
      setAppActive(state === "active"),
    );
    return () => {
      active = false;
      subscription.remove();
      appStateSubscription.remove();
    };
  }, []);

  useAnimatedReaction(
    () => scrollOffset.value,
    (current, previous) => {
      const setHidden = (hidden: boolean) => {
        if (navigationIsHidden.value === hidden) return;
        navigationIsHidden.value = hidden;
        scrollDirectionDistance.value = 0;
        navigationOffset.value = withTiming(hidden ? 88 : 0, {
          duration: motionSettings.transitionDuration,
        });
        runOnJS(updateNavigationVisibility)(hidden);
      };

      if (!shouldAutoHideNavigation || current < 80) {
        setHidden(false);
        scrollDirectionDistance.value = 0;
        return;
      }
      if (previous === null) return;

      const delta = current - previous;
      if (Math.abs(delta) < 3) return;
      scrollDirectionDistance.value += delta;
      if (
        scrollDirectionDistance.value >= motion.scroll.navigationHideThreshold
      ) {
        setHidden(true);
      } else if (
        scrollDirectionDistance.value <= -motion.scroll.navigationHideThreshold
      ) {
        setHidden(false);
      }
    },
    [
      shouldAutoHideNavigation,
      motionSettings.transitionDuration,
      updateNavigationVisibility,
    ],
  );
  const navigationMotionStyle = useAnimatedStyle(() => ({
    opacity: interpolate(navigationOffset.value, [0, 88], [1, 0]),
    transform: [{ translateY: navigationOffset.value }],
  }));

  useEffect(() => {
    if (!focusedLayout) return;
    if (!initialized.current || !motionSettings.pressAnimations) {
      indicatorX.value = focusedLayout.x;
      indicatorY.value = focusedLayout.y;
      indicatorWidth.value = focusedLayout.width;
      indicatorHeight.value = focusedLayout.height;
      indicatorOpacity.value = 1;
      initialized.current = true;
      return;
    }

    if (motionPreferences.mode === "performance") {
      const config = { duration: motionSettings.transitionDuration };
      indicatorX.value = withTiming(focusedLayout.x, config);
      indicatorY.value = withTiming(focusedLayout.y, config);
      indicatorWidth.value = withTiming(focusedLayout.width, config);
      indicatorHeight.value = withTiming(focusedLayout.height, config);
    } else {
      indicatorX.value = withSpring(focusedLayout.x, motion.spring.tab);
      indicatorY.value = withSpring(focusedLayout.y, motion.spring.tab);
      indicatorWidth.value = withSpring(focusedLayout.width, motion.spring.tab);
      indicatorHeight.value = withSpring(
        focusedLayout.height,
        motion.spring.tab,
      );
    }
    indicatorOpacity.value = withTiming(1, {
      duration: motionSettings.transitionDuration,
    });
  }, [
    focusedLayout,
    indicatorHeight,
    indicatorOpacity,
    indicatorWidth,
    indicatorX,
    indicatorY,
    motionSettings.pressAnimations,
    motionSettings.transitionDuration,
    motionPreferences.mode,
  ]);

  const indicatorStyle = useAnimatedStyle(() => ({
    left: indicatorX.value,
    top: indicatorY.value,
    width: indicatorWidth.value,
    height: indicatorHeight.value,
    opacity: indicatorOpacity.value,
  }));

  const onTabLayout = (routeKey: string) => (event: LayoutChangeEvent) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    setLayouts((current) => {
      const previous = current[routeKey];
      if (
        previous?.x === x &&
        previous.y === y &&
        previous.width === width &&
        previous.height === height
      ) {
        return current;
      }
      return { ...current, [routeKey]: { x, y, width, height } };
    });
  };

  return (
    <Animated.View
      pointerEvents={navigationHidden ? "none" : "auto"}
      accessibilityElementsHidden={navigationHidden}
      importantForAccessibility={
        navigationHidden ? "no-hide-descendants" : "auto"
      }
      onLayout={(event) =>
        onHeightChange(Math.round(event.nativeEvent.layout.height))
      }
      style={[
        {
          position: "absolute",
          bottom: HOME_TAB_BAR_BOTTOM_OFFSET,
          alignSelf: "center",
        },
        navigationMotionStyle,
      ]}
    >
      <GlassView
        onLayout={() => {
          initialized.current = false;
        }}
        tintColor={isLiquidGlassAvailable() ? undefined : theme.background}
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: 4,
          maxWidth: Math.max(0, screenWidth - 32),
          paddingHorizontal: 4,
          paddingVertical: 4,
          borderRadius: 28,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: theme.outlineVariant,
          backgroundColor: isLiquidGlassAvailable()
            ? "transparent"
            : theme.surface,
          ...commonStyles.lightShadow,
        }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            {
              position: "absolute",
              borderRadius: 24,
              backgroundColor: theme.primaryContainer,
            },
            indicatorStyle,
          ]}
        />
        {state.routes.map((route, index) => {
          const options = descriptors[route.key].options;
          const focused = state.index === index;
          const onPress = () => {
            if (focused) return;
            const event = emitter.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (event.defaultPrevented) return;
            triggerHapticFeedback("selection", hapticsReady && hapticsEnabled);
            navigateToTab(route.key);
          };

          return (
            <PressedButton
              key={route.key}
              accessibilityRole="button"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={
                options.tabBarAccessibilityLabel ?? options.title ?? route.name
              }
              onPress={onPress}
              onLayout={onTabLayout(route.key)}
              animatePress
              showShadow={false}
              activeOpacity={0.85}
              style={{
                flexShrink: 1,
                minWidth: 0,
                minHeight: 48,
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "center",
                gap: 6,
                borderRadius: 24,
                backgroundColor: "transparent",
                paddingHorizontal: 18,
                paddingVertical: 8,
                elevation: 0,
                shadowOpacity: 0,
              }}
            >
              <TabContents
                focused={focused}
                icon={options.tabBarIcon}
                color={theme.textTint}
                focusedColor={theme.onPrimaryContainer}
                size={24}
                title={options.title ?? route.name}
              />
            </PressedButton>
          );
        })}
      </GlassView>
    </Animated.View>
  );
}

function TabContents({
  focused,
  icon,
  color,
  focusedColor,
  size,
  title,
}: {
  focused: boolean;
  icon: BottomTabBarProps["descriptors"][string]["options"]["tabBarIcon"];
  color: string;
  focusedColor: string;
  size: number;
  title: string;
}) {
  const { theme } = useTheme();
  const { reducedMotion, motionPreferences } = useInteractionPreferences();
  const motionSettings = resolveMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const progress = useSharedValue(focused ? 1 : 0);

  useEffect(() => {
    progress.value = !motionSettings.pressAnimations
      ? focused
        ? 1
        : 0
      : withTiming(focused ? 1 : 0, {
          duration: motionSettings.transitionDuration,
        });
  }, [
    focused,
    progress,
    motionSettings.pressAnimations,
    motionSettings.transitionDuration,
  ]);

  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + progress.value * (motion.scale.activeIcon - 1) }],
  }));
  const labelStyle = useAnimatedStyle(() => ({
    color: interpolateColor(
      progress.value,
      [0, 1],
      [color || theme.textTint, focusedColor],
    ),
  }));

  return (
    <>
      <Animated.View style={iconStyle}>
        {icon?.({
          focused,
          color: focused ? focusedColor : color,
          size,
        })}
      </Animated.View>
      <Animated.Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.75}
        style={[
          {
            flexShrink: 1,
            fontSize: 13,
            lineHeight: 18,
            fontWeight: "600",
            color: theme.textTint,
          },
          labelStyle,
        ]}
      >
        {title}
      </Animated.Text>
    </>
  );
}
