import { expect, test, type Browser, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "lakshmi@threadsandknots.local";
const PASSWORD = process.env.E2E_PASSWORD ?? "Boutique-Start-2025";

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

function unique() {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

/** yyyy-mm-dd in the boutique's time zone, days from today. */
function isoDay(offset: number) {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + offset);
  return d.toISOString().slice(0, 10);
}

async function api(page: Page, method: "get" | "post", path: string, data?: unknown) {
  const xsrf = (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")?.value ?? "";
  const res = await page.request[method](`/api/v1${path}`, { headers: { "X-XSRF-TOKEN": xsrf }, data });
  expect(res.ok(), `${method.toUpperCase()} ${path}: ${await res.text()}`).toBeTruthy();
  return res.json();
}

async function newSession(browser: Browser) {
  const context = await browser.newContext();
  return { context, page: await context.newPage() };
}

test("production: assign work, tailor workspace, board, trial and quality check", async ({ page, browser }) => {
  test.setTimeout(180_000);
  await signIn(page, EMAIL, PASSWORD);
  await expect(page.getByRole("heading", { name: /Namaste/ })).toBeVisible();

  const id = unique();
  const tailorName = `E2E Tailor ${id}`;
  const tailorEmail = `tailor${id}@threadsandknots.local`;
  await api(page, "post", "/staff", { email: tailorEmail, fullName: tailorName, role: "TAILOR", temporaryPassword: "Temporary-Pass-2025" });
  const customerName = `E2E Production ${id}`;
  const customer = await api(page, "post", "/customers", { fullName: customerName, mobile: `9${id.slice(-9)}`, source: "WALK_IN", marketingConsent: false });
  const types: { id: number; code: string }[] = await api(page, "get", "/garment-types");
  const blouse = types.find((t) => t.code === "BLOUSE")!.id;
  const order = await api(page, "post", "/orders", {
    customerId: customer.id,
    channel: "WALK_IN",
    promisedDate: isoDay(10),
    confirm: true,
    items: [{ garmentTypeId: blouse, quantity: 1, unitPrice: 1500, measurementsNotRequired: true, design: { style: "Boat neck" } }],
  });
  const item = order.items[0];
  const garmentUrl = `/orders/${order.id}/items/${item.id}`;

  // The owner plans the cutting work and assigns it to the tailor.
  await page.goto(garmentUrl);
  await page.getByRole("button", { name: "Add task" }).click();
  let dialog = page.getByRole("dialog");
  await expect(dialog.getByLabel("Work")).toHaveValue("CUTTING");
  await dialog.getByLabel("Assign to").selectOption({ label: `${tailorName} — 0 open` });
  await dialog.getByLabel("Instructions").fill("Cut from the silk, keep the border for sleeves");
  await dialog.getByRole("button", { name: "Add task" }).click();
  await expect(page.getByText(`Cutting task added for ${item.garmentCode}.`)).toBeVisible();
  await expect(page.getByTestId("task-list")).toContainText(`Tailor: ${tailorName}`);

  // The tailor sees only their own job, with the design but no customer name or prices (AC-07).
  const tailor = await newSession(browser);
  try {
    await signIn(tailor.page, tailorEmail, "Temporary-Pass-2025");
    await tailor.page.getByLabel(/^Current password/).fill("Temporary-Pass-2025");
    await tailor.page.getByLabel(/^New password/).fill("Tailor-Pass-2026");
    await tailor.page.getByLabel(/^Confirm new password/).fill("Tailor-Pass-2026");
    await tailor.page.getByRole("button", { name: "Update password" }).click();
    await expect(tailor.page.getByRole("heading", { name: /Namaste/ })).toBeVisible();
    await expect(tailor.page.getByText("My open work")).toBeVisible();

    await tailor.page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "My work" }).click();
    await expect(tailor.page.getByRole("heading", { name: "My work" })).toBeVisible();
    await tailor.page.getByRole("link", { name: item.garmentCode }).click();
    await expect(tailor.page.getByRole("heading", { name: /Cutting · Blouse × 1/ })).toBeVisible();
    await expect(tailor.page.getByText("Boat neck")).toBeVisible();
    await expect(tailor.page.getByText("Cut from the silk, keep the border for sleeves")).toBeVisible();
    await expect(tailor.page.getByText(customerName)).toHaveCount(0);
    await expect(tailor.page.getByText("₹")).toHaveCount(0);

    await tailor.page.getByRole("button", { name: "Start work" }).click();
    await tailor.page.getByRole("dialog").getByRole("button", { name: "Start work" }).click();
    await expect(tailor.page.getByRole("heading", { name: /Cutting · Blouse/ })).toContainText("In progress");
    await tailor.page.getByRole("button", { name: "Mark done" }).click();
    await tailor.page.getByRole("dialog").getByRole("button", { name: "Mark done" }).click();
    await expect(tailor.page.getByRole("heading", { name: /Cutting · Blouse/ })).toContainText("Done");

    await tailor.page.goto(garmentUrl);
    await expect(tailor.page.getByText("You don't have access to this area")).toBeVisible();
    await tailor.page.goto("/production");
    await expect(tailor.page.getByText("You don't have access to this area")).toBeVisible();
  } finally {
    await tailor.context.close();
  }

  // Starting the task moved the garment into Cutting; the board moves it on to stitching.
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Production board" }).click();
  await page.getByLabel("Search garments").fill(item.garmentCode);
  const card = page.getByTestId(`card-${item.garmentCode}`);
  await expect(page.getByRole("region", { name: "Cutting" }).getByTestId(`card-${item.garmentCode}`)).toBeVisible();
  await card.getByRole("button", { name: "Start stitching" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Update status" }).click();
  await expect(page.getByRole("region", { name: "Stitching" }).getByTestId(`card-${item.garmentCode}`)).toBeVisible();

  // Trial: send for trial, book it, record the customer's approval.
  await page.goto(garmentUrl);
  await page.getByRole("button", { name: "Send for trial", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Update status" }).click();
  await page.getByRole("button", { name: "Schedule trial" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Notes").fill("Customer brings matching heels");
  await dialog.getByRole("button", { name: "Schedule trial" }).click();
  await expect(page.getByText("Trial scheduled.")).toBeVisible();
  await page.getByRole("button", { name: "Record result" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Customer feedback").fill("Fits perfectly");
  await dialog.getByRole("button", { name: "Save result" }).click();
  await expect(page.getByRole("heading", { name: /Blouse × 1/ })).toContainText("Quality check");

  // Quality check with the checklist marks the garment ready (FR-017).
  await page.getByRole("button", { name: "Record quality check" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pass and mark ready" }).click();
  await expect(page.getByText(`${item.garmentCode} passed quality check and is ready.`)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Blouse × 1/ })).toContainText("Ready");
  await expect(page.getByText("Passed", { exact: true })).toBeVisible();

  // The trial appears on the trials calendar, and the order history records production events (AC-08).
  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Trials" }).click();
  await page.getByRole("radio", { name: "Month" }).click();
  await expect(page.getByRole("link", { name: item.garmentCode })).toBeVisible();
  await page.goto(`/orders/${order.id}`);
  await expect(page.getByText("Quality check recorded").first()).toBeVisible();
  await expect(page.getByText("Trial result recorded").first()).toBeVisible();
  await expect(page.getByText("Production task created").first()).toBeVisible();
});
