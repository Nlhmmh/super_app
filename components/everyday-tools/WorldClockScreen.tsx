import CityPicker from "@/components/everyday-tools/CityPicker";
import {
  ActionButton,
  Panel,
  ScreenShell,
  commonStyles,
} from "@/components/everyday-tools/ui";
import { TextType, ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/theme/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, ScrollView, View } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { useWorldClock } from "@/hooks/everyday-tools/useWorldClock";

function AnalogClock({
  hour,
  minute,
  second,
  color,
  surface,
}: {
  hour: number;
  minute: number;
  second: number;
  color: string;
  surface: string;
}) {
  const hands = [
    { angle: hour * 30 + minute * 0.5, length: 28, width: 4 },
    { angle: minute * 6 + second * 0.1, length: 42, width: 2.5 },
  ];
  return (
    <Svg width={118} height={118} viewBox="0 0 120 120">
      <Circle
        cx="60"
        cy="60"
        r="55"
        fill={surface}
        stroke={color}
        strokeWidth="2"
      />
      {Array.from({ length: 12 }, (_, index) => {
        const angle = ((index * 30 - 90) * Math.PI) / 180;
        const x1 = 60 + Math.cos(angle) * 44;
        const y1 = 60 + Math.sin(angle) * 44;
        const x2 = 60 + Math.cos(angle) * 49;
        const y2 = 60 + Math.sin(angle) * 49;
        return (
          <Line
            key={index}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={color}
            strokeWidth="2"
          />
        );
      })}
      {hands.map((hand, index) => {
        const angle = ((hand.angle - 90) * Math.PI) / 180;
        return (
          <Line
            key={index}
            x1="60"
            y1="60"
            x2={60 + Math.cos(angle) * hand.length}
            y2={60 + Math.sin(angle) * hand.length}
            stroke={color}
            strokeWidth={hand.width}
            strokeLinecap="round"
          />
        );
      })}
      <Circle cx="60" cy="60" r="3" fill={color} />
    </Svg>
  );
}

export default function WorldClockScreen() {
  const { t, i18n } = useTranslation();
  const { theme } = useTheme();
  const locale = i18n.language || "en-US";
  const {
    cityCards,
    cityIds,
    clockMode,
    loading,
    pickerVisible,
    openCityPicker,
    closeCityPicker,
    addCity,
    setReferenceCity,
    openTimezoneConverter,
    reorderCity,
    removeCity,
  } = useWorldClock();

  return (
    <ScreenShell title={t("everydayTools.worldClock.title")} settings>
      <ScrollView contentContainerStyle={commonStyles.content}>
        <Panel>
          <ActionButton
            label={t("everydayTools.worldClock.addCity")}
            icon="add"
            style={{ alignSelf: "stretch", width: "100%" }}
            onPress={openCityPicker}
          />
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.worldClock.clockAccuracy")}
          </ThemedText>
        </Panel>

        {loading ? (
          <Panel>
            <View style={[commonStyles.row, { justifyContent: "center" }]}>
              <ActivityIndicator color={theme.primary} />
              <ThemedText>{t("general.loading")}</ThemedText>
            </View>
          </Panel>
        ) : null}
        {!loading && cityCards.map((card) => {
          const { city } = card;
          return (
            <Panel
              key={city.id}
              style={{
                borderColor: card.isReference
                  ? theme.primary
                  : theme.outlineVariant,
              }}
            >
              <View style={[commonStyles.row, { alignItems: "flex-start" }]}>
                {clockMode === "analog" && (
                  <AnalogClock
                    hour={card.localTime.hour}
                    minute={card.localTime.minute}
                    second={card.localTime.second}
                    color={theme.primary}
                    surface={theme.surfaceVariant}
                  />
                )}
                <View style={{ flex: 1, gap: 2 }}>
                  <View
                    style={[
                      commonStyles.row,
                      { justifyContent: "space-between" },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <ThemedText type={TextType.L} bold numberOfLines={1}>
                        {card.cityName} · {city.countryCode}
                      </ThemedText>
                      <ThemedText
                        type={TextType.XSM}
                        style={{ color: theme.textTint }}
                      >
                        {card.offsetLabel}
                      </ThemedText>
                    </View>
                    <Ionicons
                      name={card.isNight ? "moon" : "sunny"}
                      size={20}
                      color={card.isNight ? theme.secondary : theme.primary}
                    />
                  </View>
                  {clockMode === "digital" ? (
                    <ThemedText type={TextType.XXL} bold>
                      {card.timeLabel}
                    </ThemedText>
                  ) : (
                    <ThemedText type={TextType.XL} bold>
                      {card.timeLabel}
                    </ThemedText>
                  )}
                  <ThemedText type={TextType.SM}>
                    {card.dateLabel}
                  </ThemedText>
                  <ThemedText
                    type={TextType.XSM}
                    style={{ color: theme.textTint }}
                  >
                    {card.statusLabel}
                  </ThemedText>
                  {card.transitionLabel ? (
                    <ThemedText
                      type={TextType.XSM}
                      style={{ color: theme.textTint }}
                    >
                      {card.transitionLabel}
                    </ThemedText>
                  ) : null}
                  <View style={[commonStyles.wrap, { marginTop: 6 }]}>
                    <ActionButton
                      label={t("everydayTools.worldClock.setReference")}
                      icon="pin-outline"
                      compact
                      variant={card.isReference ? "primary" : "secondary"}
                      selected={card.isReference}
                      onPress={() => setReferenceCity(city.id)}
                    />
                    <ActionButton
                      label={t("everydayTools.worldClock.timezoneConverter")}
                      icon="swap-horizontal-outline"
                      compact
                      variant="secondary"
                      onPress={() => openTimezoneConverter(city.id)}
                    />
                    <ActionButton
                      label=""
                      accessibilityLabel={t("everydayTools.worldClock.moveUp")}
                      icon="arrow-up"
                      compact
                      variant="secondary"
                      style={{ width: 44, minHeight: 44 }}
                      onPress={() => reorderCity(city.id, -1)}
                    />
                    <ActionButton
                      label=""
                      accessibilityLabel={t(
                        "everydayTools.worldClock.moveDown",
                      )}
                      icon="arrow-down"
                      compact
                      variant="secondary"
                      style={{ width: 44, minHeight: 44 }}
                      onPress={() => reorderCity(city.id, 1)}
                    />
                    <ActionButton
                      label={t("everydayTools.worldClock.removeCity")}
                      icon="close"
                      compact
                      variant="danger"
                      style={{ minHeight: 44 }}
                      onPress={() => removeCity(city.id)}
                    />
                  </View>
                </View>
              </View>
            </Panel>
          );
        })}
        {!loading && cityCards.length === 0 && (
          <Panel>
            <ThemedText type={TextType.M}>
              {t("everydayTools.worldClock.noCities")}
            </ThemedText>
          </Panel>
        )}
        <Panel>
          <ThemedText type={TextType.XSM} style={{ color: theme.textTint }}>
            {t("everydayTools.worldClock.cityDataCredit")}
          </ThemedText>
        </Panel>
      </ScrollView>
      <CityPicker
        visible={pickerVisible}
        locale={locale}
        selectedIds={cityIds}
        title={t("everydayTools.worldClock.addCity")}
        searchPlaceholder={t("everydayTools.worldClock.searchCity")}
        emptyMessage={t("everydayTools.worldClock.noCityResults")}
        closeLabel={t("everydayTools.closePicker")}
        multi
        onSelect={addCity}
        onClose={closeCityPicker}
      />
    </ScreenShell>
  );
}
