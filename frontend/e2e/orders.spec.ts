import { expect, test, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "lakshmi@threadsandknots.local";
const PASSWORD = process.env.E2E_PASSWORD ?? "Boutique-Start-2025";

async function signInAsOwner(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Namaste/ })).toBeVisible();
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

async function createCustomer(page: Page, name: string) {
  await page.goto("/customers/new");
  await page.getByLabel("Full name").fill(name);
  await page.getByRole("textbox", { name: "Mobile", exact: true }).fill(`9${unique().slice(-9)}`);
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function moveGarment(page: Page, action: string, note?: string) {
  await page.getByRole("button", { name: action, exact: true }).first().click();
  const dialog = page.getByRole("dialog");
  if (note) await dialog.getByRole("textbox").fill(note);
  await dialog.getByRole("button", { name: "Update status" }).click();
  await expect(dialog).toBeHidden();
}

test("order with reused and order-only measurements keeps its snapshot through production and payment", async ({ page }) => {
  test.setTimeout(180_000);
  await signInAsOwner(page);
  const name = `E2E Order ${unique()}`;
  await createCustomer(page, name);

  // Blouse measurements saved to the customer's profile.
  await page.getByRole("tab", { name: "Measurements" }).click();
  await page.getByRole("button", { name: "New measurement profile" }).first().click();
  const profileDialog = page.getByRole("dialog");
  await profileDialog.getByLabel("Garment type").selectOption({ label: "Blouse" });
  await profileDialog.getByRole("button", { name: "Create & record measurements" }).click();
  await page.getByLabel("Bust (in)").fill("34");
  await page.getByLabel("Waist (in)").fill("28");
  await page.getByLabel("Shoulder (in)").fill("14");
  await page.getByLabel("Sleeve length (in)").fill("10");
  await page.getByLabel("Blouse length (in)").fill("15");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Version 1 saved.")).toBeVisible();
  const profileUrl = page.url().split("?")[0]!;

  // "Use in order" starts the wizard with the customer, a blouse and these saved measurements.
  await page.getByRole("link", { name: "Use in order" }).click();
  await expect(page.getByRole("heading", { name: "New order" })).toBeVisible();
  await expect(page.getByLabel("Garment type")).toHaveValue(/\d+/);
  await page.getByLabel("Quantity").fill("2");
  await page.locator("#g0-design-style").fill("Boat neck");
  await page.getByRole("button", { name: "Add another garment" }).click();
  await page.locator("#g1-type").selectOption({ label: "Kurti" });
  await page.getByRole("button", { name: "Next" }).click();

  // Measurements: the blouse reuses the saved version; the kurti gets values for this order only.
  await expect(page.getByText("Version 1 · measured")).toBeVisible();
  const kurti = page.locator("section").filter({ hasText: "Garment 2 · Kurti" });
  await kurti.getByRole("radio", { name: "Order-only values" }).click();
  await kurti.getByLabel("Bust (in)").fill("36");
  await kurti.getByLabel("Waist (in)").fill("30");
  await kurti.getByLabel("Hip (in)").fill("38");
  await kurti.getByLabel("Shoulder (in)").fill("14");
  await kurti.getByLabel("Kurti length (in)").fill("40");
  // Switching tabs never loses typed values; adjusting a saved version starts from its values.
  await kurti.getByRole("radio", { name: "Not required" }).click();
  await kurti.getByRole("radio", { name: "Order-only values" }).click();
  await expect(kurti.getByLabel("Bust (in)")).toHaveValue("36");
  const blouse = page.locator("section").filter({ hasText: "Garment 1 · Blouse" });
  await blouse.getByRole("radio", { name: "Order-only values" }).click();
  await expect(blouse.getByLabel("Bust (in)")).toHaveValue("34");
  await blouse.getByRole("radio", { name: "Saved measurements" }).click();
  await expect(page.getByText("Version 1 · measured")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();

  await page.getByLabel("Promised delivery date").fill(isoDay(10));
  await page.getByRole("button", { name: "Next" }).click();

  await page.locator("#g0-price").fill("1500");
  await page.locator("#g1-price").fill("2000");
  await page.getByLabel("Discount (₹)").fill("100");
  await page.locator("#advance-amount").fill("1000");
  await page.getByLabel("Method").selectOption({ label: "UPI" });
  await page.getByRole("button", { name: "Next" }).click();

  await expect(page.getByText("Order-only values")).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page).toHaveURL(/\/orders\/\d+$/);
  await expect(page.getByText(/Order TN-\d{4}-\d{5} confirmed\./)).toBeVisible();
  const orderUrl = page.url();
  await expect(page.getByRole("heading", { name: /TN-\d{4}-\d{5}/ })).toContainText("Confirmed");
  const summary = page.locator("section").filter({ hasText: "Payment summary" });
  await expect(summary).toContainText("₹4,900.00");
  await expect(summary).toContainText("₹3,900.00");
  await expect(summary).toContainText("Partly paid");

  // The customer's blouse measurements change after the order was confirmed (AC-06).
  await page.goto(`${profileUrl}?record=1`);
  await page.getByLabel("Waist (in)").fill("29");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Version 2 saved.")).toBeVisible();

  await page.goto(orderUrl);
  await page.getByRole("link", { name: "Blouse × 2" }).click();
  await expect(page.getByText(/The customer's profile now has version 2/)).toBeVisible();
  const values = page.getByTestId("snapshot-values");
  await expect(values.locator("div").filter({ hasText: "Waist" })).toContainText("28 in");

  // Production lifecycle for the blouse.
  await moveGarment(page, "Start cutting");
  await expect(page.getByText(/These measurements are locked/)).toBeVisible();
  await moveGarment(page, "Start stitching");
  await moveGarment(page, "Send for trial", "Trial on Saturday");
  await moveGarment(page, "Needs alteration", "Loosen the sleeves");
  await moveGarment(page, "Quality check");
  await moveGarment(page, "Mark ready");
  await expect(page.getByRole("heading", { name: /Blouse × 2/ })).toContainText("Ready");
  // The note shows in the production history and on the garment's alteration record.
  await expect(page.getByText("Loosen the sleeves")).toHaveCount(2);

  // Reference image uploaded through the UI shows on the garment and its job card.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  await page.getByLabel("Caption").fill("Neckline reference");
  await page.locator('input[type="file"]').setInputFiles({ name: "neckline.png", mimeType: "image/png", buffer: png });
  await expect(page.getByText("File uploaded.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Neckline reference" })).toBeVisible();

  // Job card shows the snapshot and no prices.
  await page.getByRole("link", { name: "Job card" }).click();
  await expect(page.getByRole("heading", { name: /TN-\d{4}-\d{5}-01/ })).toBeVisible();
  await expect(page.getByRole("row", { name: /Waist/ })).toContainText("28 in");
  await expect(page.getByRole("img", { name: "Neckline reference" })).toBeVisible();
  await expect(page.getByText("₹")).toHaveCount(0);

  // Balance payment and receipt.
  await page.goto(orderUrl);
  await expect(page.getByRole("heading", { name: /TN-/ })).toContainText("In production");
  await page.getByRole("button", { name: "Record payment" }).click();
  const payment = page.getByRole("dialog");
  await expect(payment.getByLabel("Amount (₹)")).toHaveValue("3900.00");
  await payment.getByRole("button", { name: "Record payment" }).click();
  await expect(page.getByText("Payment recorded.")).toBeVisible();
  await expect(summary).toContainText("Paid");
  await expect(page.getByRole("button", { name: "Record payment" })).toHaveCount(0);

  await page.getByRole("link", { name: "Receipt", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Order receipt" })).toBeVisible();
  await expect(page.getByText("Final payment")).toBeVisible();

  await page.goto(orderUrl);
  await expect(page.getByText("Payment recorded", { exact: true })).toHaveCount(2);
  await expect(page.getByText("Garment status changed").first()).toBeVisible();
});

test("a draft order is completed, confirmed, cancelled, reopened and paid with printable receipts", async ({ page }) => {
  test.setTimeout(120_000);
  await signInAsOwner(page);
  const name = `E2E Draft ${unique()}`;
  await createCustomer(page, name);

  await page.getByRole("tab", { name: "Orders" }).click();
  await expect(page.getByText("No orders yet")).toBeVisible();
  await page.getByRole("link", { name: "New order" }).first().click();
  await expect(page.getByRole("heading", { name: "New order" })).toBeVisible();
  await expect(page.getByText(name, { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await page.locator("#g0-type").selectOption({ label: "Saree" });
  await page.getByRole("button", { name: "Save as draft" }).click();
  await expect(page.getByText(/Draft TN-\d{4}-\d{5} saved\./)).toBeVisible();
  await expect(page.getByRole("heading", { name: /TN-/ })).toContainText("Draft");

  // Confirming lists everything that is missing.
  await page.getByRole("button", { name: "Confirm order" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Confirm order" }).click();
  await expect(dialog.getByText("Complete the order before confirming it.")).toBeVisible();
  await expect(dialog.getByText("Set the promised delivery date.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Edit details" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Promised delivery date").fill(isoDay(5));
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Order details saved.")).toBeVisible();

  await page.getByRole("button", { name: "Edit", exact: true }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Unit price (₹)").fill("750");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Garment updated.")).toBeVisible();

  await page.getByRole("button", { name: "Add measurements" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: "Not required" }).click();
  await dialog.getByRole("button", { name: "Save measurements" }).click();
  await expect(page.getByText("Measurements: Not required")).toBeVisible();

  await page.getByRole("button", { name: "Confirm order" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByText(/Order TN-\d{4}-\d{5} confirmed\./)).toBeVisible();
  await expect(page.getByRole("heading", { name: /TN-/ })).toContainText("Confirmed");

  await page.getByRole("button", { name: "Cancel order" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason").fill("Customer postponed the function");
  await dialog.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByText("Order cancelled.")).toBeVisible();
  await expect(page.getByText(/Customer postponed the function/)).toBeVisible();

  await page.getByRole("button", { name: "Reopen order" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reopen order" }).click();
  await expect(page.getByText("Order reopened.")).toBeVisible();
  await expect(page.getByRole("heading", { name: /TN-/ })).toContainText("Confirmed");

  const orderUrl = page.url();
  const history = page.getByRole("region", { name: "Payment history" });
  await expect(history.getByText("No payments recorded.")).toBeVisible();
  await page.getByRole("button", { name: "Record payment" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount (₹)").fill("250");
  await dialog.getByLabel("Method").selectOption({ label: "UPI" });
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(history.getByRole("link", { name: /view receipt for advance/i })).toBeVisible();

  await page.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog.getByLabel("Amount (₹)")).toHaveValue("500.00");
  await dialog.getByLabel("Method").selectOption({ label: "Card" });
  await dialog.getByLabel("Reference").fill("CARD-E2E");
  await dialog.getByLabel("Notes").fill("Internal payment note");
  await dialog.getByRole("button", { name: "Record payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(history.getByRole("link", { name: /view receipt/i })).toHaveCount(2);

  await page.getByRole("link", { name: "Receipt", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Order receipt" })).toBeVisible();
  const receipt = page.getByRole("article");
  await expect(receipt).toContainText("UPI");
  await expect(receipt).toContainText("CARD-E2E");

  await page.getByRole("link", { name: "Back to order" }).click();
  await history.getByRole("link", { name: /view receipt for advance/i }).click();
  await expect(page.getByRole("heading", { name: "Payment receipt" })).toBeVisible();
  await expect(receipt).toContainText("₹250.00");
  await expect(receipt).toContainText("UPI");
  await expect(receipt).not.toContainText("₹500.00");
  const print = page.getByRole("button", { name: "Print receipt", includeHidden: true });
  await expect(print).toBeVisible();
  await page.emulateMedia({ media: "print" });
  await expect(print).toBeHidden();
  await expect(receipt).toBeVisible();
  await page.emulateMedia({ media: "screen" });

  await page.getByRole("link", { name: "Back to order" }).click();
  await history.getByRole("link", { name: /view receipt for final/i }).click();
  await expect(receipt).toContainText("₹500.00");
  await expect(receipt).toContainText("CARD-E2E");
  await expect(receipt).not.toContainText("Internal payment note");
  await expect(receipt).not.toContainText("₹250.00");

  await page.goto(`${orderUrl}/payments/9007199254740991/receipt`);
  await expect(page.getByText("Payment not found")).toBeVisible();
  await expect(print).toHaveCount(0);

  await page.goto(`/orders?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("cell", { name: new RegExp(name) })).toBeVisible();
});
