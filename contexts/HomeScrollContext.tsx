import { createContext, useContext } from "react";
import type { SharedValue } from "react-native-reanimated";

const HomeScrollContext = createContext<SharedValue<number> | null>(null);

export const HomeScrollProvider = HomeScrollContext.Provider;

export function useHomeScrollOffset() {
  return useContext(HomeScrollContext);
}
