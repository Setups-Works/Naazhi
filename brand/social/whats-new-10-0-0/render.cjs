// Renders the 10.0.0 "what's new" poster to out/naazhi-10-0-0-<size>.png (story 1080 × 1920, portrait 1080 × 1350, square 1080 × 1080).
//   node brand/social/whats-new-10-0-0/render.cjs
const fs = require("node:fs"), path = require("node:path"), { pathToFileURL } = require("node:url");
const { chromium } = require("../../../apps/web/node_modules/@playwright/test");
const chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
(async () => {
  const browser = await chromium.launch({ headless: true, ...(fs.existsSync(chrome) ? { executablePath: chrome } : {}) });
  await Promise.all(Object.entries({ story: 1920, portrait: 1350, square: 1080 }).map(async ([size, height]) => {
    const page = await browser.newPage({ viewport: { width: 1080, height } });
    await page.goto(pathToFileURL(path.join(__dirname, "whats-new.html")).href + `?size=${size}`, { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(__dirname, "out", `naazhi-10-0-0-${size}.png`) });
  }));
  await browser.close();
})();
