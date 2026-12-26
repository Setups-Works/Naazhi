"use client";
import { useEffect, useState } from "react";
import { isoDate } from "../lib/dates";

/**
 * Today's date (YYYY-MM-DD) that stays right: it moves on at midnight, and when a tab or the desktop window that slept through midnight
 * is looked at again. Use it instead of `useMemo(() => isoDate(), [])`, which keeps yesterday until the page is reloaded.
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
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return today;
}
