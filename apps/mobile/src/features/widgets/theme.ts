import { WIDGET_TINTS, type WidgetTint } from "@untitled/logic/customWidgets";

import { paletteFor, tintsFor } from "@/constants/theme";

/** The colours of one look, from the app's own design tokens (a widget can't import tokens; the app hands them over). */
export type WidgetLook = { fg: string; muted: string; late: string; fill: string; onFill: string; button: string; card: Record<WidgetTint, string> };

const look = (dark: boolean): WidgetLook => {
  const P = paletteFor(dark);
  const T = tintsFor(dark);
  return { fg: P.fg, muted: P.fgMuted, late: P.clayFg, fill: P.fillDark, onFill: P.onDark, button: P.surface, card: Object.fromEntries(WIDGET_TINTS.map((t) => [t, T[t].bg])) as Record<WidgetTint, string> };
};

/** Both looks go along, so a widget follows the phone from light to dark by itself. */
export const widgetLooks = () => ({ light: look(false), dark: look(true) });
export type WidgetLooks = ReturnType<typeof widgetLooks>;
