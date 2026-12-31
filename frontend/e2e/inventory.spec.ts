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

test("stock is bought, used and adjusted, and running low raises a notification", async ({ page }) => {
  test.setTimeout(120_000);
  await signInAsOwner(page);
  const tag = `${Date.now()}`.slice(-8);
  const supplier = `E2E Textiles ${tag}`;
  const itemName = `E2E Silk ${tag}`;
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  const dialog = page.getByRole("dialog");

  await nav.getByRole("link", { name: "Suppliers" }).click();
  await page.getByRole("button", { name: "New supplier" }).click();
  await dialog.getByLabel("Supplier name").fill(supplier);
  await dialog.getByRole("button", { name: "Add supplier" }).click();
  await expect(page.getByText(supplier)).toBeVisible();

  await nav.getByRole("link", { name: "Stock items" }).click();
  await page.getByRole("button", { name: "New item" }).click();
  await dialog.getByLabel("SKU").fill(`silk-${tag}`);
  await dialog.getByLabel("Name").fill(itemName);
  await dialog.getByLabel("Reorder level").fill("5");
  await dialog.getByLabel("Preferred supplier").selectOption({ label: supplier });
  await dialog.getByRole("button", { name: "Add item" }).click();
  await expect(page.getByRole("heading", { name: new RegExp(itemName) })).toContainText("Out of stock");
  const itemUrl = page.url();
  const quantity = page.getByTestId("stock-quantity");

  await page.getByRole("button", { name: "Record purchase" }).click();
  await dialog.getByLabel("Bill number").fill(`B-${tag}`);
  await dialog.getByLabel("Quantity (m)").fill("12.5");
  await dialog.getByLabel("Cost per unit (₹)").fill("100");
  await expect(dialog.getByText("Total cost ₹1,250.00")).toBeVisible();
  await dialog.getByRole("button", { name: "Save purchase" }).click();
  await expect(quantity).toHaveText("12.5 m");

  await page.getByRole("button", { name: "Use stock" }).click();
  await dialog.getByLabel("Quantity (m)").fill("20");
  await dialog.getByRole("button", { name: "Record usage" }).click();
  await expect(dialog.getByText("Only 12.5 m is in stock.")).toBeVisible();
  await dialog.getByLabel("Quantity (m)").fill("8");
  await dialog.getByRole("button", { name: "Record usage" }).click();
  await expect(quantity).toHaveText("4.5 m");

  await page.getByRole("button", { name: "Adjust" }).click();
  await dialog.getByRole("radio", { name: "Remove stock" }).click();
  await dialog.getByLabel("Quantity (m)").fill("0.5");
  await dialog.getByLabel("Reason").fill("Damaged end");
  await dialog.getByRole("button", { name: "Save adjustment" }).click();
  await expect(quantity).toHaveText("4 m");
  await expect(page.getByRole("row", { name: /Adjusted/ })).toContainText("Damaged end");

  await nav.getByRole("link", { name: "Purchases" }).click();
  await expect(page.getByText(`${supplier} · Bill B-${tag}`)).toBeVisible();

  await page.getByRole("link", { name: /^Notifications, \d+ unread$/ }).click();
  const alert = page.getByRole("listitem").filter({ hasText: itemName });
  await expect(alert).toContainText("Low stock");
  await expect(alert).toContainText("4 metre(s) left");
  await alert.getByRole("button", { name: /as read$/ }).click();
  await expect(alert.getByRole("button", { name: /as read$/ })).toHaveCount(0);
  await alert.getByRole("link", { name: "Low stock" }).click();
  await expect(page).toHaveURL(itemUrl);
});
