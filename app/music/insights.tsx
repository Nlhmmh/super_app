import MusicInsightsScreen from "@/components/music/MusicInsightsScreen";
import { useFeatureUsage } from "@/features/useFeatureUsage";

export default function MusicInsightsRoute() {
  useFeatureUsage("music-insights");
  return <MusicInsightsScreen />;
}
