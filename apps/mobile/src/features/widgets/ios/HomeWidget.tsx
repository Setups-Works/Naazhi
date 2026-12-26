import { Button, HStack, Image, Link, Spacer, Text, VStack } from "@expo/ui/swift-ui";
import { background, buttonStyle, clipShape, containerBackground, font, foregroundStyle, frame, lineLimit, strikethrough, widgetURL } from "@expo/ui/swift-ui/modifiers";
import { WIDGET_NAMES } from "@untitled/logic";
import type { WIDGET_PARTS } from "@untitled/logic/customWidgets";
import type { HomeFace } from "@untitled/logic/homeWidgets";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

import type { WidgetLooks } from "../theme";

/** Everything a widget draws, for every size and every one it may be set to show. */
export type HomeWidgetData = {
  looks: WidgetLooks;
  parts: typeof WIDGET_PARTS;
  scheme: string;
  /** Shown instead of a face when there is none. */
  message: string;
  first: string;
  faces: Record<string, { small: HomeFace[]; medium: HomeFace[]; large: HomeFace[] }>;
};
/** `data` is JSON: iOS keeps props in a store that can't hold nulls, and a string is read only when drawn. The rest is changed by taps: to-dos
 * ticked, to-dos put off (to which day), and how many times "more" was tapped. */
export type HomeWidgetProps = { data: string; ticked: string[]; moved: Record<string, string>; page: number };
type Choice = { widget?: string | null };

// A widget runs in its own runtime and can't see anything outside this function: colours, words, sizes and links all come in through
// `props`. One drawing serves all five widgets.
const HomeWidget = (props: HomeWidgetProps, environment: WidgetEnvironment<Choice>) => {
  "widget";
  const data = props.data ? (JSON.parse(props.data) as HomeWidgetData) : null;
  if (!data) return <Text>Naazhi</Text>;
  const P = data.parts;
  const look = environment.colorScheme === "dark" ? data.looks.dark : data.looks.light;
  const small = environment.widgetFamily === "systemSmall";
  const size = small ? "small" : environment.widgetFamily === "systemLarge" ? "large" : "medium";
  const chosen = environment.configuration?.widget ?? "";
  const pages = (data.faces[chosen] ?? data.faces[data.first])?.[size];
  const page = props.page ?? 0;
  const face = pages?.[page % pages.length];
  if (!face)
    return (
      <VStack alignment="leading" spacing={P.gap} modifiers={[containerBackground(look.card.green, "widget"), widgetURL(`${data.scheme}/workspace`)]}>
        <Text modifiers={[font({ size: 15, weight: "semibold" }), foregroundStyle(look.fg)]}>Naazhi</Text>
        <Text modifiers={[font({ size: 14 }), foregroundStyle(look.muted)]}>{data.message}</Text>
        <Spacer />
      </VStack>
    );

  const ticked = props.ticked ?? [];
  const moved = props.moved ?? {};
  const firstBlock = face.blocks[0];
  // The small square opens one place, whatever is tapped (iOS allows no more); its ticks still work.
  const home = firstBlock?.buttons[0]?.app ?? (firstBlock?.lines[0]?.task ? "/todo" : firstBlock?.lines[0]?.app) ?? "/workspace";

  return (
    <VStack alignment="leading" spacing={P.gap} modifiers={[containerBackground(look.card[face.tint], "widget"), widgetURL(`${data.scheme}${home}`)]}>
      <HStack modifiers={[frame({ height: P.title })]}>
        <Text modifiers={[font({ size: 15, weight: "semibold" }), foregroundStyle(look.fg), lineLimit(1)]}>{face.title}</Text>
        <Spacer />
        <Text modifiers={[font({ size: 12 }), foregroundStyle(look.muted), lineLimit(1)]}>{face.note}</Text>
        {face.page ? (
          <Button target="page" onPress={() => ({ page: page + 1 })} modifiers={[buttonStyle("plain")]}>
            <HStack spacing={3} modifiers={[frame({ minWidth: 44, minHeight: P.title, maxHeight: P.title, alignment: "trailing" })]}>
              <Text modifiers={[font({ size: 12 }), foregroundStyle(look.muted), lineLimit(1)]}>{face.page}</Text>
              <Image systemName="chevron.right" size={10} color={look.muted} />
            </HStack>
          </Button>
        ) : null}
      </HStack>
      {face.blocks.map((b, i) => (
        <VStack key={i} alignment="leading" spacing={P.gap}>
          {b.heading ? <Text modifiers={[font({ size: 12 }), foregroundStyle(look.muted), lineLimit(1), frame({ height: P.heading })]}>{b.heading}</Text> : null}
          {b.empty ? <Text modifiers={[font({ size: 14 }), foregroundStyle(look.muted), lineLimit(1), frame({ height: P.line })]}>{b.empty}</Text> : null}
          {b.buttons.length ? (
            <HStack spacing={P.gap}>
              {b.buttons.map((x) => {
                const label = (
                  <Text modifiers={[font({ size: 13, weight: "medium" }), foregroundStyle(look.fg), lineLimit(1), frame({ maxWidth: 1000, minHeight: P.buttons, maxHeight: P.buttons }), background(look.button), clipShape("roundedRectangle", 10)]}>{x.label}</Text>
                );
                return small ? (
                  label
                ) : (
                  <Link key={x.label} destination={`${data.scheme}${x.app}`}>
                    {label}
                  </Link>
                );
              })}
            </HStack>
          ) : null}
          {b.lines.map((l) => {
            const done = l.task !== "" && ticked.includes(l.task);
            const later = l.task !== "" && moved[l.task] !== undefined;
            const off = done || later;
            const words = (
              <VStack alignment="leading" spacing={0}>
                <Text modifiers={[font({ size: l.big ? 27 : 14, weight: l.big ? "semibold" : "regular" }), foregroundStyle(off ? look.muted : look.fg), lineLimit(l.wrap), strikethrough({ isActive: done, pattern: "solid" }), ...(l.wrap > 1 ? [] : [frame({ height: l.big ? P.big : P.line })])]}>{l.title}</Text>
                {l.detail ? <Text modifiers={[font({ size: 12 }), foregroundStyle(l.late && !off ? look.late : look.muted), lineLimit(1), frame({ height: P.detail })]}>{l.detail}</Text> : null}
              </VStack>
            );
            return (
              <HStack key={l.id} alignment="top" spacing={8}>
                {l.task ? (
                  <Button target={l.task} onPress={() => ({ ticked: done ? ticked.filter((x) => x !== l.task) : [...ticked, l.task] })} modifiers={[buttonStyle("plain")]}>
                    <Image systemName={done ? "checkmark.circle.fill" : "circle"} size={17} color={done ? look.fill : look.muted} modifiers={[frame({ width: 20, height: P.line })]} />
                  </Button>
                ) : null}
                {small ? words : <Link destination={`${data.scheme}${l.app}`}>{words}</Link>}
                <Spacer />
                {l.later && !small && !done ? (
                  <Button target={`later:${l.task}`} onPress={() => ({ moved: later ? Object.fromEntries(Object.entries(moved).filter(([id]) => id !== l.task)) : { ...moved, [l.task]: l.later } })} modifiers={[buttonStyle("plain")]}>
                    <Text modifiers={[font({ size: 12 }), foregroundStyle(look.muted), lineLimit(1), frame({ height: P.line })]}>{later ? "Undo" : "Tomorrow"}</Text>
                  </Button>
                ) : null}
              </HStack>
            );
          })}
        </VStack>
      ))}
      <Spacer />
    </VStack>
  );
};

/** Every iOS widget by its registered name; only the last lets the person choose what it shows. */
export const IOS_WIDGETS = [
  { name: WIDGET_NAMES.tasks, widget: createWidget<HomeWidgetProps, Choice>(WIDGET_NAMES.tasks, HomeWidget) },
  { name: WIDGET_NAMES.quick, widget: createWidget<HomeWidgetProps, Choice>(WIDGET_NAMES.quick, HomeWidget) },
  { name: WIDGET_NAMES.health, widget: createWidget<HomeWidgetProps, Choice>(WIDGET_NAMES.health, HomeWidget) },
  { name: WIDGET_NAMES.journal, widget: createWidget<HomeWidgetProps, Choice>(WIDGET_NAMES.journal, HomeWidget) },
  { name: WIDGET_NAMES.mine, widget: createWidget<HomeWidgetProps, Choice>(WIDGET_NAMES.mine, HomeWidget) },
];
