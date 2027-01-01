import { expect, test, type Browser, type Page } from "@playwright/test";

const EMAIL = process.env.E2E_EMAIL ?? "lakshmi@threadsandknots.local";
const PASSWORD = process.env.E2E_PASSWORD ?? "Boutique-Start-2025";

async function signIn(page: Page, email = EMAIL, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

async function signInAsOwner(page: Page) {
  await signIn(page);
  await expect(page.getByRole("heading", { name: /Namaste/ })).toBeVisible();
}

function unique() {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

function uniqueMobile() {
  return `9${unique().slice(-9)}`;
}

async function createCustomer(page: Page, name: string) {
  await page.goto("/customers/new");
  await page.getByLabel("Full name").fill(name);
  await page.getByRole("textbox", { name: "Mobile", exact: true }).fill(uniqueMobile());
  await page.getByRole("button", { name: "Save customer" }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

async function newSession(browser: Browser) {
  const context = await browser.newContext();
  return { context, page: await context.newPage() };
}

test("unauthenticated visitors are sent to sign in and bad credentials are rejected", async ({ page }) => {
  await page.goto("/customers");
  await expect(page).toHaveURL(/\/login\?next=%2Fcustomers/);
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill("definitely-wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
});

test("sign-in never redirects to another site", async ({ page }) => {
  await page.goto("/login?next=/%09/example.com/phish");
  await page.getByLabel("Email").fill(EMAIL);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: /Namaste/ })).toBeVisible();
  expect(new URL(page.url()).host).toBe(new URL(test.info().project.use.baseURL!).host);
});

test("roles page shows current permissions when role data is already cached", async ({ page }) => {
  await signInAsOwner(page);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  await nav.getByRole("link", { name: "Staff" }).click();
  await expect(page.getByRole("heading", { name: "Staff" })).toBeVisible();
  await expect(page.getByRole("table")).toBeVisible();
  // Client-side navigation reuses the roles query cached by the staff page.
  await nav.getByRole("link", { name: "Roles & permissions" }).click();
  await expect(page.getByRole("checkbox", { name: "Manager: View customers" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: "Owner: View audit log" })).toBeChecked();
  for (const save of await page.getByRole("button", { name: "Save" }).all()) {
    await expect(save).toBeDisabled();
  }
});

test("customer registration, measurement versions and comparison", async ({ page }) => {
  await signInAsOwner(page);
  const name = `E2E Customer ${unique()}`;

  await page.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Customers" }).click();
  await page.getByRole("link", { name: "New customer" }).click();
  await page.getByLabel("Full name").fill(name);
  await page.getByRole("textbox", { name: "Mobile", exact: true }).fill(uniqueMobile());
  await page.getByRole("button", { name: "Save customer" }).click();

  await expect(page.getByRole("heading", { name })).toBeVisible();
  await page.getByRole("tab", { name: "Measurements" }).click();
  await page.getByRole("button", { name: "New measurement profile" }).first().click();

  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Garment type").selectOption({ label: "Dress" });
  await dialog.getByRole("button", { name: "Create & record measurements" }).click();

  await expect(page).toHaveURL(/\/measurements\/\d+\?record=1/);
  await page.getByLabel("Bust (in)").fill("36");
  await page.getByLabel("Waist (in)").fill("30");
  await page.getByLabel("Hip (in)").fill("38");
  await page.getByLabel("Dress length (in)").fill("45");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Version 1 saved.")).toBeVisible();

  // Out-of-range values are rejected client-side before reaching the server.
  await page.getByRole("button", { name: "Record new version" }).click();
  await expect(page.getByText("Values are pre-filled from version 1.")).toBeVisible();
  await page.getByLabel("Waist (in)").fill("500");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByLabel("Waist (in)")).toHaveAttribute("aria-invalid", "true");

  await page.getByLabel("Waist (in)").fill("31.5");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Version 2 saved.")).toBeVisible();

  await page.getByRole("button", { name: "Compare versions" }).click();
  const table = page.getByRole("table");
  await expect(table).toBeVisible();
  const waistRow = table.getByRole("row", { name: /Waist/ });
  await expect(waistRow).toContainText("30");
  await expect(waistRow).toContainText("31.5");
  await expect(waistRow).toContainText("+1.5");

  // Switching the display unit converts from the stored centimetres.
  await page.getByRole("radio", { name: "Centimetres" }).click();
  await expect(waistRow).toContainText("80.01");
});

test("customer addresses, search and deactivation lifecycle", async ({ page }) => {
  await signInAsOwner(page);
  const name = `E2E Address ${unique()}`;
  await createCustomer(page, name);

  await page.getByRole("button", { name: "Add address" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Address line 1").fill("Plot 12, Road No. 3, Banjara Hills");
  await dialog.getByLabel("City").fill("Hyderabad");
  await dialog.getByLabel("PIN code").fill("500034");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Address saved.")).toBeVisible();
  await expect(page.getByText("Hyderabad, Telangana – 500034")).toBeVisible();
  await expect(page.getByText("Default", { exact: true })).toBeVisible();

  // Editing an existing address must send only editable fields.
  await page.getByRole("button", { name: "Edit address Home" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("City").fill("Secunderabad");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Secunderabad, Telangana – 500034")).toBeVisible();

  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Notes").fill("Prefers silk blouses");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Customer details saved.")).toBeVisible();

  await page.getByRole("button", { name: "Deactivate" }).click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Reason (optional)").fill("Moved abroad");
  await dialog.getByRole("button", { name: "Deactivate" }).click();
  await expect(page.getByText("Customer deactivated.")).toBeVisible();
  await expect(page.getByText(/This customer was deactivated/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Add address" })).toHaveCount(0);

  // Inactive customers are hidden from the default (active) list but found under "All".
  await page.goto(`/customers?q=${encodeURIComponent(name)}`);
  await expect(page.getByText("No customers match your search")).toBeVisible();
  await page.goto(`/customers?q=${encodeURIComponent(name)}&status=ALL`);
  await page.getByRole("link", { name }).click();

  await page.getByRole("button", { name: "Reactivate" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByText("Customer reactivated.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add address" })).toBeVisible();

  await page.getByRole("tab", { name: "Activity" }).click();
  await expect(page.getByText("Customer deactivated", { exact: true })).toBeVisible();
  await expect(page.getByText("Address updated", { exact: true })).toBeVisible();
});

test("a configured garment template drives measurement capture", async ({ page }) => {
  await signInAsOwner(page);
  const id = unique().slice(-8);
  const garment = `E2E Gown ${id}`;

  await page.goto("/settings/garments");
  await page.getByRole("button", { name: "New garment type" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Code").fill(`E2E${id}`);
  await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(garment);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Garment type saved.")).toBeVisible();

  await page.getByRole("row", { name: new RegExp(garment) }).getByRole("link", { name: "Edit template" }).click();
  await expect(page.getByRole("heading", { name: `${garment} measurement template` })).toBeVisible();
  await page.getByRole("button", { name: "Add measurement field" }).click();
  await page.getByRole("textbox", { name: "Label", exact: true }).fill("Chest round");
  await expect(page.getByLabel("Field key")).toHaveValue("chest_round");
  await page.getByRole("checkbox", { name: "Required when recording" }).check();
  // The editor has a Save button both above and below the field list.
  await page.getByRole("button", { name: "Save template" }).first().click();
  await expect(page.getByText("Template saved.")).toBeVisible();
  // New templates start empty at revision 1; the first save produces revision 2.
  await expect(page.getByText(/Revision 2 ·/)).toBeVisible();

  const customer = `E2E Template ${id}`;
  await createCustomer(page, customer);
  await page.getByRole("tab", { name: "Measurements" }).click();
  await page.getByRole("button", { name: "New measurement profile" }).first().click();
  dialog = page.getByRole("dialog");
  await dialog.getByLabel("Garment type").selectOption({ label: garment });
  await dialog.getByRole("button", { name: "Create & record measurements" }).click();

  await page.getByRole("radio", { name: "Centimetres" }).click();
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByLabel("Chest round (cm)")).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel("Chest round (cm)").fill("88.5");
  await page.getByRole("button", { name: "Save version" }).click();
  await expect(page.getByText("Version 1 saved.")).toBeVisible();
  await expect(page.getByText("88.5 cm")).toBeVisible();
});

test("staff onboarding, forced password change, role-based access and revocation", async ({ page, browser }) => {
  await signInAsOwner(page);
  const id = unique();
  const staffName = `E2E Designer ${id}`;
  const staffEmail = `designer${id}@threadsandknots.local`;
  const tempPassword = "Temporary-Pass-2025";
  const newPassword = "Designer-Pass-2026";

  await page.goto("/admin/staff");
  await page.getByRole("button", { name: "Add staff member" }).click();
  let dialog = page.getByRole("dialog");
  await dialog.getByLabel("Full name").fill(staffName);
  await dialog.getByLabel(/^Email/).fill(staffEmail);
  await dialog.getByLabel("Role").selectOption({ label: "Designer" });
  await dialog.getByLabel("Temporary password").fill(tempPassword);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Staff member saved.")).toBeVisible();
  await expect(page.getByRole("row", { name: new RegExp(staffName) })).toContainText("Password change pending");

  const designer = await newSession(browser);
  try {
    await signIn(designer.page, staffEmail, tempPassword);
    await expect(designer.page).toHaveURL(/\/change-password/);
    await designer.page.getByLabel(/^Current password/).fill(tempPassword);
    await designer.page.getByLabel(/^New password/).fill(newPassword);
    await designer.page.getByLabel(/^Confirm new password/).fill(newPassword);
    await designer.page.getByRole("button", { name: "Update password" }).click();
    await expect(designer.page.getByRole("heading", { name: /Namaste/ })).toBeVisible();

    const nav = designer.page.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("link", { name: "Customers" })).toBeVisible();
    await expect(nav.getByRole("link", { name: "Staff" })).toHaveCount(0);
    await expect(nav.getByRole("link", { name: "Garment templates" })).toHaveCount(0);

    await designer.page.goto("/customers");
    await expect(designer.page.getByRole("heading", { name: "Customers" })).toBeVisible();
    await expect(designer.page.getByRole("link", { name: "New customer" })).toHaveCount(0);

    await designer.page.goto("/admin/staff");
    await expect(designer.page.getByText("You don't have access to this area")).toBeVisible();

    // Owner deactivates the account; the designer's existing session is revoked on its next request.
    await page.reload();
    await page.getByRole("button", { name: `Edit ${staffName}` }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("checkbox", { name: /Account is active/ }).uncheck();
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Staff member saved.")).toBeVisible();

    await designer.page.goto("/customers");
    await expect(designer.page).toHaveURL(/\/login/);
    await signIn(designer.page, staffEmail, newPassword);
    await expect(designer.page.getByText("Email or password is incorrect.")).toBeVisible();
  } finally {
    await designer.context.close();
  }

  await page.goto("/admin/audit");
  await expect(page.getByText("Staff account deactivated").first()).toBeVisible();
});

test("a tailor following customer or measurement links sees an access panel, not an error", async ({ page, browser }) => {
  await signInAsOwner(page);
  const id = unique();
  const email = `tailor${id}@threadsandknots.local`;
  const xsrf = (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")?.value ?? "";
  const created = await page.request.post("/api/v1/staff", {
    headers: { "X-XSRF-TOKEN": xsrf },
    data: { email, fullName: `E2E Tailor ${id}`, role: "TAILOR", temporaryPassword: "Temporary-Pass-2025" },
  });
  expect(created.status()).toBe(201);
  const dash = await (await page.request.get("/api/v1/dashboard/summary")).json();
  const recent = dash.recentMeasurements[0];

  const tailor = await newSession(browser);
  try {
    await signIn(tailor.page, email, "Temporary-Pass-2025");
    await tailor.page.getByLabel(/^Current password/).fill("Temporary-Pass-2025");
    await tailor.page.getByLabel(/^New password/).fill("Tailor-Pass-2026");
    await tailor.page.getByLabel(/^Confirm new password/).fill("Tailor-Pass-2026");
    await tailor.page.getByRole("button", { name: "Update password" }).click();
    await expect(tailor.page.getByRole("heading", { name: /Namaste/ })).toBeVisible();

    for (const path of ["/customers", `/customers/${recent.customerId}`, `/measurements/${recent.profileId}`, "/orders"]) {
      await tailor.page.goto(path);
      await expect(tailor.page.getByText("You don't have access to this area")).toBeVisible();
      await expect(tailor.page.getByRole("button", { name: "Try again" })).toHaveCount(0);
    }
  } finally {
    await tailor.context.close();
  }
});

test("password toggle, customer files, measurement images and order history tabs", async ({ page }) => {
  await page.goto("/login");
  const password = page.getByLabel("Password");
  await password.fill("typed-secret");
  await page.getByRole("button", { name: "Show characters" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await page.getByRole("button", { name: "Hide characters" }).click();
  await expect(password).toHaveAttribute("type", "password");

  await signInAsOwner(page);
  await createCustomer(page, `E2E Files ${unique()}`);
  const customerId = Number(new URL(page.url()).pathname.split("/").pop());
  const xsrf = (await page.context().cookies()).find((c) => c.name === "XSRF-TOKEN")?.value ?? "";
  const post = async (path: string, data: object) => {
    const response = await page.request.post(`/api/v1${path}`, { headers: { "X-XSRF-TOKEN": xsrf }, data });
    expect(response.status()).toBe(201);
    return response.json();
  };
  const types: { id: number; code: string }[] = await (await page.request.get("/api/v1/garment-types")).json();
  const kurti = types.find((t) => t.code === "KURTI")!.id;
  await post("/orders", {
    customerId,
    channel: "WALK_IN",
    promisedDate: new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10),
    confirm: true,
    advancePayment: { amount: 250, method: "UPI" },
    items: [{ garmentTypeId: kurti, quantity: 1, unitPrice: 900, measurementsNotRequired: true, design: { colour: "Teal" } }],
  });
  const profile = await post(`/customers/${customerId}/measurement-profiles`, { garmentTypeId: kurti, label: "With images" });
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

  await page.reload();
  await page.getByRole("tab", { name: "Attachments" }).click();
  await page.locator('input[type="file"]').setInputFiles({ name: "reference.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "reference.png" })).toBeVisible();

  await page.getByRole("tab", { name: "Payments" }).click();
  await expect(page.getByRole("link", { name: "Receipt" })).toBeVisible();
  await expect(page.getByText("₹650.00")).toBeVisible();
  await page.getByRole("tab", { name: "Design preferences" }).click();
  await expect(page.getByText("Teal").first()).toBeVisible();

  await page.goto(`/measurements/${profile.id}`);
  await page.locator('input[type="file"]').setInputFiles({ name: "posture.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "posture.png" })).toBeVisible();
  await page.getByRole("button", { name: "Remove posture.png" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("No reference images yet")).toBeVisible();
});

test("interface is English-only with no language switch", async ({ page }) => {
  await signInAsOwner(page);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.getByRole("button", { name: "Switch language" })).toHaveCount(0);
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "My account" })).toBeVisible();
  await expect(page.getByText("Language", { exact: true })).toHaveCount(0);
});
