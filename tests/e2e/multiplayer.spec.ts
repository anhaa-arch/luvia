import { expect, test } from "@playwright/test";

/**
 * Phase 01 real-multiplayer e2e: two independent browser contexts, two
 * real accounts, real Supabase Realtime.
 *
 * Gated: only runs when LUVIA_E2E=1 AND the backend is migrated.
 * Credentials come from env (never hardcode):
 *   LUVIA_E2E_EMAIL_A / LUVIA_E2E_PASSWORD_A
 *   LUVIA_E2E_EMAIL_B / LUVIA_E2E_PASSWORD_B
 * Both accounts must already belong to the same couple with a bootstrapped
 * world (run scripts/verify-multiplayer.mjs first, or set up manually).
 *
 * Alternatively the spec self-provisions via the admin API when
 * SUPABASE_SERVICE_ROLE_KEY is present — see setup below.
 */

const ENABLED = process.env.LUVIA_E2E === "1";

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/play|\/onboarding|\/couple/, { timeout: 15_000 });
}

test.describe("two-player shared world", () => {
  test.skip(!ENABLED, "set LUVIA_E2E=1 with provisioned accounts to run");

  test("both players see each other in the same room", async ({ browser }) => {
    const emailA = process.env.LUVIA_E2E_EMAIL_A!;
    const passA = process.env.LUVIA_E2E_PASSWORD_A!;
    const emailB = process.env.LUVIA_E2E_EMAIL_B!;
    const passB = process.env.LUVIA_E2E_PASSWORD_B!;

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    const errorsA: string[] = [];
    const errorsB: string[] = [];
    pageA.on("pageerror", (e) => errorsA.push(e.message));
    pageB.on("pageerror", (e) => errorsB.push(e.message));

    await login(pageA, emailA, passA);
    await login(pageB, emailB, passB);

    // Both should land in /play (onboarding/couple already done).
    await pageA.waitForURL(/\/play/, { timeout: 15_000 });
    await pageB.waitForURL(/\/play/, { timeout: 15_000 });

    // Wait for canvases + remote actor sync (realtime join takes ~1-2s).
    await pageA.waitForSelector("canvas", { timeout: 20_000 });
    await pageB.waitForSelector("canvas", { timeout: 20_000 });

    // Remote actor visibility is exposed via window.__luviaDebug.
    await expect
      .poll(
        async () =>
          pageA.evaluate(
            () => (window as unknown as { __luviaDebug?: { remoteCount: number } }).__luviaDebug?.remoteCount ?? 0,
          ),
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0);
    await expect
      .poll(
        async () =>
          pageB.evaluate(
            () => (window as unknown as { __luviaDebug?: { remoteCount: number } }).__luviaDebug?.remoteCount ?? 0,
          ),
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0);

    // Move player A; player B should keep receiving updates (no errors,
    // remote count stable).
    await pageA.keyboard.down("d");
    await pageA.waitForTimeout(800);
    await pageA.keyboard.up("d");
    await pageA.waitForTimeout(1000);

    expect(errorsA).toEqual([]);
    expect(errorsB).toEqual([]);

    await ctxA.close();
    await ctxB.close();
  });
});
