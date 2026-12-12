import { commonStyles } from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import {
  getCityName,
  getCityCatalog,
  searchCitiesInBatches,
  type City,
} from "@/services/everyday-tools/clock/cityService";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from "react-native";
import IconButton from "@/components/IconButton";
import PressedButton from "@/components/PressedButton";

export default function CityPicker({
  visible,
  locale,
  selectedIds,
  onSelect,
  onClose,
  multi = false,
  title,
  searchPlaceholder,
  emptyMessage,
  closeLabel,
}: {
  visible: boolean;
  locale: string;
  selectedIds: string[];
  onSelect: (city: City) => void;
  onClose: () => void;
  multi?: boolean;
  title: string;
  searchPlaceholder: string;
  emptyMessage: string;
  closeLabel: string;
}) {
  const { theme } = useTheme();
  const [cities, setCities] = useState<City[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<City[]>([]);
  const [searching, setSearching] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible || cities.length) return;
    let active = true;
    setLoading(true);
    void getCityCatalog()
      .then((items) => {
        if (active) setCities(items);
      })
      .catch((error) => {
        console.error("Could not load offline city catalog:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [cities.length, visible]);

  useEffect(() => {
    if (!visible || !cities.length) return;
    const controller = new AbortController();
    setSearching(true);
    const timer = setTimeout(
      () => {
        void searchCitiesInBatches(
          cities,
          query,
          locale,
          controller.signal,
        ).then(
          (matches) => {
            if (controller.signal.aborted) return;
            setResults(matches);
            setSearching(false);
          },
          (error: unknown) => {
            if (controller.signal.aborted) return;
            console.error("Could not search cities:", error);
            setResults([]);
            setSearching(false);
          },
        );
      },
      query.trim() ? 180 : 0,
    );
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [cities, locale, query, visible]);

  const busy = loading || searching;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
      onShow={() => setQuery("")}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={closeLabel}
        onPress={onClose}
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#0008",
        }}
      >
        <Pressable
          accessible={false}
          onPress={(event) => event.stopPropagation()}
          style={{
            maxHeight: "85%",
            backgroundColor: theme.background,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            padding: 16,
            gap: 12,
          }}
        >
          <View style={[commonStyles.row, { justifyContent: "space-between" }]}>
            <ThemedText type={TextType.L} bold>
              {title}
            </ThemedText>
            <IconButton
              onIcon="close"
              offIcon="close"
              accessibilityLabel={closeLabel}
              onPress={onClose}
            />
          </View>
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={searchPlaceholder}
            placeholderTextColor={theme.textTint}
            style={[
              commonStyles.input,
              {
                color: theme.text,
                backgroundColor: theme.surfaceVariant,
                borderColor: theme.outlineVariant,
              },
            ]}
          />
          {busy ? <ActivityIndicator color={theme.primary} /> : null}
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={{ gap: 6, paddingBottom: 16 }}>
              {results.map((city) => {
                const selected = selectedIds.includes(city.id);
                return (
                  <PressedButton
                    key={city.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${getCityName(city, locale)}, ${city.countryCode}, ${city.timeZone}`}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      onSelect(city);
                      if (!multi) onClose();
                    }}
                    style={{
                      minHeight: 54,
                      borderRadius: 12,
                      paddingHorizontal: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      justifyContent: "space-between",
                      backgroundColor: selected
                        ? theme.primaryContainer
                        : theme.surfaceVariant,
                    }}
                  >
                    <View style={{ flex: 1 }}>
                      <ThemedText bold>
                        {getCityName(city, locale)} · {city.countryCode}
                      </ThemedText>
                      <ThemedText
                        type={TextType.XSM}
                        style={{ color: theme.textTint }}
                      >
                        {city.timeZone}
                      </ThemedText>
                    </View>
                    {selected && (
                      <Ionicons
                        name={multi ? "checkmark-circle" : "checkmark"}
                        size={20}
                        color={theme.primary}
                      />
                    )}
                  </PressedButton>
                );
              })}
              {!busy && results.length === 0 && (
                <ThemedText>{emptyMessage}</ThemedText>
              )}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
