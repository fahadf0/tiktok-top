import "dotenv/config";
import { expect, test, type Page } from "@playwright/test";
import { Client } from "pg";

const stamp = Date.now();
const customer = { name: "عميل تجريبي", email: `c${stamp}@example.com`, password: "customer-pass-1" };
const admin = { name: "Admin E2E", email: `a${stamp}@example.com`, password: "admin-pass-123" };
const POST = "https://www.tiktok.com/@tiktok/video/7123456789012345678";
let orderNumber = "";

async function sql(text: string, values: unknown[]) {
  const c = new Client({ connectionString: process.env.DATABASE_URL });
  await c.connect();
  const r = await c.query(text, values);
  await c.end();
  return r;
}
async function register(page: Page, u: typeof customer, next = "") {
  await page.goto(`/register${next}`);
  await page.getByLabel("الاسم").fill(u.name);
  await page.getByLabel("البريد الإلكتروني").fill(u.email);
  await page.getByLabel("كلمة المرور").fill(u.password);
  await page.getByRole("button", { name: "إنشاء الحساب" }).click();
}

test.describe.configure({ mode: "serial" });

test("customer orders, is declined, then pays", async ({ page }) => {
  await page.goto("/order?service=views-promotion");
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByRole("link", { name: "إنشاء حساب جديد" }).click();
  await register(page, customer, `?next=${encodeURIComponent("/order?service=views-promotion")}`);
  await expect(page).toHaveURL(/\/order\?service=views-promotion/);

  await page.getByLabel("اسم المستخدم في TikTok").fill("@tiktok");
  await page.getByLabel("رابط المنشور").fill("https://www.tiktok.com/@someoneelse/video/7123456789012345678");
  await page.getByLabel("رمز الإعلان للمنشور").fill("#ad-code-123");
  await page.getByLabel(/^الكمية/).fill("2");
  await page.getByLabel(/^ميزانية الإعلان/).fill("300");
  // 2 x 50 + 300 + 15% of 300
  await expect(page.getByTestId("total")).toContainText("445");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "تأكيد الطلب" }).click();
  await expect(page.getByText("المنشور لا يعود إلى هذا الحساب")).toBeVisible();
  // Nothing the customer typed is lost on an error.
  await expect(page.getByLabel("رمز الإعلان للمنشور")).toHaveValue("#ad-code-123");
  await page.getByLabel("رابط المنشور").fill(POST);
  await page.getByRole("button", { name: "تأكيد الطلب" }).click();

  await expect(page).toHaveURL(/\/orders\/TT-/);
  orderNumber = page.url().split("/").pop()!;
  await page.getByRole("button", { name: "ادفع الآن" }).click();
  await page.getByRole("button", { name: "محاكاة دفع مرفوض" }).click();
  await expect(page.getByText("لم تكتمل عملية الدفع")).toBeVisible();
  await page.getByRole("button", { name: "ادفع الآن" }).click();
  await page.getByRole("button", { name: "محاكاة دفع ناجح" }).click();
  await expect(page.getByRole("button", { name: "ادفع الآن" })).toHaveCount(0);
  await expect(page.getByText("مدفوع").first()).toBeVisible();

  // Customers cannot see the dashboard or its export.
  expect((await page.goto("/admin"))!.status()).toBe(404);
  expect((await page.request.get("/api/admin/orders")).status()).toBe(404);
});

test("another customer cannot open the order", async ({ page }) => {
  await register(page, { ...customer, email: `x${stamp}@example.com` });
  await expect(page).toHaveURL(/\/orders$/);
  expect((await page.goto(`/orders/${orderNumber}`))!.status()).toBe(404);
});

test("admin fulfils, exports and refunds", async ({ page }) => {
  await register(page, admin);
  await expect(page).toHaveURL(/\/orders$/);
  await sql(`UPDATE "User" SET role = 'ADMIN' WHERE email = $1`, [admin.email]);

  await page.goto("/admin");
  await expect(page.getByText("إجمالي المبيعات")).toBeVisible();
  await page.goto("/admin/orders");
  await page.getByRole("searchbox").fill(orderNumber);
  await page.getByRole("button", { name: "بحث" }).click();
  await page.getByRole("link", { name: orderNumber }).click();
  await expect(page.getByText("#ad-code-123")).toBeVisible();
  await page.getByLabel(/رقم الحملة/).fill("1790000000000001");
  await page.getByRole("button", { name: "ربط" }).click();
  await expect(page.getByText("قيد التنفيذ").first()).toBeVisible();

  const csv = await (await page.request.get(`/api/admin/orders?q=${orderNumber}`)).text();
  expect(csv).toContain(orderNumber);
  expect(csv).toContain("445");

  await page.getByRole("button", { name: "استرداد كامل" }).click();
  await page.getByRole("button", { name: /^أعد/ }).click();
  await expect(page.getByText("مسترد").first()).toBeVisible();
});

test("admin manages services, keys and customers", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(admin.email);
  await page.getByLabel("كلمة المرور").fill(admin.password);
  await page.getByRole("button", { name: "دخول" }).click();
  await expect(page).toHaveURL(/\/orders$/);

  await page.goto("/admin/services/new");
  const name = `خدمة ${stamp}`;
  await page.getByLabel("الاسم بالعربية").fill(name);
  await page.getByLabel("الاسم بالإنجليزية").fill(`Service ${stamp}`);
  await page.getByLabel("الوصف بالعربية").fill("وصف الخدمة");
  await page.getByLabel("الوصف بالإنجليزية").fill("Service description");
  await page.getByLabel("الوحدة بالعربية").fill("يوم");
  await page.getByLabel("الوحدة بالإنجليزية").fill("day");
  await page.getByLabel("المعرّف في الرابط").fill(`svc-${stamp}`);
  await page.getByLabel(/^تكلفة الوحدة/).fill("100");
  await page.getByLabel(/^هامش الربح/).fill("25");
  await expect(page.getByLabel(/^سعر البيع/)).toHaveValue("125.00");
  await page.getByRole("button", { name: "حفظ الخدمة" }).click();
  await expect(page).toHaveURL(/\/admin\/services$/);
  const row = page.getByRole("row", { name: new RegExp(name) });
  await row.getByRole("button", { name: "تعطيل" }).click();
  await expect(row.getByText("معطلة", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "حذف" }).click();
  await row.getByRole("button", { name: "تأكيد الحذف" }).click();
  await expect(row).toHaveCount(0);

  await page.goto("/admin/api");
  await page.getByLabel("مفتاح جديد").fill("e2e-secret-token");
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظت الإعدادات")).toBeVisible();
  await page.reload();
  expect(await page.content()).not.toContain("e2e-secret-token");
  const saved = await sql(`SELECT value FROM "Setting" WHERE key = 'tiktokAdsToken'`, []);
  expect(saved.rows[0].value).not.toContain("e2e-secret-token");
  await page.getByRole("button", { name: "حذف المفتاح المحفوظ" }).click();
  await page.getByRole("button", { name: "تأكيد الحذف" }).click();
  await expect(page.getByText("محفوظ ومشفر")).toHaveCount(0);

  await page.goto("/admin/customers");
  await page.getByRole("searchbox").fill(customer.email);
  await page.getByRole("button", { name: "بحث" }).click();
  await page.getByRole("link", { name: customer.name }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByText("حُفظت التغييرات")).toBeVisible();
});

test("a disabled customer cannot sign in", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("البريد الإلكتروني").fill(customer.email);
  await page.getByLabel("كلمة المرور").fill(customer.password);
  await page.getByRole("button", { name: "دخول" }).click();
  await expect(page.getByText("هذا الحساب موقوف")).toBeVisible();
});
