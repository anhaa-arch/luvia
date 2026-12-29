// Capture screenshots of two real players connected in the shared world.
// Usage: node scripts/screenshot-multiplayer.mjs <emailA> <passA> <emailB> <passB>
import { chromium } from "playwright";

const [emailA, passA, emailB, passB] = process.argv.slice(2);
if (!emailA || !passA || !emailB || !passB) {
  console.error("usage: node scripts/screenshot-multiplayer.mjs <emailA> <passA> <emailB> <passB>");
  process.exit(1);
}

const base = process.env.LUVIA_BASE_URL ?? "http://localhost:3100";
const browser = await chromium.launch();

async function login(ctx, email, pass) {
  const page = await ctx.newPage();
  await page.goto(`${base}/login`);
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(pass);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/play/, { timeout: 20_000 });
  await page.waitForSelector("canvas", { timeout: 20_000 });
  return page;
}

const ctxA = await browser.newContext({ viewport: { width: 1100, height: 760 } });
const ctxB = await browser.newContext({ viewport: { width: 1100, height: 760 } });
const pageA = await login(ctxA, emailA, passA);
const pageB = await login(ctxB, emailB, passB);

// Wait until both see a remote actor.
for (const [name, page] of [["A", pageA], ["B", pageB]]) {
  await page.waitForFunction(
    () => (window.__luviaDebug?.remoteCount ?? 0) > 0,
    null,
    { timeout: 25_000 },
  ).catch(() => console.log(`warn: player ${name} remoteCount stayed 0`));
}

// Move A to the right so both screenshots show distinct positions.
await pageA.keyboard.down("d");
await pageA.waitForTimeout(1200);
await pageA.keyboard.up("d");
await pageB.waitForTimeout(800);

await pageA.screenshot({ path: "docs/screenshots/multiplayer-player-a.png" });
await pageB.screenshot({ path: "docs/screenshots/multiplayer-player-b.png" });
console.log("saved docs/screenshots/multiplayer-player-{a,b}.png");

await browser.close();
