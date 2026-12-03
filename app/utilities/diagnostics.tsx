import HardwareDiagnosticsScreen from "@/components/utilities/HardwareDiagnosticsScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function DiagnosticsRoute() {
  useFeatureUsage("utility-diagnostics");
  return <HardwareDiagnosticsScreen />;
}
