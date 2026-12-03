import { Panel, commonStyles } from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import { searchCurrencies } from "@/services/everyday-tools/currency/currencyCatalog";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, TextInput, View } from "react-native";
import PressedButton from "@/components/PressedButton";

export default function CurrencyPicker({
  visible,
  locale,
  selected,
  recentCodes,
  searchPlaceholder,
  emptyMessage,
  closeLabel,
  favoriteLabel,
  unfavoriteLabel,
  sectionLabels,
  onSelect,
  onClose,
  onToggleFavorite,
  favorites,
}: {
  visible: boolean;
  locale: string;
  selected: string;
  favorites: string[];
  recentCodes: string[];
  searchPlaceholder: string;
  emptyMessage: string;
  closeLabel: string;
  favoriteLabel: string;
  unfavoriteLabel: string;
  sectionLabels: {
    favorites: string;
    recent: string;
    popular: string;
    all: string;
  };
  onSelect: (code: string) => void;
  onToggleFavorite: (code: string) => void;
  onClose: () => void;
}) {
  const { theme } = useTheme();
  const [query, setQuery] = useState("");
  const groups = useMemo(() => {
    const results = searchCurrencies(query, locale);
    if (query.trim()) return [{ title: "", items: results }];
    const available = new Map(results.map((item) => [item.code, item]));
    const seen = new Set<string>();
    const makeGroup = (title: string, codes: string[]) => ({
      title,
      items: codes.flatMap((code) => {
        const currency = available.get(code);
        if (!currency || seen.has(code)) return [];
        seen.add(code);
        return [currency];
      }),
    });
    const popularCodes = [
      "USD",
      "MMK",
      "EUR",
      "GBP",
      "JPY",
      "SGD",
      "THB",
      "NZD",
      "AUD",
      "CAD",
    ];
    return [
      makeGroup(sectionLabels.favorites, favorites),
      makeGroup(sectionLabels.recent, recentCodes),
      makeGroup(sectionLabels.popular, popularCodes),
      makeGroup(sectionLabels.all, [...available.keys()].sort()),
    ].filter((group) => group.items.length > 0);
  }, [favorites, locale, query, recentCodes, sectionLabels]);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable
        onPress={onClose}
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#0008",
        }}
      >
        <Pressable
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
              {selected}
            </ThemedText>
            <PressedButton onPress={onClose} accessibilityLabel={closeLabel}>
              <Ionicons name="close" size={24} color={theme.text} />
            </PressedButton>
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
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={{ gap: 6, paddingBottom: 16 }}>
              {groups.map((group) => (
                <View key={group.title || "results"} style={{ gap: 5 }}>
                  {group.title ? (
                    <ThemedText type={TextType.SM} bold>
                      {group.title}
                    </ThemedText>
                  ) : null}
                  {group.items.map((currency) => (
                    <View
                      key={currency.code}
                      style={{
                        minHeight: 52,
                        borderRadius: 12,
                        paddingHorizontal: 10,
                        flexDirection: "row",
                        alignItems: "center",
                        backgroundColor:
                          selected === currency.code
                            ? theme.primaryContainer
                            : theme.surfaceVariant,
                      }}
                    >
                      <PressedButton
                        accessibilityRole="button"
                        accessibilityState={{
                          selected: selected === currency.code,
                        }}
                        onPress={() => {
                          onSelect(currency.code);
                          setQuery("");
                          onClose();
                        }}
                        style={{
                          flex: 1,
                          minHeight: 52,
                          justifyContent: "center",
                        }}
                      >
                        <ThemedText bold>
                          {currency.code} · {currency.name}
                        </ThemedText>
                        <ThemedText
                          type={TextType.XSM}
                          style={{ color: theme.textTint }}
                        >
                          {currency.country}
                        </ThemedText>
                      </PressedButton>
                      <PressedButton
                        accessibilityRole="button"
                        accessibilityLabel={`${favorites.includes(currency.code) ? unfavoriteLabel : favoriteLabel} ${currency.code}`}
                        onPress={() => onToggleFavorite(currency.code)}
                        style={{
                          width: 42,
                          height: 44,
                          alignItems: "center",
                          justifyContent: "center",
                        }}
                      >
                        <Ionicons
                          name={
                            favorites.includes(currency.code)
                              ? "star"
                              : "star-outline"
                          }
                          size={19}
                          color={theme.primary}
                        />
                      </PressedButton>
                    </View>
                  ))}
                </View>
              ))}
              {groups.length === 0 && (
                <Panel>
                  <ThemedText>{emptyMessage}</ThemedText>
                </Panel>
              )}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
