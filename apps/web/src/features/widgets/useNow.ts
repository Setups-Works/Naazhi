"use client";
import { useEffect, useState } from "react";
import { fmtTime } from "../../lib/prefs";

/** How a widget writes a clock time here: the person's 12 or 24 hour choice. */
export const WIDGET_WORDS = { time: (d: Date) => fmtTime(d.toISOString()) };

/** The time, renewed every half minute, so a meeting that is over leaves the widget without a reload. */
export function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}
