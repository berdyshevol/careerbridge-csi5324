import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { ACCOUNTS, logIn, registerNewApplicant } from "./accounts";

// UC-03 Update Applicant Profile, CO-03.1 to CO-03.4 (spec/use-cases.md), as Given / When / Then

test("given a logged-in applicant, when they open their profile, then it shows their own details from the backend", async ({ page }) => {
  await logIn(page, ACCOUNTS.applicant);

  await page.goto("/profile");

  await expect(page.getByRole("heading", { level: 1, name: "Profile and resume" })).toBeVisible();
  await expect(page.getByLabel("First name")).toHaveValue("Jordan");
  await expect(page.getByLabel("Last name")).toHaveValue("Lee");
  await expect(page.getByLabel("Email")).toHaveValue(ACCOUNTS.applicant.email);
  await expect(page.getByLabel("Phone")).toHaveValue("(254) 555-0142");
  // The demo applicant's resume on file; the tests that upload one register an applicant of their own
  await expect(page.getByText("Jordan_Lee_Resume.pdf", { exact: true })).toBeVisible();
  await expect(page.getByText("No resume on file.")).toHaveCount(0);
});

test("given a new applicant, when they change their phone and headline and save, then both are still there after a reload", async ({ page }, testInfo) => {
  await registerNewApplicant(page, "profile", testInfo.project.name);

  await page.getByLabel("Phone").fill("(254) 555-0199");
  await page.getByLabel("Headline").fill("Data analyst");
  await page.getByLabel("First name").fill("Patricia");
  await page.getByRole("button", { name: "Save details" }).click();
  // In the Details card beside the button, so a phone shows it without scrolling to it
  const saved = page.getByRole("form", { name: "Details" }).getByRole("status").filter({ hasText: "Profile saved." });
  await expect(saved).toBeInViewport();
  await expect(page.getByLabel("Patricia Kim, Applicant")).toBeVisible();

  await page.reload();
  await expect(page.getByLabel("Phone")).toHaveValue("(254) 555-0199");
  await expect(page.getByLabel("Headline")).toHaveValue("Data analyst");
  await expect(page.getByLabel("First name")).toHaveValue("Patricia");
});

test("given a logged-in applicant, when they save a malformed phone number, then the field says why and nothing is saved", async ({ page }) => {
  await logIn(page, ACCOUNTS.applicant);
  await page.goto("/profile");

  await page.getByLabel("Phone").fill("call me maybe");
  await page.getByRole("button", { name: "Save details" }).click();

  await expect(page.getByLabel("Phone")).toHaveAccessibleDescription("Enter a phone number like (254) 555-0142.");
  await expect(page.getByLabel("Phone")).toBeFocused();
  await expect(page.getByText("Profile saved.")).toHaveCount(0);

  await page.reload();
  await expect(page.getByLabel("Phone")).toHaveValue("(254) 555-0142");
});

test("given a new applicant, when they choose a PDF resume, then it is uploaded, its name and date are still there after a reload, and they can download it", async ({ page }, testInfo) => {
  await registerNewApplicant(page, "resume", testInfo.project.name);
  await expect(page.getByText("No resume on file.")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Download/ })).toHaveCount(0);

  const fixture = path.join(__dirname, "fixtures", "Pat_Kim_Resume.pdf");
  await page.getByLabel("Choose a file").setInputFiles(fixture);
  await expect(page.getByText("Pat_Kim_Resume.pdf", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("Pat_Kim_Resume.pdf", { exact: true })).toBeVisible();
  // The date the backend recorded, which is today
  const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  await expect(page.getByText(`Uploaded ${today}`)).toBeVisible();
  await expect(page.getByText("No resume on file.")).toHaveCount(0);
  await expect(page.getByText("Applications you already sent keep the resume they were sent with.")).toBeVisible();

  // UC-03 step 7: the file comes back as it was uploaded
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Pat_Kim_Resume.pdf" }).click();
  const saved = await download;
  expect(saved.suggestedFilename()).toBe("Pat_Kim_Resume.pdf");
  expect(readFileSync(await saved.path())).toEqual(readFileSync(fixture));
});

test("given an applicant with a resume, when they delete it, then it is gone and an application already open cannot be sent", async ({ page }, testInfo) => {
  await registerNewApplicant(page, "delete", testInfo.project.name);
  await page.getByLabel("Choose a file").setInputFiles(path.join(__dirname, "fixtures", "Pat_Kim_Resume.pdf"));
  const resume = page.getByText("Pat_Kim_Resume.pdf", { exact: true });
  await expect(resume).toBeVisible();
  const apply = await page.context().newPage();
  await apply.goto("/jobs/1/apply");
  await expect(apply.getByText("Pat_Kim_Resume.pdf")).toBeVisible();

  await page.getByRole("button", { name: "Delete Pat_Kim_Resume.pdf" }).click();
  if (testInfo.project.name === "phone") {
    // Both answers are on the screen and above the Help assistant, without the applicant scrolling to them
    const assistant = await page.getByRole("button", { name: "Help assistant" }).boundingBox();
    await expect.poll(async () => {
      const box = await page.getByRole("button", { name: "Delete resume" }).boundingBox();
      return box!.y + box!.height;
    }).toBeLessThanOrEqual(assistant!.y);
  }
  await page.getByRole("button", { name: "Go back" }).click();
  await expect(resume).toBeVisible();

  await page.getByRole("button", { name: "Delete Pat_Kim_Resume.pdf" }).click();
  await page.getByRole("button", { name: "Delete resume" }).click();
  await expect(page.getByText("Resume deleted.")).toBeInViewport({ ratio: 1 });
  await expect(page.getByText("No resume on file.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No resume on file.")).toBeVisible();

  await apply.getByRole("checkbox").check();
  await apply.getByRole("button", { name: "Submit application" }).click();
  await expect(apply.getByText("A resume is required to apply.")).toBeVisible();
  await apply.goto("/applications");
  await expect(apply.getByText("You have not applied to any job yet.")).toBeVisible();
});

test("given an applicant, when they choose a file whose name is too long, then they are told to rename it and the page does not overflow", async ({ page }, testInfo) => {
  await registerNewApplicant(page, "longname", testInfo.project.name);
  await page.getByLabel("Choose a file").setInputFiles({
    name: `${"a".repeat(252)}.pdf`,
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4"),
  });

  await expect(page.getByText("The file name is longer than 255 characters. Rename the file and upload it again.")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBe(0);
});

test("given an applicant with a resume, when they choose a text file, then it is refused and the resume stays on file", async ({ page }, testInfo) => {
  await registerNewApplicant(page, "refused", testInfo.project.name);
  await page.getByLabel("Choose a file").setInputFiles(path.join(__dirname, "fixtures", "Pat_Kim_Resume.pdf"));
  await expect(page.getByText("Pat_Kim_Resume.pdf", { exact: true })).toBeVisible();

  await page.getByLabel("Choose a file").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Pat Kim, data analyst"),
  });

  const refusal =
    "notes.txt was not uploaded. The file is not a PDF or DOCX. Choose a PDF or DOCX file of at most 5 MB. Your current resume is still on file.";
  await expect(page.getByText("notes.txt was not uploaded.")).toBeVisible();
  await expect(page.getByLabel("Choose a file")).toHaveAccessibleDescription(
    `PDF or DOCX, up to 5 MB. It replaces the one above. ${refusal}`,
  );
  await expect(page.getByText("Pat_Kim_Resume.pdf", { exact: true })).toBeVisible();

  if (testInfo.project.name === "phone") {
    // The whole message is on the screen and above the Help assistant, without the applicant scrolling to it
    const alert = page.getByRole("alert").filter({ hasText: "notes.txt was not uploaded." });
    await expect(alert).toBeInViewport({ ratio: 1 });
    const assistant = await page.getByRole("button", { name: "Help assistant" }).boundingBox();
    await expect.poll(async () => {
      const box = await alert.boundingBox();
      return box!.y + box!.height;
    }).toBeLessThanOrEqual(assistant!.y);
  }

  await page.reload();
  await expect(page.getByText("Pat_Kim_Resume.pdf", { exact: true })).toBeVisible();
});
