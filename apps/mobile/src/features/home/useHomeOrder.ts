import AsyncStorage from "@react-native-async-storage/async-storage";
import { cleanOrder } from "@untitled/logic";
import { useCallback, useEffect, useState } from "react";

import { useAppState } from "@/providers/AppState";

/**
 * The Home sections by column, in their default order. A phone shows them as one list in this order; a wide screen puts each group in
 * its own column, like the web Home.
 */
export const HOME_COLUMNS = {
  main: ["today", "recent"],
  side: ["journal", "health", "reader", "insights"],
} as const;

/** The Home sections in their default order. */
export const HOME_SECTIONS = [...HOME_COLUMNS.main, ...HOME_COLUMNS.side] as const;

export type HomeArrangement = { order: string[]; hidden: string[] };

/** Which Home sections a person shows and in what order, kept on this device per account. */
export function useHomeOrder() {
  const { user } = useAppState();
  // 2: the day card took in the schedule, so orders saved for the older cards are not read.
  const key = user ? `home-layout-2:${user.id}` : null;
  const [arrangement, setArrangement] = useState<HomeArrangement>({ order: [...HOME_SECTIONS], hidden: [] });

  useEffect(() => {
    if (!key) return;
    let active = true;
    void AsyncStorage.getItem(key)
      .then((raw) => {
        if (!active || !raw) return;
        const saved = JSON.parse(raw) as { order?: unknown; hidden?: unknown };
        const known: readonly string[] = HOME_SECTIONS;
        setArrangement({ order: cleanOrder(saved.order, HOME_SECTIONS), hidden: Array.isArray(saved.hidden) ? saved.hidden.filter((id): id is string => known.includes(id as string)) : [] });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [key]);

  const save = useCallback(
    (next: HomeArrangement) => {
      setArrangement(next);
      if (key) void AsyncStorage.setItem(key, JSON.stringify(next)).catch(() => undefined);
    },
    [key],
  );

  return [arrangement, save] as const;
}
