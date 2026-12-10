import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import CustomButton from "@/components/CustomButton";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useInteractionPreferences } from "@/contexts/InteractionPreferencesContext";
import { motion, resolveMusicMotionPreferences } from "@/theme/motion";
import Animated, { FadeIn } from "react-native-reanimated";

type PermissionStateProps = {
  title: string;
  description: string;
  buttonText: string;
  onPress: () => void;
};

export const PermissionState = ({
  title,
  description,
  buttonText,
  onPress,
}: PermissionStateProps) => {
  const { theme } = useTheme();

  return (
    <ThemedView
      style={{
        flex: 1,
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
        gap: 12,
      }}
    >
      <Ionicons name="musical-notes-outline" size={56} color={theme.primary} />
      <ThemedText type={TextType.XL} style={{ textAlign: "center" }}>
        {title}
      </ThemedText>
      <ThemedText style={{ textAlign: "center" }}>{description}</ThemedText>
      <CustomButton
        title={buttonText}
        variant="primary"
        size="medium"
        showShadow={false}
        pressedBackgroundColor={theme.secondaryContainer}
        onPress={onPress}
        style={{
          minHeight: 44,
        }}
      />
    </ThemedView>
  );
};

type EmptyMusicStateProps = {
  title: string;
  description: string;
  actionText?: string;
  onPress?: () => void;
};

export const EmptyMusicState = ({
  title,
  description,
  actionText,
  onPress,
}: EmptyMusicStateProps) => {
  const { theme } = useTheme();
  const { motionPreferences, reducedMotion } = useInteractionPreferences();
  const motionSettings = resolveMusicMotionPreferences(
    motionPreferences,
    reducedMotion,
  );

  return (
    <Animated.View
      entering={
        motionSettings.entranceAnimations
          ? FadeIn.duration(motion.music.emptyStateDuration)
          : undefined
      }
      style={{
        flex: 1,
        minHeight: 280,
        justifyContent: "center",
        alignItems: "center",
        padding: 24,
        gap: 12,
      }}
    >
      <ThemedView
        style={{
          width: 96,
          height: 96,
          borderRadius: 48,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: theme.primaryContainer,
        }}
      >
        <Ionicons
          name="musical-notes"
          size={44}
          color={theme.onPrimaryContainer}
        />
      </ThemedView>
      <ThemedText type={TextType.L}>{title}</ThemedText>
      <ThemedText style={{ textAlign: "center", color: theme.textTint }}>
        {description}
      </ThemedText>
      {actionText && onPress && (
        <CustomButton
          title={actionText}
          variant="secondary"
          size="medium"
          showShadow={false}
          pressedBackgroundColor={theme.primaryContainer}
          onPress={onPress}
          style={{
            marginTop: 4,
            minHeight: 44,
          }}
        />
      )}
    </Animated.View>
  );
};
