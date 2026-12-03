import FlashlightScreen from "@/components/utilities/FlashlightScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function FlashlightRoute() {
  useFeatureUsage("utility-flashlight");
  return <FlashlightScreen />;
}
