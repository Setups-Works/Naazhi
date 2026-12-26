// Makes the pictures Android shows in the widget picker (assets/widgets/*.png), so each widget has a real preview instead of a blank
// grid. The colours come from src/constants/theme.ts (the same tokens the widgets use), the words are sample text for the picture only.
//   node scripts/widget-previews.mjs        (needs the `sharp` package, found in the pnpm store)
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const app = join(here, "..");
const store = join(app, "..", "..", "node_modules", ".pnpm");
const sharpDir = readdirSync(store).find((d) => d.startsWith("sharp@"));
if (!sharpDir) throw new Error("sharp is not installed (pnpm install first).");
const sharp = createRequire(import.meta.url)(join(store, sharpDir, "node_modules", "sharp"));

// theme.ts can't be loaded outside the app, so its light colours are read from its text and mixed the way it mixes them.
const theme = readFileSync(join(app, "src", "constants", "theme.ts"), "utf8");
const found = (what, re) => {
  const m = theme.match(re);
  if (!m) throw new Error(`${what} not found in theme.ts`);
  return m[1];
};
const base = (name) => found(name, new RegExp(`light: \\{[^}]*\\b${name}: "(#[0-9a-fA-F]{6})"`));
const hue = (name) => found(name, new RegExp(`const F = \\{[^}]*\\b${name}: "(#[0-9a-fA-F]{6})"`));
const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a, b, share) => `#${parts(a).map((v, i) => Math.round(v * share + parts(b)[i] * (1 - share)).toString(16).padStart(2, "0")).join("")}`;
const raised = base("raised");
const tint = (name) => ({ bg: name === "mint" ? mix(hue("green"), mix(hue("blue"), raised, 0.06), 0.08) : mix(hue(name), raised, 0.13) });

const ink = base("ink");
const muted = base("ink2");
const paper = raised;
const FONT = "Helvetica, Arial, sans-serif";
const PAD = 40;

const text = (x, y, size, fill, body, weight = 400, anchor = "start") =>
  `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}">${body}</text>`;
const card = (w, h, bg, inner) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" rx="56" fill="${bg}"/>${inner}</svg>`;

const t = { tasks: tint("green"), quick: tint("green"), health: tint("mint"), journal: tint("violet") };

const previews = {
  mine: card(
    720,
    360,
    tint("blue").bg,
    text(PAD, 84, 40, ink, "My day", 700) +
      [["Design review", "Today, 10:30 am"], ["Lunch with Sam", "Today, 1:00 pm"]].map(([a, b], i) => text(PAD, 156 + i * 104, 34, ink, a) + text(PAD, 196 + i * 104, 28, muted, b)).join(""),
  ),
  tasks: card(
    540,
    360,
    t.tasks.bg,
    text(PAD, 84, 40, ink, "Today", 700) +
      text(540 - PAD, 84, 40, ink, "3", 700, "end") +
      ["Plan the week", "Reply to Sam", "Buy groceries"].map((r, i) => `<circle cx="${PAD + 16}" cy="${139 + i * 62}" r="15" fill="none" stroke="${muted}" stroke-width="3"/>` + text(PAD + 50, 150 + i * 62, 34, ink, r)).join(""),
  ),
  quick: card(
    720,
    360,
    t.quick.bg,
    text(PAD, 84, 40, ink, "Write", 700) +
      ["Journal", "Note", "To-do"]
        .map((label, i) => {
          const w = (720 - PAD * 2 - 24 * 2) / 3;
          const x = PAD + i * (w + 24);
          return `<rect x="${x}" y="150" width="${w}" height="150" rx="32" fill="${paper}"/>${text(x + w / 2, 236, 32, ink, label, 600, "middle")}`;
        })
        .join(""),
  ),
  health: card(
    540,
    360,
    t.health.bg,
    text(PAD, 84, 40, ink, "Health today", 700) +
      text(PAD, 164, 64, ink, "6,240", 700) +
      text(PAD, 204, 28, muted, "steps of 10,000") +
      text(PAD, 280, 64, ink, "7h 05m", 700) +
      text(PAD, 320, 28, muted, "sleep"),
  ),
  journal: card(
    720,
    360,
    t.journal.bg,
    text(PAD, 84, 40, ink, "Journal", 700) +
      text(720 - PAD, 84, 28, muted, "12 days", 400, "end") +
      text(PAD, 170, 34, ink, "Slow morning, good coffee,") +
      text(PAD, 224, 34, ink, "and a long walk after lunch.") +
      text(PAD, 296, 28, muted, "Today"),
  ),
};

const out = join(app, "assets", "widgets");
if (!existsSync(out)) mkdirSync(out, { recursive: true });
for (const [name, svg] of Object.entries(previews)) {
  await sharp(Buffer.from(svg)).png().toFile(join(out, `${name}.png`));
  console.log("wrote", `assets/widgets/${name}.png`);
}
