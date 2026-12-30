import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { expect, test, type Browser, type Page } from "@playwright/test";

function loadLocalEnv(): Record<string, string> {
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return {};
  return Object.fromEntries(
    readFileSync(envPath, "utf8")
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith("#") && line.includes("="))
      .map((line) => {
        const idx = line.indexOf("=");
        return [line.slice(0, idx).trim(), line.slice(idx + 1).trim()];
      }),
  );
}

const fileEnv = loadLocalEnv();
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? fileEnv.NEXT_PUBLIC_SUPABASE_URL ?? "";
const ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? fileEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY ?? fileEnv.SUPABASE_SERVICE_ROLE_KEY ?? "";
const HAS_BACKEND = Boolean(SUPABASE_URL && ANON_KEY && SERVICE_KEY);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AdminClient = SupabaseClient<any, "luvia">;

const createdUserIds: string[] = [];
const runStamp = Date.now().toString(36);
let userSeq = 0;

function nextEmail(tag: string) {
  userSeq += 1;
  return `luvia-inv-${tag}-${runStamp}-${userSeq}@luvia-test.dev`;
}

function hashCode(code: string) {
  return createHash("sha256").update(code.trim().toUpperCase(), "utf8").digest("hex");
}

function getAdmin(): AdminClient {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any, "luvia">(SUPABASE_URL, SERVICE_KEY, {
    db: { schema: "luvia" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getUserClient() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return createClient<any, "luvia">(SUPABASE_URL, ANON_KEY, {
    db: { schema: "luvia" },
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function createConfirmedUser(admin: AdminClient, tag: string, displayName: string) {
  const email = nextEmail(tag);
  const password = `Luvia!Inv${runStamp}`;
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: displayName },
  });
  if (error || !data.user) {
    throw new Error(`createUser(${tag}): ${error?.message ?? "missing user"}`);
  }
  createdUserIds.push(data.user.id);
  const client = getUserClient();
  const { error: signInErr } = await client.auth.signInWithPassword({ email, password });
  if (signInErr) throw new Error(`signIn(${tag}): ${signInErr.message}`);
  return { id: data.user.id, email, password, displayName, client };
}

async function createCoupleWithInvite(
  admin: AdminClient,
  tag: string,
  displayName: string,
  coupleName = "Test Cottage",
) {
  const user = await createConfirmedUser(admin, tag, displayName);
  const { data: coupleId, error: ccErr } = await user.client.rpc("create_couple", {
    p_name: coupleName,
  });
  if (ccErr || !coupleId) throw new Error(`create_couple: ${ccErr?.message}`);
  const { data: code, error: invErr } = await user.client.rpc("create_invite");
  if (invErr || typeof code !== "string") throw new Error(`create_invite: ${invErr?.message}`);
  return { user, coupleId: coupleId as string, code };
}

async function trackUserByEmail(admin: AdminClient, email: string) {
  const { data } = await admin.auth.admin.listUsers({ perPage: 200 });
  const match = data?.users?.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  if (match && !createdUserIds.includes(match.id)) {
    createdUserIds.push(match.id);
  }
}

async function loginViaUi(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole("button", { name: /^sign in$/i }).click();
  await page.waitForURL(/\/play|\/onboarding|\/couple/, { timeout: 20_000 });
}

test.describe("frictionless invitation & onboarding flow", () => {
  test.skip(!HAS_BACKEND, "Requires Supabase credentials in .env.local");
  test.describe.configure({ timeout: 60_000 });

  test.afterAll(async () => {
    if (!HAS_BACKEND || createdUserIds.length === 0) return;
    const admin = getAdmin();
    for (const id of createdUserIds) {
      await admin.auth.admin.deleteUser(id).catch(() => {});
    }
  });

  test("first user creates a couple and copies invitation link", async ({ browser }) => {
    const admin = getAdmin();
    const userA = await createConfirmedUser(admin, "creator", "Aria");

    const ctx = await browser.newContext({
      permissions: ["clipboard-read", "clipboard-write"],
    });
    const page = await ctx.newPage();

    await loginViaUi(page, userA.email, userA.password);
    await page.goto("/couple");

    await expect(page.getByRole("heading", { name: "Create your world" })).toBeVisible();
    // No manual invite-code entry in normal onboarding path.
    await expect(page.getByPlaceholder("ABCDEFGH")).toHaveCount(0);

    await page.getByRole("button", { name: "Create your world" }).click();
    await expect(page.getByRole("heading", { name: "Invite your partner" })).toBeVisible({
      timeout: 20_000,
    });

    const shareUrl = (await page.getByTestId("invite-share-url").innerText()).trim();
    expect(shareUrl).toMatch(/\/couple\?code=[A-Z0-9]{8}$/);

    await expect(page.getByRole("button", { name: /share/i })).toBeVisible();
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByRole("button", { name: "Copied!" })).toBeVisible();

    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe(shareUrl);

    await ctx.close();
  });

  test("second user opens invitation link while logged out and sees preview", async ({ page }) => {
    const admin = getAdmin();
    const { code } = await createCoupleWithInvite(admin, "preview", "Luna", "Luna Meadow");

    await page.goto(`/couple?code=${code}`);
    await expect(page.getByTestId("invite-preview-card")).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("heading", { name: "Luna invited you" })).toBeVisible();
    await expect(page.getByText("Luna Meadow")).toBeVisible();
    await expect(page.getByRole("link", { name: "Accept invitation" })).toBeVisible();
    await expect(page.getByRole("link", { name: /sign in/i })).toBeVisible();
    await expect(page.getByPlaceholder("ABCDEFGH")).toHaveCount(0);
  });

  test("second user registers via invitation link and automatically joins", async ({ page }) => {
    const admin = getAdmin();
    const { coupleId, code } = await createCoupleWithInvite(admin, "reg-a", "Maya", "Maya House");
    const emailB = nextEmail("reg-b");
    const passwordB = `Luvia!Reg${runStamp}`;
    let capturedRedirectTo = "";

    // Hosted Supabase Auth rejects non-routable test domains on public signUp.
    // Intercept only the signup endpoint to provision the test user via Admin
    // API (without sending email) while running the entire real UI, redirect,
    // profile bootstrap, accept_invite RPC, and /play flow end to end.
    await page.route("**/auth/v1/signup**", async (route) => {
      const req = route.request();
      capturedRedirectTo = new URL(req.url()).searchParams.get("redirect_to") ?? "";
      const body = req.postDataJSON() as {
        email: string;
        password: string;
        data?: { display_name?: string };
      };
      const { data: created, error: createErr } = await admin.auth.admin.createUser({
        email: body.email,
        password: body.password,
        email_confirm: true,
        user_metadata: body.data ?? {},
      });
      if (createErr || !created.user) {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ error: createErr?.message ?? "create failed" }),
        });
        return;
      }
      createdUserIds.push(created.user.id);

      const client = getUserClient();
      const { data: signedIn, error: signErr } = await client.auth.signInWithPassword({
        email: body.email,
        password: body.password,
      });
      if (signErr || !signedIn.session) {
        await route.fulfill({
          status: 400,
          contentType: "application/json",
          body: JSON.stringify({ error: signErr?.message ?? "signin failed" }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...signedIn.session,
          user: signedIn.user,
        }),
      });
    });

    try {
      await page.goto(`/couple?code=${code}`);
      await expect(page.getByRole("heading", { name: "Maya invited you" })).toBeVisible({
        timeout: 20_000,
      });

      await page.getByRole("link", { name: "Accept invitation" }).click();
      await page.waitForURL(new RegExp(`/signup\\?code=${code}`));
      await expect(page.getByTestId("invite-context-banner")).toBeVisible({ timeout: 15_000 });

      await page.getByLabel(/display name/i).fill("Noah");
      await page.getByLabel(/email/i).fill(emailB);
      await page.getByLabel(/password/i).fill(passwordB);
      await page.getByRole("button", { name: "Create account & join" }).click();

      await page.waitForURL(/\/play/, { timeout: 25_000 });
      await expect(page.locator("canvas")).toBeVisible({ timeout: 20_000 });
      expect(capturedRedirectTo).toContain(`/couple?code=${code}`);

      const { data: members } = await admin
        .from("couple_members")
        .select("profile_id")
        .eq("couple_id", coupleId);
      expect(members?.length).toBe(2);
    } finally {
      await trackUserByEmail(admin, emailB);
    }
  });

  test("second user logs in via invitation link and automatically joins", async ({ page }) => {
    const admin = getAdmin();
    const { coupleId, code } = await createCoupleWithInvite(admin, "login-a", "Iris", "Iris Nest");
    const userB = await createConfirmedUser(admin, "login-b", "Kai");

    await page.goto(`/couple?code=${code}`);
    await expect(page.getByRole("heading", { name: "Iris invited you" })).toBeVisible({
      timeout: 20_000,
    });

    await page.getByRole("link", { name: /already have an account/i }).click();
    await page.waitForURL(new RegExp(`/login\\?code=${code}`));
    await expect(page.getByTestId("invite-context-banner")).toBeVisible({ timeout: 15_000 });

    await page.getByLabel(/email/i).fill(userB.email);
    await page.getByLabel(/password/i).fill(userB.password);
    await page.getByRole("button", { name: "Sign in & join" }).click();

    await page.waitForURL(/\/play/, { timeout: 25_000 });
    await expect(page.locator("canvas")).toBeVisible({ timeout: 20_000 });

    const { data: members } = await admin
      .from("couple_members")
      .select("profile_id")
      .eq("couple_id", coupleId);
    expect(members?.length).toBe(2);
  });

  test("both users land in the same shared world", async ({ browser }: { browser: Browser }) => {
    const admin = getAdmin();
    const { user: userA, coupleId, code } = await createCoupleWithInvite(
      admin,
      "shared-a",
      "Mia",
      "Shared Haven",
    );
    const userB = await createConfirmedUser(admin, "shared-b", "Leo");

    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    // User B joins via the invitation link.
    await pageB.goto(`/couple?code=${code}`);
    await pageB.getByRole("link", { name: /already have an account/i }).click();
    await pageB.getByLabel(/email/i).fill(userB.email);
    await pageB.getByLabel(/password/i).fill(userB.password);
    await pageB.getByRole("button", { name: "Sign in & join" }).click();
    await pageB.waitForURL(/\/play/, { timeout: 25_000 });

    // User A signs in and goes to /play — both should be in the same world.
    await loginViaUi(pageA, userA.email, userA.password);
    await pageA.waitForURL(/\/play/, { timeout: 25_000 });

    await expect(pageA.locator("canvas")).toBeVisible({ timeout: 20_000 });
    await expect(pageB.locator("canvas")).toBeVisible({ timeout: 20_000 });

    // Confirm both players see each other over Realtime.
    await expect
      .poll(
        async () =>
          pageA.evaluate(
            () => (window as unknown as { __luviaDebug?: { remoteCount: number } }).__luviaDebug?.remoteCount ?? 0,
          ),
        { timeout: 20_000 },
      )
      .toBeGreaterThan(0);

    const { data: world } = await admin
      .from("worlds")
      .select("id")
      .eq("couple_id", coupleId)
      .maybeSingle();
    expect(world?.id).toBeTruthy();

    await ctxA.close();
    await ctxB.close();
  });

  test("invalid invitation shows recovery screen", async ({ page }) => {
    await page.goto("/couple?code=ZZZZ9999");
    await expect(page.getByTestId("invite-recovery-invalid")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Invitation not found" })).toBeVisible();
  });

  test("expired invitation shows recovery screen", async ({ page }) => {
    const admin = getAdmin();
    const { code } = await createCoupleWithInvite(admin, "exp", "Cleo", "Old Cottage");
    await admin
      .from("couple_invites")
      .update({ expires_at: new Date(Date.now() - 60_000).toISOString() })
      .eq("code_hash", hashCode(code));

    await page.goto(`/couple?code=${code}`);
    await expect(page.getByTestId("invite-recovery-expired")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Invitation expired" })).toBeVisible();
  });

  test("already-used invitation shows recovery screen", async ({ page }) => {
    const admin = getAdmin();
    const { code } = await createCoupleWithInvite(admin, "used-a", "Ava", "Taken Nest");
    const userB = await createConfirmedUser(admin, "used-b", "Ben");
    const { error } = await userB.client.rpc("accept_invite", { p_code: code });
    expect(error).toBeNull();

    await page.goto(`/couple?code=${code}`);
    await expect(page.getByTestId("invite-recovery-accepted")).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole("heading", { name: "Invitation already used" })).toBeVisible();
  });

  test("user already in another couple sees friendly explanation without changing membership", async ({
    page,
  }) => {
    const admin = getAdmin();
    const coupleA = await createCoupleWithInvite(admin, "dup-a", "Alice", "World One");
    const coupleB = await createCoupleWithInvite(admin, "dup-b", "Bob", "World Two");
    const partnerB = await createConfirmedUser(admin, "dup-b2", "Cara");
    const { error } = await partnerB.client.rpc("accept_invite", { p_code: coupleB.code });
    expect(error).toBeNull();

    // Sign in as Bob (already in World Two) and open World One's valid invite.
    await loginViaUi(page, coupleB.user.email, coupleB.user.password);
    await page.goto(`/couple?code=${coupleA.code}`);

    await expect(page.getByTestId("invite-recovery-already_in_couple")).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByRole("heading", { name: "You're already in a shared world" }),
    ).toBeVisible();

    // Verify membership was NOT altered.
    const { data: bobMembership } = await admin
      .from("couple_members")
      .select("couple_id")
      .eq("profile_id", coupleB.user.id)
      .single();
    expect(bobMembership?.couple_id).toBe(coupleB.coupleId);
  });

  test("simultaneous acceptance attempts allow exactly one partner", async () => {
    const admin = getAdmin();
    const { coupleId, code } = await createCoupleWithInvite(admin, "race-a", "Sora", "Race Room");
    const racer1 = await createConfirmedUser(admin, "race-b", "Rin");
    const racer2 = await createConfirmedUser(admin, "race-c", "Kai");

    const [res1, res2] = await Promise.all([
      racer1.client.rpc("accept_invite", { p_code: code }),
      racer2.client.rpc("accept_invite", { p_code: code }),
    ]);

    const successes = [res1, res2].filter((r) => !r.error);
    const failures = [res1, res2].filter((r) => !!r.error);
    expect(successes).toHaveLength(1);
    expect(failures).toHaveLength(1);
    expect(failures[0].error?.message).toMatch(/invite_accepted|couple_full/);

    const { data: members } = await admin
      .from("couple_members")
      .select("profile_id")
      .eq("couple_id", coupleId);
    expect(members).toHaveLength(2);
  });

  test("refresh during authentication does not lose invitation context", async ({ page }) => {
    const admin = getAdmin();
    const { coupleId, code } = await createCoupleWithInvite(admin, "ref-a", "Zoe", "Zoe Haven");
    const userB = await createConfirmedUser(admin, "ref-b", "Eli");

    await page.goto(`/couple?code=${code}`);
    await expect(page.getByRole("heading", { name: "Zoe invited you" })).toBeVisible({
      timeout: 20_000,
    });

    // Reload on preview page.
    await page.reload();
    await expect(page.getByRole("heading", { name: "Zoe invited you" })).toBeVisible({
      timeout: 20_000,
    });

    // Switch to signup, reload, switch to login, reload.
    await page.getByRole("link", { name: "Accept invitation" }).click();
    await page.waitForURL(new RegExp(`/signup\\?code=${code}`));
    await page.reload();
    await expect(page.getByTestId("invite-context-banner")).toBeVisible({ timeout: 15_000 });

    await page.getByRole("link", { name: "Sign in" }).click();
    await page.waitForURL(new RegExp(`/login\\?code=${code}`));
    await page.reload();
    await expect(page.getByTestId("invite-context-banner")).toBeVisible({ timeout: 15_000 });

    // Strip the query param manually to verify sessionStorage backup preserves context too.
    await page.goto("/login");
    await expect(page.getByTestId("invite-context-banner")).toBeVisible({ timeout: 15_000 });

    await page.getByLabel(/email/i).fill(userB.email);
    await page.getByLabel(/password/i).fill(userB.password);
    await page.getByRole("button", { name: "Sign in & join" }).click();
    await page.waitForURL(/\/play/, { timeout: 25_000 });

    const { data: members } = await admin
      .from("couple_members")
      .select("profile_id")
      .eq("couple_id", coupleId);
    expect(members?.length).toBe(2);
  });
});
