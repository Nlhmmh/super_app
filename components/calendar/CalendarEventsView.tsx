import CustomButton from "@/components/CustomButton";
import { TextType, ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { getCalendarPalette } from "@/theme/calendarTheme";
import { fromDateKey } from "@/utils/myanmarCalendar";
import { useTheme } from "@/theme/ThemeContext";
import * as Notifications from "expo-notifications";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Alert, TextInput } from "react-native";
import { type PersonalEvent, styles } from "./calendarShared";

export function EventsView({
  events,
  saveEvents,
  selectedKey,
}: {
  events: PersonalEvent[];
  saveEvents: (events: PersonalEvent[]) => Promise<void>;
  selectedKey: string;
}) {
  const { t } = useTranslation();
  const { scheme } = useTheme();
  const palette = getCalendarPalette(scheme);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(selectedKey);
  const [reminder, setReminder] = useState(false);

  const addEvent = async () => {
    if (!title.trim() || !fromDateKey(date)) {
      Alert.alert(t("calendar.error"), t("calendar.invalid-date"));
      return;
    }
    const event: PersonalEvent = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: title.trim(),
      date,
      calendar: "gregorian",
      recurring: false,
      reminder,
    };
    await saveEvents([event, ...events]);
    if (reminder) {
      const permission = await Notifications.requestPermissionsAsync();
      if (permission.granted) {
        const triggerDate = fromDateKey(date);
        if (triggerDate) {
          triggerDate.setHours(9, 0, 0, 0);
          if (triggerDate.getTime() > Date.now()) {
            await Notifications.scheduleNotificationAsync({
              content: {
                title: event.title,
                body: t("calendar.event-reminder"),
              },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.DATE,
                date: triggerDate,
              },
            });
          }
        }
      }
    }
    setTitle("");
  };

  const deleteEvent = async (event: PersonalEvent) => {
    await saveEvents(events.filter((item) => item.id !== event.id));
  };

  return (
    <ThemedView style={{ gap: 12, backgroundColor: "transparent" }}>
      <ThemedView
        style={[
          styles.detailCard,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <ThemedText type={TextType.L}>{t("calendar.create-event")}</ThemedText>
        <TextInput
          value={title}
          onChangeText={setTitle}
          accessibilityLabel={t("calendar.event-title")}
          placeholder={t("calendar.event-title")}
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            {
              color: palette.text,
              backgroundColor: palette.surfaceRaised,
              borderColor: palette.border,
            },
          ]}
        />
        <TextInput
          value={date}
          onChangeText={setDate}
          accessibilityLabel={t("calendar.choose-gregorian-date")}
          placeholder="YYYY-MM-DD"
          placeholderTextColor={palette.muted}
          style={[
            styles.input,
            {
              color: palette.text,
              backgroundColor: palette.surfaceRaised,
              borderColor: palette.border,
            },
          ]}
        />
        <CustomButton
          title={
            reminder ? t("calendar.reminder-on") : t("calendar.reminder-off")
          }
          onPress={() => setReminder((value) => !value)}
          variant={reminder ? "tertiary" : "secondary"}
          size="small"
          selected={reminder}
        />
        <CustomButton
          title={t("calendar.save-event")}
          onPress={addEvent}
          variant="primary"
          large
        />
      </ThemedView>

      {events.length === 0 ? (
        <ThemedText>{t("calendar.no-events")}</ThemedText>
      ) : (
        events.map((event) => (
          <ThemedView
            key={event.id}
            style={[
              styles.detailCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <ThemedText type={TextType.L} bold>
              {event.title}
            </ThemedText>
            <ThemedText>{event.date}</ThemedText>
            <CustomButton
              title={t("calendar.delete")}
              accessibilityLabel={`${t("calendar.delete")}: ${event.title}`}
              onPress={() => void deleteEvent(event)}
              variant="destructive"
              size="small"
            />
          </ThemedView>
        ))
      )}
    </ThemedView>
  );
}
