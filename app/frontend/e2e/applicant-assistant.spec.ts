import { expect, test } from "@playwright/test";
import { ACCOUNTS, logIn } from "./accounts";

// ADR-0016: read-only applicant help assistant visible only to logged-in applicants

test("given a visitor or recruiter, then the applicant help assistant is not shown", async ({ page }) => {
  await page.goto("/jobs");
  await expect(page.getByRole("button", { name: "Help assistant" })).toHaveCount(0);

  await logIn(page, ACCOUNTS.recruiter, "/jobs");
  await expect(page.getByRole("button", { name: "Help assistant" })).toHaveCount(0);
});

test("given a logged-in applicant, when they open the help assistant and ask about their applications and interviews, then they get grounded answers without recruiter notes", async ({ page }) => {
  await logIn(page, ACCOUNTS.applicant, "/applications");

  await page.getByRole("button", { name: "Help assistant" }).click();
  const dialog = page.getByRole("dialog", { name: "Applicant help assistant" });
  await expect(dialog).toBeVisible();

  await dialog.getByRole("button", { name: "Summarize my applications" }).click();
  await expect(dialog).toContainText(/active application slots/i);
  await expect(dialog).toContainText("IT Support Specialist");

  await dialog.getByRole("button", { name: "When is my next interview?" }).click();
  await expect(dialog).toContainText("1200 Austin Ave, Waco");
  await expect(dialog).not.toContainText("Internal panel note");

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

