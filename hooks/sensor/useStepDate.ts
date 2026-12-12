import { useEffect, useState } from "react";
import { localDateKey } from "@/utils/stepCounter";

export function useStepDate(active: boolean): string {
  const [day, setDay] = useState(() => localDateKey(new Date()));

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout>;
    function updateDay() {
      const now = new Date();
      setDay(localDateKey(now));
      const nextDay = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      timer = setTimeout(
        updateDay,
        Math.max(1, nextDay.getTime() - now.getTime()),
      );
    }
    updateDay();
    return () => clearTimeout(timer);
  }, [active]);

  return day;
}
