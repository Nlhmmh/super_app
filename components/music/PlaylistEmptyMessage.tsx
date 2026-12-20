import CustomButton from "@/components/CustomButton";
import { ThemedText,TextType } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { useTheme } from "@/theme/ThemeContext";
import { motion,resolveMusicMotionPreferences } from "@/theme/motion";
import { Ionicons } from "@expo/vector-icons";
import Animated,{ FadeInDown } from "react-native-reanimated";

export default function PlaylistEmptyMessage({
  title,
  description,
  actionLabel,
  onActionPress,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onActionPress?: () => void;
}) {
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );
  const { theme } = useTheme();
  return (
    <ThemedView style={{ alignItems: "center", gap: 8, padding: 32 }}>
      <Animated.View
        entering={
          motionSettings.entranceAnimations
            ? FadeInDown.duration(motion.music.emptyStateDuration)
            : undefined
        }
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.primaryContainer,
        }}
      >
        <Ionicons
          name="musical-notes"
          size={30}
          color={theme.onPrimaryContainer}
        />
      </Animated.View>
      <ThemedText bold>{title}</ThemedText>
      <ThemedText type={TextType.SM} style={{ textAlign: "center", color: theme.textTint }}>
        {description}
      </ThemedText>
      {actionLabel && onActionPress && (
        <CustomButton
          title={actionLabel}
          iconName="add"
          large
          onPress={onActionPress}
          style={{ minHeight: 52, marginTop: 8, paddingHorizontal: 28 }}
        />
      )}
    </ThemedView>
  );
}
