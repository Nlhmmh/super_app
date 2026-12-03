import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import TouchableOpacity from "@/components/PressedButton";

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
      <TouchableOpacity
        onPress={onPress}
        style={{
          backgroundColor: theme.primaryContainer,
          borderRadius: 24,
          paddingHorizontal: 20,
          paddingVertical: 12,
        }}
      >
        <ThemedText bold style={{ color: theme.onPrimaryContainer }}>
          {buttonText}
        </ThemedText>
      </TouchableOpacity>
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

  return (
    <ThemedView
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
        <TouchableOpacity
          onPress={onPress}
          style={{
            marginTop: 4,
            backgroundColor: theme.secondaryContainer,
            paddingHorizontal: 18,
            paddingVertical: 10,
            borderRadius: 24,
          }}
        >
          <ThemedText bold style={{ color: theme.onSecondaryContainer }}>
            {actionText}
          </ThemedText>
        </TouchableOpacity>
      )}
    </ThemedView>
  );
};
