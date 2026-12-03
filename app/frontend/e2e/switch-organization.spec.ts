import { expect, test } from "@playwright/test";
import { ACCOUNTS, logIn } from "./accounts";

// UC-14 extension 2a, FR-UC14.11: a recruiter of several organizations switches the one they act for,
// and then sees only that organization's postings. The switch is stored, so this test has its own account.

test("a recruiter of two organizations switches the one they act for", async ({ page }, testInfo) => {
  // The projects run side by side and the switch is stored, so a second run on this account would race the first
  test.skip(testInfo.project.name !== "laptop", "the switch is stored on the account; one project runs it");
  await logIn(page, ACCOUNTS.switcher);
  await expect(page.getByRole("button", { name: "Acting for Waco Health Partners. Switch organization" })).toBeVisible();
  // Switch from the postings page itself: it stays mounted, so the list must reload without a page refresh
  await page.getByRole("navigation", { name: "Navigation" }).getByRole("link", { name: "Postings" }).first().click();
  await expect(page.getByText("Every posting of Waco Health Partners, with its status.")).toBeVisible();

  await page.getByRole("button", { name: /^Acting for Waco Health Partners/ }).click();
  await page.getByRole("menuitemradio", { name: "Brazos Analytics" }).click();

  await expect(page.getByRole("button", { name: "Acting for Brazos Analytics. Switch organization" })).toBeVisible();
  await expect(page.getByText("Every posting of Brazos Analytics, with its status.")).toBeVisible();

  // The choice outlasts the session
  await page.reload();
  await expect(page.getByRole("button", { name: /^Acting for Brazos Analytics/ })).toBeVisible();

  // Back to the first one, so a repeated run starts from the same place
  await page.getByRole("button", { name: /^Acting for Brazos Analytics/ }).click();
  await page.getByRole("menuitemradio", { name: "Waco Health Partners" }).click();
  await expect(page.getByRole("button", { name: /^Acting for Waco Health Partners/ })).toBeVisible();
});
