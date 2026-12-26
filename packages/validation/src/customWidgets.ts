import { z } from "zod";
import { CUSTOM_WIDGET_LIMITS as L, sourceDef, WIDGET_BUTTON_IDS, WIDGET_SOURCE_IDS, WIDGET_TINTS, type WidgetButton, type WidgetSource } from "@untitled/logic/customWidgets";

/** One block of a widget. An unknown `show` becomes the source's first one, so an older app never gets stuck on a newer choice. */
export const widgetBlockSchema = z
  .object({
    source: z.enum(WIDGET_SOURCE_IDS as [WidgetSource, ...WidgetSource[]]),
    show: z.string().max(30).default(""),
    count: z.number().int().min(1).max(L.count).default(3),
    match: z.string().trim().max(L.match, "Use fewer words to look for.").default(""),
    text: z.string().trim().max(L.text, "Use fewer words.").default(""),
    date: z.iso.date().nullish().transform((v) => v ?? null),
    buttons: z.array(z.enum(WIDGET_BUTTON_IDS as [WidgetButton, ...WidgetButton[]])).max(L.buttons).default([]).transform((b) => [...new Set(b)]),
  })
  .transform((b) => ({ ...b, show: sourceDef(b.source).shows.some((s) => s.id === b.show) ? b.show : sourceDef(b.source).shows[0].id }))
  .superRefine((b, ctx) => {
    if (b.source === "text" && !b.text) ctx.addIssue({ code: "custom", message: "Write the words to show." });
    if (b.source === "countdown" && !b.date) ctx.addIssue({ code: "custom", message: "Pick the day to count down to." });
    if (b.source === "buttons" && !b.buttons.length) ctx.addIssue({ code: "custom", message: "Pick at least one button." });
  });

const shape = {
  title: z.string().trim().min(1, "Give it a name.").max(L.title, "Use a shorter name."),
  tint: z.enum(WIDGET_TINTS).default("green"),
  details: z.boolean().default(true),
  blocks: z.array(widgetBlockSchema).min(1, "Add something to show.").max(L.blocks, `A widget holds up to ${L.blocks} blocks.`),
};
/** One widget, as the form, the chat card and the API send it. The same rules for all three. */
export const customWidgetSchema = z.object(shape);
/** The draft an assistant writes in chat. */
export const widgetDraftSchema = z.object({ kind: z.literal("widget"), ...shape });

const zone = z.string().max(64).optional();
export const widgetPreviewSchema = customWidgetSchema.extend({ time_zone: zone });
export const widgetDescribeSchema = z.object({ text: z.string().trim().min(3, "Say what the widget should show.").max(L.describe) });
