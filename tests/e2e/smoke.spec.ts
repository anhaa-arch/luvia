import { expect, test } from "@playwright/test";

test.describe("LUVIA shell", () => {
  test("landing page shows brand and CTAs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("LUVIA").first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Enter LUVIA" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Create your world" })).toBeVisible();
  });

  test("login page renders auth form", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await expect(page.getByLabel(/password/i)).toBeVisible();
  });

  test("signup page renders auth form", async ({ page }) => {
    await page.goto("/signup");
    await expect(page.getByRole("heading", { name: "Begin your world" })).toBeVisible();
  });

  test("onboarding renders character creator", async ({ page }) => {
    await page.goto("/onboarding");
    await expect(page.getByRole("heading", { name: "Create your character" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Begin your story" })).toBeVisible();
  });

  test("couple page renders invite flows", async ({ page }) => {
    await page.goto("/couple");
    await expect(
      page.getByRole("heading", { name: /Create your world|Invite your partner|Your world is ready/ }),
    ).toBeVisible();
    await expect(page.getByPlaceholder("ABCDEFGH")).toHaveCount(0);
  });

  test("play page offers guest peek without session", async ({ page }) => {
    await page.goto("/play");
    await expect(page.getByRole("heading", { name: "Your world awaits" })).toBeVisible();
  });
});
