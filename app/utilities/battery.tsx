import BatteryMonitorScreen from "@/components/utilities/BatteryMonitorScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function BatteryRoute() {
  useFeatureUsage("utility-battery");
  return <BatteryMonitorScreen />;
}
