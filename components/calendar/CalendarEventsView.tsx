import { GregorianDatePicker } from "@/components/calendar/CalendarPickerControls";
import CalendarButton from "@/components/calendar/CalendarButton";
import IconButton from "@/components/IconButton";
import { fromDateKey, gregorianToMyanmar, toDateKey } from "@/utils/myanmarCalendar";
import { Ionicons } from "@expo/vector-icons";
import * as Notifications from "expo-notifications";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { FadeOut, LinearTransition, FadeIn } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { fortnightLabel, keyToDate, lunarMonthLabel, useCalendarDisplay } from "./CalendarDisplayContext";
import { DateBlock } from "./CalendarImportantDates";
import type { PersonalEvent } from "./calendarShared";

const REMINDER_HOUR = 9;

async function cancelReminder(event: PersonalEvent): Promise<void> {
  if (!event.notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(event.notificationId);
  } catch (error) {
    console.warn("Could not cancel calendar reminder", error);
  }
}

/** Schedules the 09:00 local reminder; returns its id, or null if not scheduled. */
async function scheduleReminder(title: string, dateKey: string, body: string): Promise<string | null> {
  const triggerDate = fromDateKey(dateKey);
  if (!triggerDate) return null;
  triggerDate.setHours(REMINDER_HOUR, 0, 0, 0);
  if (triggerDate.getTime() <= Date.now()) return null;
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return null;
  return Notifications.scheduleNotificationAsync({
    content: { title, body },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: triggerDate },
  });
}

export function EventsView({
  events,
  saveEvents,
  createRequest,
  onCreateRequestHandled,
}: {
  events: PersonalEvent[];
  saveEvents: (events: PersonalEvent[]) => Promise<void>;
  /** Date key to open the creation sheet for (from a selected date). */
  createRequest: string | null;
  onCreateRequestHandled: () => void;
}) {
  const { t } = useTranslation();
  const { palette, locale, transitionMs } = useCalendarDisplay();
  const [editor, setEditor] = useState<{ event: PersonalEvent | null; dateKey: string } | null>(null);
  const [showPast, setShowPast] = useState(false);
  const todayKey = toDateKey(new Date());

  useEffect(() => {
    if (createRequest) {
      setEditor({ event: null, dateKey: createRequest });
      onCreateRequestHandled();
    }
  }, [createRequest, onCreateRequestHandled]);

  const sorted = useMemo(
    () => [...events].sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)),
    [events],
  );
  const upcoming = sorted.filter((event) => event.date >= todayKey);
  const past = sorted.filter((event) => event.date < todayKey).reverse();
  const visible = showPast ? past : upcoming;
  const groups = useMemo(() => {
    const map = new Map<string, PersonalEvent[]>();
    for (const event of visible) {
      const month = event.date.slice(0, 7);
      const list = map.get(month);
      if (list) list.push(event);
      else map.set(month, [event]);
    }
    return [...map.entries()];
  }, [visible]);

  const save = async (draft: { title: string; dateKey: string; reminder: boolean }, existing: PersonalEvent | null) => {
    if (existing) await cancelReminder(existing);
    let notificationId: string | null = null;
    let reminder = draft.reminder;
    if (draft.reminder) {
      try {
        notificationId = await scheduleReminder(draft.title, draft.dateKey, t("calendar.event-reminder"));
      } catch (error) {
        console.warn("Could not schedule calendar reminder", error);
      }
      if (!notificationId) {
        reminder = false;
        Alert.alert(t("calendar.reminder-not-scheduled-title"), t("calendar.reminder-not-scheduled"));
      }
    }
    const event: PersonalEvent = {
      id: existing?.id ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      title: draft.title,
      date: draft.dateKey,
      calendar: existing?.calendar ?? "gregorian",
      recurring: existing?.recurring ?? false,
      reminder,
      ...(notificationId ? { notificationId } : {}),
    };
    await saveEvents(existing ? events.map((item) => (item.id === existing.id ? event : item)) : [event, ...events]);
    setEditor(null);
  };

  const remove = (event: PersonalEvent) => {
    Alert.alert(t("calendar.delete-event-title"), t("calendar.delete-event-message", { title: event.title }), [
      { text: t("calendar.cancel"), style: "cancel" },
      {
        text: t("calendar.delete"),
        style: "destructive",
        onPress: () => {
          void cancelReminder(event).then(() => saveEvents(events.filter((item) => item.id !== event.id)));
        },
      },
    ]);
  };

  const layout = transitionMs > 0 ? LinearTransition.duration(transitionMs) : undefined;

  return (
    <View style={styles.container}>
      <View style={styles.toolbar}>
        <View style={[styles.toggle, { backgroundColor: palette.surfaceRaised }]}>
          {[false, true].map((pastValue) => {
            const selected = showPast === pastValue;
            return (
              <Pressable
                key={String(pastValue)}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                onPress={() => setShowPast(pastValue)}
                style={[styles.toggleItem, selected && { backgroundColor: palette.primary }]}
              >
                <Text style={[styles.toggleText, { color: selected ? palette.selectedText : palette.text }]}>
                  {t(pastValue ? "calendar.past-events" : "calendar.upcoming-events")}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <CalendarButton
          title={t("calendar.add-event")}
          iconName="add"
          variant="primary"
          size="small"
          onPress={() => setEditor({ event: null, dateKey: todayKey })}
        />
      </View>

      {groups.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: palette.surface, borderColor: palette.border }]}>
          <Ionicons name="bookmark-outline" size={30} color={palette.accents.event} />
          <Text style={[styles.emptyTitle, { color: palette.text }]}>
            {t(showPast ? "calendar.no-past-events" : "calendar.no-events")}
          </Text>
          {!showPast && <Text style={[styles.emptyBody, { color: palette.muted }]}>{t("calendar.no-events-hint")}</Text>}
        </View>
      ) : (
        groups.map(([month, list]) => (
          <Animated.View key={month} layout={layout} style={[styles.group, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text accessibilityRole="header" style={[styles.groupTitle, { color: palette.muted }]}>
              {keyToDate(`${month}-01`).toLocaleDateString(locale, { month: "long", year: "numeric" })}
            </Text>
            {list.map((event) => (
              <EventRow key={event.id} event={event} onEdit={() => setEditor({ event, dateKey: event.date })} onDelete={() => remove(event)} />
            ))}
          </Animated.View>
        ))
      )}

      <EventEditorSheet
        state={editor}
        onClose={() => setEditor(null)}
        onSave={(draft) => save(draft, editor?.event ?? null)}
      />
    </View>
  );
}

function EventRow({ event, onEdit, onDelete }: { event: PersonalEvent; onEdit: () => void; onDelete: () => void }) {
  const { t } = useTranslation();
  const display = useCalendarDisplay();
  const { palette, useBurmese } = display;
  const date = keyToDate(event.date);
  const mm = gregorianToMyanmar(date);
  return (
    <Animated.View entering={display.transitionMs > 0 ? FadeIn.duration(display.transitionMs) : undefined} exiting={display.transitionMs > 0 ? FadeOut.duration(display.transitionMs) : undefined} style={styles.row}>
      <DateBlock startDate={event.date} endDate={event.date} color={palette.accents.event} />
      <Pressable accessibilityRole="button" accessibilityLabel={t("calendar.edit-event", { title: event.title })} onPress={onEdit} style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: palette.text }]}>{event.title}</Text>
        <Text style={[styles.rowMeta, { color: palette.muted }]}>
          {lunarMonthLabel(mm, useBurmese, t)} {fortnightLabel(mm, display, t)}
          {event.reminder ? ` · ${t("calendar.reminder-set")}` : ""}
        </Text>
      </Pressable>
      {event.reminder && <Ionicons name="notifications" size={15} color={palette.gold} accessibilityElementsHidden />}
      <IconButton
        onIcon="trash-outline"
        offIcon="trash-outline"
        accessibilityLabel={`${t("calendar.delete")}: ${event.title}`}
        onPress={onDelete}
        variant="subtle"
        color={palette.accents.public}
        size={18}
        touchTargetSize={44}
      />
    </Animated.View>
  );
}

function EventEditorSheet({
  state,
  onClose,
  onSave,
}: {
  state: { event: PersonalEvent | null; dateKey: string } | null;
  onClose: () => void;
  onSave: (draft: { title: string; dateKey: string; reminder: boolean }) => Promise<void>;
}) {
  const { t } = useTranslation();
  const { palette, useBurmese } = useCalendarDisplay();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => new Date());
  const [reminder, setReminder] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!state) return;
    setTitle(state.event?.title ?? "");
    setDate(keyToDate(state.dateKey));
    setReminder(state.event?.reminder ?? false);
    setError(false);
    setSaving(false);
  }, [state]);

  const submit = async () => {
    if (!title.trim()) {
      setError(true);
      return;
    }
    setSaving(true);
    try {
      await onSave({ title: title.trim(), dateKey: toDateKey(date), reminder });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={state !== null} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={[styles.overlay, { backgroundColor: palette.scrim }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("calendar.cancel")} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[styles.sheet, { backgroundColor: palette.surface, borderColor: palette.border, paddingBottom: 18 + insets.bottom }]}>
          <View style={[styles.grabber, { backgroundColor: palette.border }]} />
          <Text accessibilityRole="header" style={[styles.sheetTitle, { color: palette.text }]}>
            {t(state?.event ? "calendar.edit-event-title" : "calendar.create-event")}
          </Text>
          <Text style={[styles.fieldLabel, { color: palette.muted }]}>{t("calendar.event-title")}</Text>
          <TextInput
            value={title}
            onChangeText={(value) => {
              setTitle(value);
              setError(false);
            }}
            accessibilityLabel={t("calendar.event-title")}
            placeholder={t("calendar.event-title-placeholder")}
            placeholderTextColor={palette.muted}
            maxLength={120}
            autoFocus={!state?.event}
            style={[styles.input, { color: palette.text, backgroundColor: palette.surfaceRaised, borderColor: error ? palette.accents.public : palette.border }]}
          />
          {error && <Text style={[styles.errorText, { color: palette.accents.public }]}>{t("calendar.error-event-title")}</Text>}
          <Text style={[styles.fieldLabel, { color: palette.muted }]}>{t("calendar.event-date")}</Text>
          <GregorianDatePicker date={date} onChange={setDate} useBurmese={useBurmese} />
          <View style={[styles.switchRow, { borderColor: palette.border }]}>
            <View style={styles.switchCopy}>
              <Text style={[styles.rowTitle, { color: palette.text }]}>{t("calendar.reminder")}</Text>
              <Text style={[styles.rowMeta, { color: palette.muted }]}>{t("calendar.reminder-hint")}</Text>
            </View>
            <Switch
              accessibilityLabel={t("calendar.reminder")}
              value={reminder}
              onValueChange={setReminder}
              trackColor={{ false: palette.switchTrackOff, true: palette.switchTrackOn }}
              thumbColor={reminder ? palette.switchThumbOn : palette.switchThumbOff}
            />
          </View>
          <View style={styles.sheetActions}>
            <CalendarButton title={t("calendar.cancel")} variant="secondary" onPress={onClose} style={styles.flex} />
            <CalendarButton title={t("calendar.save-event")} variant="primary" loading={saving} disabled={saving} onPress={() => void submit()} style={styles.flex} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { gap: 10 },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  toggle: {
    flex: 1,
    flexDirection: "row",
    borderRadius: 12,
    padding: 3,
  },
  toggleItem: {
    flex: 1,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    paddingHorizontal: 4,
  },
  toggleText: {
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  empty: {
    alignItems: "center",
    gap: 6,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 28,
    paddingHorizontal: 20,
  },
  emptyTitle: { fontSize: 15, fontWeight: "700", textAlign: "center" },
  emptyBody: { fontSize: 12, lineHeight: 18, textAlign: "center" },
  group: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 6,
  },
  groupTitle: {
    fontSize: 12,
    fontWeight: "700",
    letterSpacing: 0.4,
  },
  row: {
    minHeight: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  rowCopy: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    justifyContent: "center",
  },
  rowTitle: { fontSize: 14, fontWeight: "600" },
  rowMeta: { fontSize: 11, lineHeight: 16 },
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingTop: 8,
    gap: 8,
  },
  grabber: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 4,
  },
  sheetTitle: { fontSize: 18, fontWeight: "700", marginBottom: 4 },
  fieldLabel: { fontSize: 12 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 15,
  },
  errorText: { fontSize: 12 },
  switchRow: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    marginTop: 4,
  },
  switchCopy: { flex: 1 },
  sheetActions: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  flex: { flex: 1 },
});
