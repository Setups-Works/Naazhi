"use client";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { cleanOrder, moveItem } from "@untitled/logic/homeLayout";

/** The Home cards by column, in their default order. A person's own order is saved in this browser. */
export const HOME_COLUMNS = {
  main: ["today", "recent"],
  side: ["journal", "health", "reader", "insights"],
} as const;

export type HomeColumn = keyof typeof HOME_COLUMNS;
type Layout = Record<HomeColumn, string[]>;
type Saved = { layout: Layout; hidden: string[] };

/** v3: the day card took in the schedule, so orders saved for the older cards are dropped. */
const KEY = "up_home_layout_v3";
const COLUMNS = Object.keys(HOME_COLUMNS) as HomeColumn[];

function read(): Saved {
  let saved: Partial<Record<HomeColumn | "hidden", unknown>> = {};
  try {
    const raw = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as unknown;
    if (raw && typeof raw === "object") saved = raw as typeof saved;
  } catch {
    /* storage unavailable or damaged: use the default order */
  }
  const known: readonly string[] = [...HOME_COLUMNS.main, ...HOME_COLUMNS.side];
  const hidden = Array.isArray(saved.hidden) ? saved.hidden.filter((id): id is string => known.includes(id as string)) : [];
  return { layout: { main: cleanOrder(saved.main, HOME_COLUMNS.main), side: cleanOrder(saved.side, HOME_COLUMNS.side) }, hidden };
}

/**
 * Which Home sections show and in what order. A section can be hidden, or dragged while Home is being edited. A card moves when the pointer passes the middle of its neighbour (so a tall card can't make
 * two cards swap back and forth), and the arrow keys do the same from the handle so it works without a pointer. Cards stay in
 * their column; each column keeps its own order.
 */
export function useHomeLayout() {
  const [{ layout, hidden }, setSaved] = useState<Saved>(read);
  const [dragging, setDragging] = useState<string | null>(null);
  const latest = useRef<Saved>({ layout, hidden });
  const refocus = useRef<string | null>(null);

  useEffect(() => {
    if (!refocus.current) return;
    document.querySelector<HTMLElement>(`[data-drag-handle="${refocus.current}"]`)?.focus();
    refocus.current = null;
  });

  const keep = useCallback((next: Saved) => {
    latest.current = next;
    setSaved(next);
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ ...next.layout, hidden: next.hidden }));
    } catch {
      /* ignore */
    }
  }, []);
  const place = useCallback(
    (col: HomeColumn, id: string, overId: string) => {
      const { layout: now, hidden: off } = latest.current;
      keep({ layout: { ...now, [col]: moveItem(now[col], now[col].indexOf(id), now[col].indexOf(overId)) }, hidden: off });
    },
    [keep],
  );
  const toggleHidden = (id: string) => {
    const { layout: now, hidden: off } = latest.current;
    keep({ layout: now, hidden: off.includes(id) ? off.filter((x) => x !== id) : [...off, id] });
  };

  const columnOf = (id: string): HomeColumn => COLUMNS.find((c) => layout[c].includes(id)) ?? "main";
  const cardsIn = (col: HomeColumn) => [...document.querySelectorAll<HTMLElement>(`[data-home-col="${col}"] > [data-drag-id]`)];

  /** Props for a card's drag handle. */
  const handleProps = (id: string) => {
    const col = columnOf(id);
    return {
      "data-drag-handle": id,
      onPointerDown: (e: PointerEvent<HTMLElement>) => {
        if (e.button !== 0) return;
        e.preventDefault();
        setDragging(id);
        const el = cardsIn(col).find((c) => c.dataset.dragId === id);
        const grab = { x: e.clientX, y: e.clientY, top: el?.getBoundingClientRect().top ?? 0 };
        /** Keeps the card under the pointer: its offset is the pointer's travel minus where the layout has already moved it. */
        const follow = (ev: { clientX: number; clientY: number }) => {
          if (!el) return;
          el.style.transform = "";
          const shifted = el.getBoundingClientRect().top - grab.top;
          el.style.transform = `translate3d(${ev.clientX - grab.x}px, ${ev.clientY - grab.y - shifted}px, 0)`;
        };
        const move = (ev: globalThis.PointerEvent) => {
          if (el) el.style.transform = ""; // measure the cards where the layout puts them, not under the pointer
          const cards = cardsIn(col);
          const from = cards.findIndex((c) => c.dataset.dragId === id);
          const over = cards.findIndex((c) => {
            const r = c.getBoundingClientRect();
            return ev.clientY >= r.top && ev.clientY <= r.bottom;
          });
          if (from >= 0 && over >= 0 && over !== from) {
            const r = cards[over].getBoundingClientRect();
            const past = over > from ? ev.clientY > r.top + r.height / 2 : ev.clientY < r.top + r.height / 2;
            if (past) place(col, id, cards[over].dataset.dragId ?? id);
          }
          follow(ev);
          // The reorder lands on the next render; re-apply so the card does not jump for a frame.
          requestAnimationFrame(() => follow(ev));
        };
        const end = () => {
          if (el) el.style.transform = "";
          setDragging(null);
          window.removeEventListener("pointermove", move);
          window.removeEventListener("pointerup", end);
          window.removeEventListener("pointercancel", end);
        };
        window.addEventListener("pointermove", move);
        window.addEventListener("pointerup", end);
        window.addEventListener("pointercancel", end);
      },
      onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
        if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
        e.preventDefault();
        const cards = cardsIn(col);
        const from = cards.findIndex((c) => c.dataset.dragId === id);
        const target = cards[from + (e.key === "ArrowUp" ? -1 : 1)];
        if (!target?.dataset.dragId) return;
        refocus.current = id;
        place(col, id, target.dataset.dragId);
      },
    };
  };

  return { layout, hidden, dragging, handleProps, toggleHidden };
}
