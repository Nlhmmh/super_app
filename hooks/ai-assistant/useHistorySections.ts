import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";
import { AppState } from "react-native";
import {
  groupHistory,
  nextMidnight,
  type HistorySection,
} from "@/utils/ai-assistant/history";
import type { AiConversation } from "@/utils/ai-assistant/types";

export function useHistorySections(
  conversations: AiConversation[],
  query: string,
) {
  const focused = useIsFocused();
  const [now, setNow] = useState(Date.now);
  const [sections, setSections] = useState<HistorySection[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!focused) return;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const current = Date.now();
      setNow(current);
      timer = setTimeout(refresh, nextMidnight(current) - current);
    }
    refresh();
    const listener = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      clearTimeout(timer);
      listener.remove();
    };
  }, [focused]);
  useEffect(() => {
    if (!focused) return;
    let current = true;
    if (conversations.length > 250) setLoading(true);
    void groupHistory(conversations, query, now, () => current).then(
      (result) => {
        if (current && result) {
          setSections(result);
          setLoading(false);
        }
      },
    );
    return () => {
      current = false;
    };
  }, [conversations, query, now, focused]);
  return { sections, loading };
}
