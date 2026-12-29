// Captures the game viewport in guest mode for docs/screenshots/.
// Run: node scripts/capture-game.mjs  (dev server must be running)
import { chromium } from "@playwright/test";

const base = process.env.LUVIA_URL ?? "http://localhost:3001";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

await page.goto(`${base}/play`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Peek as guest" }).click();
// Phaser canvas needs a moment to boot textures and first render.
await page.waitForTimeout(4000);
await page.screenshot({ path: "docs/screenshots/play-guest.png" });

// Walk a little with keys to prove movement works, then capture again.
await page.keyboard.down("d");
await page.waitForTimeout(700);
await page.keyboard.up("d");
await page.screenshot({ path: "docs/screenshots/play-moving.png" });

await browser.close();
console.log("captured docs/screenshots/play-guest.png and play-moving.png");
