import MyanmarCalendarScreen from "@/components/calendar/MyanmarCalendarScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function MyanmarCalendarPage() {
  useFeatureUsage("calendar");
  return <MyanmarCalendarScreen />;
}
