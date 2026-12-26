"use no memo"; // widget components are called by the widget renderer, not React: the compiler's memo hooks would throw there
import { WIDGET_SCHEME } from "@untitled/logic";
import { WIDGET_PARTS as P } from "@untitled/logic/customWidgets";
import type { HomeFace, HomeLine } from "@untitled/logic/homeWidgets";
import { FlexWidget, TextWidget, type HexColor } from "react-native-android-widget";

import type { WidgetLook } from "../theme";

/** Room between the widget's edge and what is in it, in dp. */
export const PAD = 14;
/** What a tap sends to the handler (index.tsx). Everything else opens the app by itself. */
export const TICK = "TICK";
export const LATER = "LATER";
export const PAGE = "PAGE";
export const REFRESH = "REFRESH";

const hex = (color: string) => color as HexColor;
const app = (path: string) => ({ clickAction: "OPEN_URI" as const, clickActionData: { uri: `${WIDGET_SCHEME}${path}` } });
/** Something in another service opens there, like Gmail. */
const target = (l: HomeLine) => (l.web.startsWith("https://") ? { clickAction: "OPEN_URI" as const, clickActionData: { uri: l.web } } : app(l.app));

function Words({ text, size, color, height, bold, lines = 1 }: { text: string; size: number; color: string; height: number; bold?: boolean; lines?: number }) {
  // Text keeps to the row it was given, whatever the phone's font size: a widget can't grow with it.
  return <TextWidget text={text} maxLines={lines} truncate="END" allowFontScaling={false} style={{ width: "match_parent", height: height * lines, fontSize: size, color: hex(color), fontWeight: bold ? "600" : "normal" }} />;
}

/** One widget of any kind: the same rows, sizes and colours as on the iPhone and in Workspace. To-dos can be ticked or put off, a long list has pages, and every row opens. */
export function HomeWidget({ face, message, look, ticked, moved, narrow }: { face: HomeFace | null; message: string; look: WidgetLook; ticked: readonly string[]; moved: Readonly<Record<string, string>>; narrow: boolean }) {
  const card = { width: "match_parent", height: "match_parent", borderRadius: 22, padding: PAD, flexDirection: "column", flexGap: P.gap } as const;
  if (!face)
    return (
      <FlexWidget {...app("/workspace")} style={{ ...card, backgroundColor: hex(look.card.green) }}>
        <Words text="Naazhi" size={15} color={look.fg} height={P.title} bold />
        <Words text={message} size={14} color={look.muted} height={P.line} lines={3} />
      </FlexWidget>
    );
  return (
    <FlexWidget {...app("/workspace")} style={{ ...card, backgroundColor: hex(look.card[face.tint]) }}>
      <FlexWidget style={{ width: "match_parent", height: P.title, flexDirection: "row", alignItems: "center", flexGap: 8 }}>
        <FlexWidget style={{ flex: 1 }}>
          <Words text={face.title} size={15} color={look.fg} height={P.title} bold />
        </FlexWidget>
        {face.note ? <TextWidget text={face.note} maxLines={1} allowFontScaling={false} style={{ fontSize: 12, color: hex(look.muted) }} /> : null}
        {face.page ? (
          <FlexWidget clickAction={PAGE} accessibilityLabel={`Page ${face.page.replace("/", " of ")}. Show more`} style={{ height: P.title, paddingHorizontal: 6, alignItems: "center", justifyContent: "center" }}>
            <TextWidget text={`${face.page} ›`} maxLines={1} allowFontScaling={false} style={{ fontSize: 12, color: hex(look.muted) }} />
          </FlexWidget>
        ) : null}
        <FlexWidget clickAction={REFRESH} accessibilityLabel="Refresh" style={{ width: 26, height: P.title, alignItems: "center", justifyContent: "center" }}>
          <TextWidget text="↻" allowFontScaling={false} style={{ fontSize: 16, color: hex(look.muted) }} />
        </FlexWidget>
      </FlexWidget>
      {/* No empty items may be left in this list: the library only drops those one level up, and fails on the rest, which leaves the widget blank. */}
      {face.blocks.flatMap((b, i) => [
        b.heading ? <Words key={`h${i}`} text={b.heading} size={12} color={look.muted} height={P.heading} /> : null,
        b.empty ? <Words key={`e${i}`} text={b.empty} size={14} color={look.muted} height={P.line} /> : null,
        b.buttons.length ? (
          <FlexWidget key={`b${i}`} style={{ width: "match_parent", height: P.buttons, flexDirection: "row", flexGap: P.gap }}>
            {b.buttons.map((x) => (
              <FlexWidget key={x.label} {...app(x.app)} accessibilityLabel={x.label} style={{ flex: 1, height: P.buttons, borderRadius: 10, backgroundColor: hex(look.button), alignItems: "center", justifyContent: "center" }}>
                <TextWidget text={x.label} maxLines={1} allowFontScaling={false} style={{ fontSize: 13, fontWeight: "500", color: hex(look.fg) }} />
              </FlexWidget>
            ))}
          </FlexWidget>
        ) : null,
        ...b.lines.map((l) => {
          const done = l.task !== "" && ticked.includes(l.task);
          const later = l.task !== "" && moved[l.task] !== undefined;
          const off = done || later;
          return (
            <FlexWidget key={`${i}-${l.id}`} style={{ width: "match_parent", flexDirection: "row", flexGap: 9 }}>
              {l.task ? (
                <FlexWidget clickAction={TICK} clickActionData={{ id: l.task, done: !done }} accessibilityLabel={`${done ? "Not done" : "Done"}: ${l.title}`} style={{ width: 22, height: P.line, justifyContent: "center" }}>
                  <FlexWidget style={{ width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: hex(done ? look.fill : look.muted), ...(done ? { backgroundColor: hex(look.fill) } : {}), alignItems: "center", justifyContent: "center" }}>
                    {done ? <TextWidget text="✓" allowFontScaling={false} style={{ fontSize: 10, fontWeight: "bold", color: hex(look.onFill) }} /> : null}
                  </FlexWidget>
                </FlexWidget>
              ) : null}
              <FlexWidget {...target(l)} accessibilityLabel={l.title} style={{ flex: 1, flexDirection: "column" }}>
                <Words text={l.title} size={l.big ? 27 : 14} color={off ? look.muted : look.fg} height={l.big ? P.big : P.line} bold={l.big} lines={l.wrap} />
                {l.detail ? <Words text={l.detail} size={12} color={l.late && !off ? look.late : look.muted} height={P.detail} /> : null}
              </FlexWidget>
              {l.later && !narrow && !done ? (
                <FlexWidget clickAction={LATER} clickActionData={{ id: l.task, day: later ? "" : l.later }} accessibilityLabel={later ? `Keep on its day: ${l.title}` : `Tomorrow: ${l.title}`} style={{ height: P.line, justifyContent: "center", paddingLeft: 6 }}>
                  <TextWidget text={later ? "Undo" : "Tomorrow"} maxLines={1} allowFontScaling={false} style={{ fontSize: 12, color: hex(look.muted) }} />
                </FlexWidget>
              ) : null}
            </FlexWidget>
          );
        }),
      ].filter((x) => x !== null))}
    </FlexWidget>
  );
}
