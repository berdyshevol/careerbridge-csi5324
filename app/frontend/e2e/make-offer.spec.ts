import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { ACCOUNTS, logIn } from "./accounts";
import { Cast, applyByApi, moveToInterviewByApi, postingByApi } from "./scenarios/driver";

// UC-15 Make Offer, main flow and CO-15.2: the recruiter fills the terms, checks the preview, confirms,
// sees the application at Offer, then revises the offer while it is unanswered.

function daysAway(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

test("a recruiter makes an offer at the Interview stage and then revises it", async ({ page, request }) => {
  const cast = new Cast();
  await postingByApi(request, cast, "Nurse Aide", true, true);
  const posting = cast.posting("Nurse Aide");
  const applicant = cast.person("Dana");
  await applyByApi(request, cast, applicant, posting);
  await moveToInterviewByApi(request, cast, applicant, posting);

  await logIn(page, ACCOUNTS.recruiter, "/recruiter/postings");
  await page.getByRole("link", { name: `Applicants of ${posting.title}` }).click();
  await page.getByRole("link", { name: `Open ${applicant.fullName}` }).click();
  await page.getByRole("link", { name: "Extend offer" }).click();

  // No interview round is recorded, so warning 2a holds the form back until the recruiter goes on
  await expect(page.getByText(/No interview with the outcome Passed/)).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Start date").fill(daysAway(45));
  await page.getByLabel("Amount").fill("52000");
  await page.getByLabel("Other terms").fill("Night shifts");
  const preview = page.getByRole("region", { name: "Offer preview" });
  await expect(preview).toContainText("52,000 USD per year");
  await expect(preview).toContainText("Night shifts");

  await page.getByRole("button", { name: "Send offer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send offer" }).click();
  await expect(page.getByRole("status")).toContainText(`Offer sent to ${applicant.fullName}.`);

  await page.getByRole("link", { name: `${applicant.fullName}'s application` }).click();
  await expect(page.getByRole("heading", { level: 1, name: applicant.fullName })).toBeVisible();
  const history = page.getByRole("heading", { name: "Stage history" }).locator("xpath=ancestor::section[1]");
  await expect(history.getByRole("listitem").last()).toContainText("Offer");

  // CO-15.2: the form comes back filled with the current terms
  await page.getByRole("link", { name: "Revise offer" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("52000");
  await page.getByLabel("Amount").fill("55000");
  await page.getByRole("button", { name: "Revise offer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send revised offer" }).click();
  await expect(page.getByRole("status")).toContainText(`Offer to ${applicant.fullName} revised.`);

  await page.getByRole("link", { name: `${applicant.fullName}'s application` }).click();
  await page.getByRole("link", { name: "Revise offer" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("55000");
});

// UC-15 FR-UC15.2 and FR-UC15.7, UC-07 FR-UC07.12: the offer carries a PDF letter, a revision may change only the
// letter, and the applicant downloads the letter that is current. The first real use of the multipart PUT.
function pdf(name: string, text: string) {
  return { name, mimeType: "application/pdf", buffer: Buffer.from(`%PDF-1.4\n% ${text}\n%%EOF\n`) };
}

test("a recruiter extends an offer with a letter, revises only the letter, and the applicant downloads it", async ({ page, request, browser }) => {
  const cast = new Cast();
  await postingByApi(request, cast, "Ward Clerk", true, true);
  const posting = cast.posting("Ward Clerk");
  const applicant = cast.person("Eli");
  await applyByApi(request, cast, applicant, posting);
  await moveToInterviewByApi(request, cast, applicant, posting);

  await logIn(page, ACCOUNTS.recruiter, "/recruiter/postings");
  await page.getByRole("link", { name: `Applicants of ${posting.title}` }).click();
  await page.getByRole("link", { name: `Open ${applicant.fullName}` }).click();
  await page.getByRole("link", { name: "Extend offer" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Start date").fill(daysAway(45));
  await page.getByLabel("Amount").fill("48000");
  await page.getByLabel("Choose a file").setInputFiles(pdf("Offer_v1.pdf", "first letter"));
  await expect(page.locator('[data-letter="chosen"]')).toContainText("Offer_v1.pdf");
  await page.getByRole("button", { name: "Send offer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send offer" }).click();
  await expect(page.getByRole("status")).toContainText(`Offer sent to ${applicant.fullName}.`);

  // The terms stay as they are; only the letter changes
  await page.getByRole("link", { name: `${applicant.fullName}'s application` }).click();
  await page.getByRole("link", { name: "Revise offer" }).click();
  await expect(page.locator('[data-letter="current"]')).toContainText("Offer_v1.pdf");
  await page.getByLabel("Choose a file").setInputFiles(pdf("Offer_v2.pdf", "second letter"));
  await page.getByRole("button", { name: "Revise offer" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Send revised offer" }).click();
  await expect(page.getByRole("status")).toContainText(`Offer to ${applicant.fullName} revised.`);

  await page.getByRole("link", { name: `${applicant.fullName}'s application` }).click();
  await page.getByRole("link", { name: "Revise offer" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("48000");
  await expect(page.locator('[data-letter="current"]')).toContainText("Offer_v2.pdf");

  // The applicant sees the revised letter and downloads exactly its bytes
  const applicantContext = await browser.newContext();
  const applicantPage = await applicantContext.newPage();
  await logIn(applicantPage, applicant, "/applications");
  await applicantPage.getByRole("link", { name: "View" }).first().click();
  const offer = applicantPage.getByRole("region", { name: "Offer" });
  const [download] = await Promise.all([
    applicantPage.waitForEvent("download"),
    offer.getByRole("button", { name: "Download Offer_v2.pdf" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("Offer_v2.pdf");
  expect(await readFile(await download.path(), "utf8")).toContain("second letter");
  await applicantContext.close();
});
