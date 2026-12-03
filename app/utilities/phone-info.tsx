import PhoneInfoScreen from "@/components/utilities/PhoneInfoScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function PhoneInfoRoute() {
  useFeatureUsage("utility-phone-info");
  return <PhoneInfoScreen />;
}
