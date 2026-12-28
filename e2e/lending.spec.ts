import { expect, test, type Page } from "@playwright/test";
import { day } from "../lib/catalog";

async function signIn(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in to lend or borrow" }).click();
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await expect(page.getByRole("heading", { name: "Tool board" })).toBeVisible();
}

test("the public catalog works at phone, tablet and desktop widths", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page.getByText("Cordless drill")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  for (const width of [1440, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width);
    await page.screenshot({
      path: info.outputPath("public-" + width + ".png"),
      fullPage: true,
    });
  }
  await expect(page.getByText("Sam Rivera")).toHaveCount(0);
  await page.getByRole("button", { name: "Power tools" }).click();
  await expect(page.getByText("Four-person tent")).toHaveCount(0);
  await page.getByRole("button", { name: "How it works" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("two neighbors can list, request, approve, receive a notification and return", async ({
  page,
  browser,
}, info) => {
  const tool = "Practice mallet " + Date.now();
  const borrower = await browser.newPage({
    viewport: { width: 390, height: 850 },
  });
  await signIn(page, "Sam Rivera");
  await page.screenshot({ path: info.outputPath("board.png"), fullPage: true });
  await page.getByRole("button", { name: "List a tool" }).click();
  await page.getByLabel("Tool name").fill(tool);
  await page
    .getByRole("combobox", { name: "Category" })
    .selectOption("Hand tools");
  await page
    .getByLabel("Short description")
    .fill("Small rubber head with wooden handle.");
  await page.getByRole("button", { name: "List tool", exact: true }).click();
  const listing = page.locator("article").filter({ hasText: tool });
  await expect(listing).toBeVisible();
  await signIn(borrower, "Maya Chen");
  await borrower
    .locator("article")
    .filter({ hasText: tool })
    .getByRole("button", { name: "Request" })
    .click();
  await borrower.getByLabel("Return date").fill(day(1));
  await borrower.getByRole("button", { name: "Send request" }).click();
  const row = borrower.locator("article").filter({ hasText: tool });
  await expect(row.getByText("pending", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Incoming requests" }).click();
  await listing.getByRole("button", { name: "Approve" }).click();
  await expect(row.getByText("approved", { exact: true })).toBeVisible();
  await expect(row.getByText(/Notification sent/)).toBeVisible();
  await borrower.screenshot({
    path: info.outputPath("requests.png"),
    fullPage: true,
  });
  await borrower.getByRole("button", { name: "Notifications" }).click();
  await expect(
    borrower.getByRole("dialog").getByText(new RegExp(tool)),
  ).toBeVisible();
  await listing.getByRole("button", { name: "Mark returned" }).click();
  await expect(row.getByText("returned", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "My listings" }).click();
  await listing.getByRole("button", { name: "Remove" }).click();
  await page.getByRole("button", { name: "Remove listing" }).click();
  await expect(listing).toHaveCount(0);
  await borrower.close();
});
test("only the admin account has a global loan view", async ({ page }) => {
  await signIn(page, "Jo Parker");
  await page.getByRole("button", { name: "All loans" }).click();
  await expect(page.getByText("Step ladder")).toBeVisible();
  await page.getByRole("button", { name: "Audit log" }).click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await page.getByRole("button", { name: /Switch account/ }).click();
  await page.getByRole("button", { name: /Maya Chen/ }).click();
  await expect(page.getByRole("heading", { name: "Tool board" })).toBeVisible();
  await expect(page.getByRole("button", { name: "All loans" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Audit log" })).toHaveCount(0);
});
