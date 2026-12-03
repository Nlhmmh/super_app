import InternetSpeedTestScreen from "@/components/utilities/InternetSpeedTestScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function SpeedTestRoute() {
  useFeatureUsage("utility-speed-test");
  return <InternetSpeedTestScreen />;
}
