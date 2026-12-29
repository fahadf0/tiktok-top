import { expect, test } from "@playwright/test";

const paths = ["/", "/services", "/login", "/register", "/terms", "/privacy", "/refunds", "/account/tiktok", "/en", "/en/services", "/en/account/tiktok"];

for (const path of paths) {
  test(`${path} renders cleanly`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error" && !/tiktok\.com|Failed to load resource/.test(m.text() + m.location().url)) errors.push(m.text());
    });
    const response = await page.goto(path);
    expect(response!.status()).toBe(200);
    expect(response!.headers()["content-security-policy"]).toContain("'nonce-");
    const en = path.startsWith("/en");
    await expect(page.locator("html")).toHaveAttribute("dir", en ? "ltr" : "rtl");
    await expect(page.locator("h1").first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("search opens the account, and rejects nonsense", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("textbox", { name: "اسم المستخدم أو رابط الحساب" });
  await box.fill("https://example.com/x");
  await page.getByRole("button", { name: "ابحث" }).click();
  await expect(page.getByText("اكتب اسم مستخدم")).toBeVisible();
  await box.fill("https://www.tiktok.com/@tiktok?lang=ar");
  await page.getByRole("button", { name: "ابحث" }).click();
  await expect(page).toHaveURL(/\/account\/tiktok$/);
});

test("language switch keeps the page", async ({ page }) => {
  await page.goto("/services");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en\/services$/);
  await page.getByRole("link", { name: "العربية" }).click();
  await expect(page).toHaveURL(/\/services$/);
});

test("unknown pages are 404", async ({ page }) => {
  expect((await page.goto("/nope"))!.status()).toBe(404);
  expect((await page.request.get("/api/cron/sync")).status()).toBe(401);
});
