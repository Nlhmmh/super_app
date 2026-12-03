import NetworkMonitorScreen from "@/components/utilities/NetworkMonitorScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function NetworkRoute() {
  useFeatureUsage("utility-network");
  return <NetworkMonitorScreen />;
}
