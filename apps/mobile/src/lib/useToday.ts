import { useEffect, useState } from "react";
import { AppState } from "react-native";

import { isoDate } from "./dates";

/**
 * Today's date (YYYY-MM-DD) that stays right: it moves on at midnight, and when the app comes back after sleeping through it
 * (the web's apps/web/src/hooks/useToday.ts). Screens in the tabs stay mounted for days, so a date read once goes stale.
 */
export function useToday() {
  const [today, setToday] = useState(() => isoDate());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const check = () => {
      setToday(isoDate());
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(check, midnight.getTime() - now.getTime() + 1000);
    };
    check();
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => {
      clearTimeout(timer);
      sub.remove();
    };
  }, []);
  return today;
}
