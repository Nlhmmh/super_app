import { router } from "expo-router";
import type { FeatureRoute } from "./featureRegistry";

export function openFeatureRoute(route: FeatureRoute): void {
  if (typeof route === "string") {
    router.push(route as never);
  } else {
    router.push({
      pathname: route.pathname as never,
      params: route.params,
    } as never);
  }
}
