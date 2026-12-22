import TouchableOpacity from "@/components/PressedButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import {
  getFormatCodecLabel,
  sortFormatsByPreference,
  type DownloadFormatLike,
  type MediaKind,
} from "@/utils/media-tools/formatGroups";
import {
  estimateDownloadSize,
  needsAudioMerge,
} from "@/utils/media-tools/downloadSelection";
import { Ionicons } from "@expo/vector-icons";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  FlatList,
  Modal,
  Pressable,
  View,
  useWindowDimensions,
} from "react-native";
import { formatBytes } from "../mediaShared";

type Row = { id: string | null; title: string; detail: string };

/**
 * Bottom sheet listing every underlying format variant of the active
 * quality tile (ignoring advanced filters, so no variant is ever hidden).
 * "Auto" returns to the deterministic default.
 */
export default function FormatVariantSelector({
  visible,
  onClose,
  mediaType,
  heading,
  formats,
  allFormats,
  selectedId,
  autoId,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  mediaType: MediaKind;
  heading: string;
  formats: readonly DownloadFormatLike[];
  allFormats: readonly DownloadFormatLike[];
  /** Explicitly chosen format ID, or null for Auto. */
  selectedId: string | null;
  /** Format ID that Auto currently resolves to. */
  autoId: string | null;
  onSelect: (id: string | null) => void;
}) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const rows = useMemo<Row[]>(() => {
    const describe = (format: DownloadFormatLike): Row => {
      const size = estimateDownloadSize(format, allFormats).bytes;
      const title = [
        format.ext?.toUpperCase() ?? null,
        getFormatCodecLabel(format, mediaType),
        mediaType === "video" && format.fps
          ? t("mediaTools.fpsValue", { value: Math.round(format.fps) })
          : null,
        mediaType === "audio" && format.audioBitrate
          ? t("mediaTools.kbpsValue", {
              value: Math.round(format.audioBitrate),
            })
          : null,
      ]
        .filter(Boolean)
        .join(" · ");
      return {
        id: format.formatId,
        title: title || format.note || format.formatId,
        detail: [
          size !== null
            ? `~${formatBytes(size)}`
            : t("mediaTools.sizeUnavailable"),
          needsAudioMerge(format) ? t("mediaTools.mergeNote") : null,
        ]
          .filter(Boolean)
          .join(" · "),
      };
    };
    const auto = formats.find((format) => format.formatId === autoId);
    return [
      {
        id: null,
        title: t("mediaTools.formatAuto"),
        detail: auto ? describe(auto).title : "",
      },
      ...sortFormatsByPreference(formats, mediaType).map(describe),
    ];
  }, [allFormats, autoId, formats, mediaType, t]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("mediaTools.cancel")}
          onPress={onClose}
          style={{
            position: "absolute",
            top: 0,
            right: 0,
            bottom: 0,
            left: 0,
            backgroundColor: "rgba(0,0,0,0.56)",
          }}
        />
        <View
          style={{
            maxHeight: Math.min(height * 0.7, height - insets.top - 16),
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            paddingTop: 16,
            backgroundColor: theme.surface,
          }}
        >
          <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 2 }}>
            <ThemedText bold style={{ color: theme.onSurface }}>
              {t("mediaTools.formatVariants")}
            </ThemedText>
            <ThemedText type={TextType.SM} style={{ color: theme.textTint }}>
              {heading}
            </ThemedText>
          </View>
          <FlatList
            data={rows}
            keyExtractor={(row) => row.id ?? "auto"}
            contentContainerStyle={{ paddingBottom: 16 + insets.bottom }}
            renderItem={({ item }) => {
              const selected = item.id === selectedId;
              return (
                <TouchableOpacity
                  accessibilityRole="radio"
                  accessibilityLabel={`${item.title}${item.detail ? `, ${item.detail}` : ""}`}
                  accessibilityState={{ selected, checked: selected }}
                  onPress={() => {
                    onSelect(item.id);
                    onClose();
                  }}
                  animatePress
                  hapticFeedback="selection"
                  showShadow={false}
                  pressedBackgroundColor={theme.primaryContainer}
                  style={{
                    minHeight: 56,
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 12,
                    paddingHorizontal: 20,
                    paddingVertical: 8,
                    backgroundColor: selected
                      ? theme.primaryContainer
                      : "transparent",
                  }}
                >
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <ThemedText
                      bold
                      style={{
                        color: selected
                          ? theme.onPrimaryContainer
                          : theme.onSurface,
                      }}
                    >
                      {item.title}
                    </ThemedText>
                    {item.detail ? (
                      <ThemedText
                        type={TextType.SM}
                        style={{
                          color: selected
                            ? theme.onPrimaryContainer
                            : theme.textTint,
                        }}
                      >
                        {item.detail}
                      </ThemedText>
                    ) : null}
                  </View>
                  <Ionicons
                    name={selected ? "radio-button-on" : "radio-button-off"}
                    size={20}
                    color={theme.primary}
                  />
                </TouchableOpacity>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
}
