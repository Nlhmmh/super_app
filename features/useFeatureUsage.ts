import { useCallback } from "react";
import { useFocusEffect } from "expo-router";
import { useFeaturePreferences } from "@/contexts/FeaturePreferencesContext";
import { getFeature } from "./featureRegistry";

export function useFeatureUsage(featureId: string) {
  const { recordFeatureUsage } = useFeaturePreferences();

  useFocusEffect(
    useCallback(() => {
      if (getFeature(featureId)?.recentEligible) {
        recordFeatureUsage(featureId);
      }
    }, [featureId, recordFeatureUsage]),
  );
}
