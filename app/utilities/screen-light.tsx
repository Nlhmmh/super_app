import ScreenLightScreen from "@/components/utilities/ScreenLightScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function ScreenLightRoute() {
  useFeatureUsage("utility-screen-light");
  return <ScreenLightScreen />;
}
