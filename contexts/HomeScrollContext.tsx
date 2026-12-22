import { createContext, useContext } from "react";
import type { SharedValue } from "react-native-reanimated";

const HomeScrollContext = createContext<SharedValue<number> | null>(null);

export const HomeScrollProvider = HomeScrollContext.Provider;

export function useHomeScrollOffset() {
  return useContext(HomeScrollContext);
}

/** Floating tab bar offset from the bottom safe-area edge. */
export const HOME_TAB_BAR_BOTTOM_OFFSET = 10;
/** Used until the tab bar has been measured. */
export const HOME_TAB_BAR_FALLBACK_HEIGHT = 56;

/**
 * Measured height of the floating tab bar, so Home can place its mini-player
 * above it and reserve matching scroll padding (it grows with font scale).
 */
const HomeTabBarHeightContext = createContext(HOME_TAB_BAR_FALLBACK_HEIGHT);

export const HomeTabBarHeightProvider = HomeTabBarHeightContext.Provider;

export function useHomeTabBarHeight() {
  return useContext(HomeTabBarHeightContext);
}
