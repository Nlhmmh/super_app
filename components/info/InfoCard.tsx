import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { useTheme } from "@/theme/ThemeContext";

const InfoCard = ({
  title,
  info,
  link,
  oneLineMode,
  openLink,
}: {
  title: string;
  info: string | number | null | undefined;
  link?: string;
  oneLineMode?: boolean;
  openLink?: boolean;
}) => {
  const { theme } = useTheme();
  return (
    <ThemedView
      style={{
        minHeight: 40,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        paddingVertical: 5,
        backgroundColor: "transparent",
      }}
    >
      <ThemedText
        type={TextType.SM}
        style={{ flex: 1, color: theme.onSurfaceVariant }}
      >
        {title}
      </ThemedText>
      <ThemedText
        type={
          link ? (openLink ? TextType.OPEN_LINK : TextType.LINK) : TextType.M
        }
        link={link || undefined}
        style={{
          flex: 1.1,
          textAlign: "right",
          fontWeight: "600",
        }}
        oneLineMode={oneLineMode}
      >
        {info}
      </ThemedText>
    </ThemedView>
  );
};

export default InfoCard;
