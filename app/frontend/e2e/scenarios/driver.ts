import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { ACCOUNTS, logIn, logOut, tokenOf } from "../accounts";

// The protocol driver of the user scenarios (spec/user-scenarios): the only place that knows the
// screens, their wording and the backend's addresses. The DSL (dsl.ts) speaks the use cases'
// language and call this; when a screen changes, only this file does.

const API = "http://localhost:8080";
const PASSWORD = "Sunrise-2026x";
const OTHER_PASSWORD = "Another-Sunrise-2026x";
const WRONG_PASSWORD = "not-the-password-1";
const RESUME_PDF = path.join(__dirname, "..", "fixtures", "Pat_Kim_Resume.pdf");
const RESUME_NAME = path.basename(RESUME_PDF);

const ORGANIZATION = { id: 1, name: "Brazos Analytics" };
// The demo recruiters joined this one first, so it is the one they act for (DemoUsers)
const RECRUITERS_ORGANIZATION = { id: 2, name: "Waco Health Partners" };
const POSTING_DETAILS = { location: "Hybrid", employmentType: "Contract", numberOfOpenings: 2 };

export type Person = { firstName: string; lastName: string; fullName: string; email: string; password: string };
export type Organization = { name: string; website: string; domain: string };
export type Posting = { title: string; id: number; description: string; requirements: string; organization?: string };

const person = (firstName: string, lastName: string, email: string, password: string): Person => ({
  firstName,
  lastName,
  fullName: `${firstName} ${lastName}`,
  email,
  password,
});

const fromAccount = (account: { name: string; email: string; password: string }) => {
  const [firstName, lastName] = account.name.split(" ");
  return person(firstName, lastName, account.email, account.password);
};

export const ADMINISTRATOR = fromAccount(ACCOUNTS.administrator);

// One per scenario. Every alias gets this run's suffix, so a scenario never meets the data of another
// scenario or run; the demo recruiter and administrator are the only shared accounts.
export class Cast {
  private readonly run = `${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
  private readonly people = new Map<string, Person>();
  private readonly postings = new Map<string, Posting>();
  private readonly tokens = new Map<string, Promise<{ Authorization: string }>>();
  readonly stranger = person("Nobody", "Known", `nobody.${this.run}@example.com`, WRONG_PASSWORD);
  lastKeyword = "";
  lastNotes = "";

  person(alias: string): Person {
    if (!this.people.has(alias)) {
      this.people.set(alias, person(alias, "Tester", `${alias.toLowerCase()}.${this.run}@example.com`, PASSWORD));
    }
    return this.people.get(alias)!;
  }

  // The demo recruiter, so a scenario need not take a recruiter of its own through UC-08 and UC-10
  castAsDemoRecruiter(alias: string, account = ACCOUNTS.recruiter) {
    this.people.set(alias, fromAccount(account));
  }

  addPosting(alias: string, id: number): Posting {
    const posting = {
      title: `${alias} ${this.run}`,
      id,
      description: `What the ${alias} does all day.`,
      requirements: `What a ${alias} needs to know.`,
    };
    this.postings.set(alias, posting);
    return posting;
  }

  // For a step that does not name the posting: the scenario has just the one
  onlyPosting(): Posting {
    expect(this.postings.size, "the scenario has more than one posting").toBe(1);
    return [...this.postings.values()][0];
  }

  posting(alias: string): Posting {
    const posting = this.postings.get(alias);
    if (!posting) {
      throw new Error(`No posting "${alias}" was set up in a Given step`);
    }
    return posting;
  }

  postingTitle(alias: string) {
    return `${alias} ${this.run}`;
  }

  // An organization of this run: its name and a website of its own
  organization(alias: string): Organization {
    const slug = alias.toLowerCase().replace(/[^a-z0-9]+/g, "");
    return { name: `${alias} ${this.run}`, website: `${slug}${this.run}.example`, domain: `${slug}${this.run}.example` };
  }

  // Another name for the same website: a duplicate the administrator finds only by its domain (UC-10 5c)
  organizationAtWebsiteOf(alias: string, other: string): Organization {
    const { website, domain } = this.organization(other);
    return { ...this.organization(alias), website, domain };
  }

  // A recruiter's work email, at the organization's domain or another one
  withWorkEmail(alias: string, domain: string): Person {
    const recruiter = { ...this.person(alias), email: `${alias.toLowerCase()}.${this.run}@${domain}` };
    this.people.set(alias, recruiter);
    return recruiter;
  }

  token(request: APIRequestContext, account: { email: string; password: string }) {
    if (!this.tokens.has(account.email)) {
      this.tokens.set(account.email, tokenOf(request, account));
    }
    return this.tokens.get(account.email)!;
  }
}

// Backend: setting up the Given and reading what the system kept

export async function registerByApi(request: APIRequestContext, applicant: Person) {
  const answer = await request.post(`${API}/api/applicants`, {
    data: { fullName: applicant.fullName, email: applicant.email, password: applicant.password },
  });
  expect(answer.ok(), await answer.text()).toBeTruthy();
}

export async function logInAccepted(request: APIRequestContext, email: string, password: string) {
  return (await request.post(`${API}/api/auth/login`, { data: { email, password } })).ok();
}

export async function hasOnlyItsOwnPassword(request: APIRequestContext, applicant: Person) {
  return (
    (await logInAccepted(request, applicant.email, applicant.password)) &&
    !(await logInAccepted(request, applicant.email, OTHER_PASSWORD))
  );
}

export async function failLogIns(request: APIRequestContext, applicant: Person, times: number) {
  for (let attempt = 0; attempt < times; attempt++) {
    expect(await logInAccepted(request, applicant.email, WRONG_PASSWORD)).toBeFalsy();
  }
}

export async function profileOf(request: APIRequestContext, cast: Cast, applicant: Person) {
  const answer = await request.get(`${API}/api/applicant/profile`, { headers: await cast.token(request, applicant) });
  expect(answer.ok()).toBeTruthy();
  return answer.json();
}

export async function setPhoneByApi(request: APIRequestContext, cast: Cast, applicant: Person, phone: string) {
  const answer = await request.put(`${API}/api/applicant/profile`, {
    headers: await cast.token(request, applicant),
    data: { firstName: applicant.firstName, lastName: applicant.lastName, phone },
  });
  expect(answer.ok(), await answer.text()).toBeTruthy();
}

// The demo recruiter submits a posting; the administrator approves it when it is to be open
export async function postingByApi(
  request: APIRequestContext,
  cast: Cast,
  alias: string,
  open: boolean,
  ofTheRecruitersOrganization = false,
) {
  const recruiter = await cast.token(request, ACCOUNTS.recruiter);
  const deadline = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const created = await request.post(`${API}/api/postings`, {
    headers: recruiter,
    data: {
      organizationId: (ofTheRecruitersOrganization ? RECRUITERS_ORGANIZATION : ORGANIZATION).id,
      title: cast.postingTitle(alias),
      description: `What the ${alias} does all day.`,
      jobRequirements: `What a ${alias} needs to know.`,
      ...POSTING_DETAILS,
      applicationDeadline: deadline,
    },
  });
  expect(created.ok(), await created.text()).toBeTruthy();
  const posting = cast.addPosting(alias, (await created.json()).jobPostId);
  posting.organization = (ofTheRecruitersOrganization ? RECRUITERS_ORGANIZATION : ORGANIZATION).name;
  expect((await request.post(`${API}/api/postings/${posting.id}/submit`, { headers: recruiter })).ok()).toBeTruthy();
  if (open) {
    const administrator = await cast.token(request, ACCOUNTS.administrator);
    expect(
      (await request.post(`${API}/api/admin/postings/${posting.id}/approve`, { headers: administrator })).ok(),
    ).toBeTruthy();
  }
}

export async function applyByApi(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  await registerWithResumeByApi(request, cast, applicant);
  await applyAgainByApi(request, cast, applicant, posting);
}

// An applicant who already applied somewhere applies again; the account and resume exist
export async function applyAgainByApi(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const applied = await applicationAnswer(request, cast, applicant, posting);
  expect(applied.ok(), await applied.text()).toBeTruthy();
}

export async function isWaitingForApproval(request: APIRequestContext, cast: Cast, posting: Posting) {
  const pending: { jobPostId: number }[] = await (
    await request.get(`${API}/api/admin/postings/pending`, { headers: await cast.token(request, ACCOUNTS.administrator) })
  ).json();
  return pending.some((each) => each.jobPostId === posting.id);
}

export async function openPostingsMatching(request: APIRequestContext, keyword: string) {
  return (await request.get(`${API}/api/postings?keyword=${encodeURIComponent(keyword)}`)).json();
}

// Screens: what a person sees and does

const accountMenu = (page: Page) => page.getByRole("button", { name: /^Account menu for / });
const refusal = (page: Page) => page.getByRole("main").getByRole("alert");
const navigation = (page: Page) => page.getByRole("navigation", { name: "Navigation" });
const keywords = (page: Page) => page.getByRole("main").getByRole("searchbox", { name: "Keywords" });

export async function arriveAsVisitor(page: Page) {
  await page.goto("/");
  await expectNobodyLoggedIn(page);
}

export async function expectNobodyLoggedIn(page: Page) {
  await expect(accountMenu(page)).toHaveCount(0);
}

async function fillRegistration(page: Page, fullName: string, email: string, password: string) {
  await page.goto("/register");
  await page.getByLabel("Full name").fill(fullName);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
}

export async function registerOnScreen(page: Page, applicant: Person) {
  await fillRegistration(page, applicant.fullName, applicant.email, applicant.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function registerWithOneWordNameAndWeakPassword(page: Page, applicant: Person) {
  await fillRegistration(page, applicant.firstName, applicant.email, "short");
  await page.getByRole("button", { name: "Create account" }).click();
}

// UC-02 extensions 2a and 2c, step 2: the email stays in the form, the refused fields are fixed
export async function correctRegistration(page: Page, applicant: Person) {
  await page.getByLabel("Full name").fill(applicant.fullName);
  await page.getByLabel("Password").fill(applicant.password);
  await page.getByRole("button", { name: "Create account" }).click();
}

export async function registerWithTheEmailOf(page: Page, applicant: Person) {
  await fillRegistration(page, "Other Person", applicant.email, OTHER_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

// UC-02 extension 1a: the applicant form is filled in, then left for recruiter registration
export async function fillRegistrationThenChooseRecruiter(page: Page, applicant: Person) {
  await fillRegistration(page, applicant.fullName, applicant.email, applicant.password);
  await page.getByRole("link", { name: "Register your organization" }).click();
}

export async function expectOnRecruiterRegistration(page: Page) {
  await expect(page).toHaveURL(/\/recruiter\/register$/);
}

export async function expectInvitedToAddResume(page: Page) {
  await expect(page).toHaveURL(/\/profile$/);
  await expect(page.getByText("No resume on file.")).toBeVisible();
}

export async function expectRegistrationRefused(page: Page, reason: "last name" | "password policy" | "email taken") {
  if (reason === "last name") {
    await expect(page.getByText("Enter your first and last name.")).toBeVisible();
  } else if (reason === "password policy") {
    const policy = "The password needs at least 10 characters, including a letter and a number.";
    await expect(page.getByLabel("Password")).toHaveAccessibleDescription(
      page.url().includes("/recruiter/register") ? new RegExp(`${policy.replace(/\./g, "\\.")}$`) : policy,
    );
  } else if (page.url().includes("/recruiter/register")) {
    await expect(page.getByRole("main").getByRole("alert")).toContainText("An account already exists for this email.");
  } else {
    await expect(page.getByLabel("Email")).toHaveAccessibleDescription(
      "An account already exists for this email. Log in instead",
    );
  }
  await expect(page).toHaveURL(/\/register/);
  await expectNobodyLoggedIn(page);
}

export async function expectOfferedToLogInInstead(page: Page) {
  await expect(page.getByRole("main").getByRole("link", { name: /^Log in( instead)?$/ })).toBeVisible();
}

export async function logInOnScreen(page: Page, account: Person) {
  await logIn(page, account);
}

// Leaves the form as the system answered, without waiting for a session
export async function tryToLogIn(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

export async function tryWrongPassword(page: Page, account: Person) {
  await tryToLogIn(page, account.email, WRONG_PASSWORD);
}

export async function logOutOnScreen(page: Page) {
  await logOut(page);
  await expectNobodyLoggedIn(page);
}

export async function expectLoggedInAs(page: Page, account: Person, role: "Applicant" | "Recruiter" | "Administrator") {
  await expect(page.getByLabel(`${account.fullName}, ${role}`)).toBeVisible();
}

export async function expectLogInRefused(page: Page, reason: "credentials" | "locked") {
  await expect(refusal(page)).toHaveText(
    reason === "credentials"
      ? "The email or password is not right. Check both and try again."
      : "This account is locked. Five failed log-ins within 15 minutes lock it for 15 minutes.",
  );
  await expectNobodyLoggedIn(page);
}

export async function openApprovalQueue(page: Page) {
  await page.goto("/admin/postings");
}

export async function expectApprovalQueue(page: Page) {
  await openApprovalQueue(page);
  await expect(page.getByRole("heading", { name: "Pending review" })).toBeVisible();
}

export async function expectOnlyAdministratorNotice(page: Page) {
  await expect(page.getByText(/Only an administrator reviews postings/)).toBeVisible();
}

export async function expectPostingNotShown(page: Page, posting: Posting) {
  await expect(page.getByText(posting.title)).toHaveCount(0);
}

const APPLICANT_ENTRIES = ["Home", "Find jobs", "Applications", "Profile"];

export async function expectApplicantNavigation(page: Page) {
  await expect(navigation(page).getByRole("link")).toHaveText(APPLICANT_ENTRIES);
}

// Home is every role's; the rest is the applicant's own
export async function expectNoApplicantNavigation(page: Page) {
  await expect(navigation(page)).toBeVisible();
  for (const entry of APPLICANT_ENTRIES.slice(1)) {
    await expect(navigation(page).getByRole("link", { name: entry, exact: true })).toHaveCount(0);
  }
}

export async function expectCanCreatePosting(page: Page) {
  await page.goto("/recruiter/postings/new");
  await expect(page.getByRole("heading", { level: 1, name: "Create job posting" })).toBeVisible();
}

export async function expectCreatingPostingAsksToLogIn(page: Page) {
  await page.goto("/recruiter/postings/new");
  await expect(page.getByText("Log in as a recruiter to create a job posting.")).toBeVisible();
}

export async function openProfile(page: Page) {
  await page.goto("/profile");
}

export async function expectProfileOf(page: Page, applicant: Person) {
  await expect(page.getByLabel("First name")).toHaveValue(applicant.firstName);
  await expect(page.getByLabel("Last name")).toHaveValue(applicant.lastName);
  await expect(page.getByLabel("Email")).toHaveValue(applicant.email);
}

export async function expectNoResume(page: Page) {
  await expect(page.getByText("No resume on file.")).toBeVisible();
}

async function changeProfile(page: Page, label: string, value: string) {
  await openProfile(page);
  await page.getByLabel(label).fill(value);
  await page.getByRole("button", { name: "Save details" }).click();
}

export async function changeHeadline(page: Page, headline: string) {
  await changeProfile(page, "Headline", headline);
}

export async function changePhone(page: Page, phone: string) {
  await changeProfile(page, "Phone", phone);
}

export async function expectProfileSaved(page: Page) {
  await expect(page.getByRole("form", { name: "Details" }).getByRole("status")).toContainText("Profile saved.");
}

export async function expectPhoneRefused(page: Page) {
  await expect(page.getByText("Enter a phone number like (254) 555-0142.")).toBeVisible();
}

export async function uploadPdfResume(page: Page) {
  await openProfile(page);
  await page.getByLabel("Choose a file").setInputFiles(RESUME_PDF);
  await expectResumeOnFile(page);
}

export const DOCX_RESUME_NAME = "Pat_Kim_Resume.docx";

export async function deleteResume(page: Page) {
  await openProfile(page);
  await page.getByRole("button", { name: `Delete ${RESUME_NAME}` }).click();
  await page.getByRole("button", { name: "Delete resume" }).click();
  await expect(page.getByText("Resume deleted.")).toBeVisible();
  // From the backend, not from what the screen kept
  await openProfile(page);
}

async function chooseFile(page: Page, name: string, mimeType: string, content: string) {
  await openProfile(page);
  await page.getByLabel("Choose a file").setInputFiles({ name, mimeType, buffer: Buffer.from(content) });
}

export async function uploadDocxResume(page: Page) {
  await chooseFile(page, DOCX_RESUME_NAME, "application/octet-stream", "PK\u0003\u0004 a resume");
}

export async function expectDocxResumeOnFile(page: Page) {
  await expect(page.getByText(DOCX_RESUME_NAME, { exact: true })).toBeVisible();
  await expect(page.getByText(RESUME_NAME, { exact: true })).toBeHidden();
}

export async function uploadPlainTextResume(page: Page) {
  await chooseFile(page, "notes.txt", "text/plain", "Not a resume.");
}

export async function expectResumeOnFile(page: Page, uploadedToday = false) {
  await expect(page.getByText(RESUME_NAME, { exact: true })).toBeVisible();
  if (uploadedToday) {
    const today = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
    await expect(page.getByText(`Uploaded ${today}`)).toBeVisible();
  }
}

export async function expectPlainTextResumeRefused(page: Page) {
  await expect(refusal(page)).toContainText("notes.txt was not uploaded.");
  await expect(refusal(page)).toContainText("Choose a PDF or DOCX file of at most 5 MB.");
}

export async function search(page: Page, keyword: string) {
  await page.goto("/jobs");
  await keywords(page).fill(keyword);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(new RegExp(`keyword=${encodeURIComponent(keyword)}`));
}

export async function expectReturnedWithSummary(page: Page, posting: Posting) {
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: posting.title }) });
  await expect(card).toContainText(
    `${ORGANIZATION.name} · ${POSTING_DETAILS.location} · ${POSTING_DETAILS.employmentType}`,
  );
}

export async function expectNotReturned(page: Page, posting: Posting) {
  await expect(page.getByRole("link", { name: posting.title })).toHaveCount(0);
}

export async function expectNoMatch(page: Page) {
  await expect(page.getByText("No matching postings.")).toBeVisible();
}

export async function expectKeywordKept(page: Page, keyword: string) {
  await expect(keywords(page)).toHaveValue(keyword);
}

export async function openPosting(page: Page, posting: Posting) {
  await page.goto(`/jobs/${posting.id}`);
}

export async function expectPostingDetails(page: Page, posting: Posting) {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: posting.title })).toBeVisible();
  for (const detail of [
    ORGANIZATION.name,
    POSTING_DETAILS.location,
    POSTING_DETAILS.employmentType,
    `${POSTING_DETAILS.numberOfOpenings} openings`,
    posting.description,
    posting.requirements,
  ]) {
    await expect(main.getByText(detail).first()).toBeVisible();
  }
}

// Minimum scope Administrator 2: the users and their roles

const userRow = (page: Page, person: Person) =>
  page.getByRole("region", { name: "Users" }).getByRole("listitem").filter({ hasText: person.email });

export async function openUsers(page: Page) {
  await page.goto("/admin/users");
}

export async function expectListedAs(page: Page, person: Person, role: "Applicant" | "Recruiter" | "Administrator") {
  await expect(userRow(page, person)).toContainText(person.fullName);
  await expect(userRow(page, person)).toContainText(role);
}

export async function expectUsersRefused(page: Page) {
  await expect(page.getByText(/Only an administrator sees the list of users/)).toBeVisible();
  await expect(page.getByRole("region", { name: "Users" })).toHaveCount(0);
}

// UC-11 Create Job Posting and UC-12 Approve Job Posting

const daysAway = (days: number) => new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
const thirtyDaysAway = () => daysAway(30);
// The form's labels may carry a required mark, and the title is "Job title" on the first version of the form
const titleField = (page: Page) => page.getByLabel(/^(Job title|Title)\b/);
const savedPosting = (page: Page) => page.getByRole("main").getByRole("status");
const pendingPosting = (page: Page, posting: Posting) => page.getByRole("article").filter({ hasText: posting.title });

async function fillPosting(page: Page, title: string, deadline: string) {
  await page.goto("/recruiter/postings/new");
  await titleField(page).fill(title);
  await page.getByLabel(/^Application deadline/).fill(deadline);
}

// Saves the posting as a draft and keeps its id, shown in the confirmation as "Posting #<id>"
export async function saveDraftOnScreen(page: Page, cast: Cast, alias: string, deadline = thirtyDaysAway()) {
  await fillPosting(page, cast.postingTitle(alias), deadline);
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(savedPosting(page)).toContainText("Job posting saved successfully!");
  const id = Number((await savedPosting(page).textContent())?.match(/Posting #(\d+)/)?.[1]);
  expect(id).toBeGreaterThan(0);
  cast.addPosting(alias, id);
}

export async function saveDraftMoreThan90DaysAway(page: Page, cast: Cast, alias: string) {
  await saveDraftOnScreen(page, cast, alias, daysAway(100));
}

export async function submitForApprovalOnScreen(page: Page) {
  await page.getByRole("button", { name: "Submit for approval" }).click();
}

export async function expectSubmittedForApproval(page: Page) {
  await expect(savedPosting(page)).toContainText("Submitted for administrator review!");
}

export async function expectSavedAsDraft(page: Page) {
  await expect(savedPosting(page)).toContainText("(DRAFT)");
}

// A title of spaces passes the browser's check, so the refusal is the backend's
export async function saveWithoutTitle(page: Page) {
  await fillPosting(page, "   ", thirtyDaysAway());
  await page.getByRole("button", { name: "Save draft" }).click();
}

export async function expectTitleRefused(page: Page) {
  await expect(page.getByText("Job title is required")).toBeVisible();
}

export async function expectNothingSaved(page: Page) {
  await expect(page.getByText("Job posting saved successfully!")).toHaveCount(0);
}

export async function expectDeadlineRefused(page: Page) {
  await expect(page.getByText("The application deadline must be between 1 and 90 days away")).toBeVisible();
}

export async function isOnJobBoard(request: APIRequestContext, posting: Posting) {
  const open: { jobPostId: number }[] = await openPostingsMatching(request, posting.title);
  return open.some((each) => each.jobPostId === posting.id);
}

export async function submitAgainByApi(request: APIRequestContext, cast: Cast, posting: Posting) {
  return (
    await request.post(`${API}/api/postings/${posting.id}/submit`, { headers: await cast.token(request, ACCOUNTS.recruiter) })
  ).status();
}

export async function approveOnScreen(page: Page, posting: Posting) {
  await openApprovalQueue(page);
  await pendingPosting(page, posting).getByRole("button", { name: "Approve & publish" }).click();
}

export async function returnOnScreen(page: Page, posting: Posting, comment: string) {
  await openApprovalQueue(page);
  await pendingPosting(page, posting).getByLabel("Administrator review comment").fill(comment);
  await pendingPosting(page, posting).getByRole("button", { name: "Return for corrections" }).click();
}

// Rejecting asks the browser to confirm, since it cannot be undone
export async function rejectOnScreen(page: Page, posting: Posting, reason: string) {
  await openApprovalQueue(page);
  await pendingPosting(page, posting).getByLabel("Administrator review comment").fill(reason);
  page.once("dialog", (dialog) => dialog.accept());
  await pendingPosting(page, posting).getByRole("button", { name: "Reject" }).click();
}

export async function expectDecision(page: Page, posting: Posting, decision: "published" | "returned" | "rejected", comment = "") {
  const told = {
    published: `Posting #${posting.id} is approved and published.`,
    returned: `Posting #${posting.id} is returned to the recruiters: ${comment}`,
    rejected: `Posting #${posting.id} is rejected.`,
  }[decision];
  await expect(page.getByRole("main").getByRole("status")).toHaveText(told);
}

// UC-11 extension 6a and UC-13 extension *a, from the recruiter's postings list

const myPosting = (page: Page, posting: Posting) => page.getByRole("listitem").filter({ hasText: posting.title });

export async function returnByApi(request: APIRequestContext, cast: Cast, posting: Posting, comment: string) {
  const answer = await request.post(`${API}/api/admin/postings/${posting.id}/return`, {
    headers: await cast.token(request, ACCOUNTS.administrator),
    data: { comment },
  });
  expect(answer.ok(), await answer.text()).toBeTruthy();
}

export async function openForRevision(page: Page, posting: Posting) {
  await page.goto("/recruiter/postings");
  await myPosting(page, posting).getByRole("link", { name: "Revise" }).click();
}

export async function expectAdministratorsComment(page: Page, comment: string) {
  await expect(page.getByRole("status", { name: "Administrator's comments" })).toContainText(comment);
}

export async function addSalaryAndSubmit(page: Page, salaryRange: string) {
  await page.getByLabel("Salary range, optional").fill(salaryRange);
  await page.getByRole("button", { name: "Submit for approval" }).click();
  await expect(page.getByText(/Submitted for approval/)).toBeVisible();
}

export async function closeOnScreen(page: Page, posting: Posting) {
  await page.goto("/recruiter/postings");
  await myPosting(page, posting).getByRole("button", { name: "Close" }).click();
  await page.getByRole("dialog", { name: `Close ${posting.title}?` }).getByRole("button", { name: "Close posting, final" }).click();
}

export async function expectClosedByRecruiter(page: Page, posting: Posting) {
  await expect(myPosting(page, posting).getByText("Closed · by recruiter")).toBeVisible();
}

// UC-14 Screen Applications

export async function openRecruiterPostings(page: Page) {
  await navigation(page).getByRole("link", { name: "Postings" }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Postings" })).toBeVisible();
}

export async function expectApplicationsAtStage(page: Page, posting: Posting, count: number, stage: string) {
  // The count line reads "2 Applied, 1 Screening"
  const row = page.getByRole("listitem").filter({ hasText: posting.title });
  await expect(row.getByText(new RegExp(`(^|, )${count} ${stage}(,|$)`))).toBeVisible();
}

const POSTING_STATUS_LABELS = { "waiting for approval": "Pending approval" };

export async function expectPostingStatus(page: Page, posting: Posting, status: keyof typeof POSTING_STATUS_LABELS) {
  const row = page.getByRole("listitem").filter({ hasText: posting.title });
  await expect(row.getByText(POSTING_STATUS_LABELS[status], { exact: true })).toBeVisible();
}

export async function openApplicantsOf(page: Page, posting: Posting) {
  await openRecruiterPostings(page);
  await page.getByRole("link", { name: `Applicants of ${posting.title}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: posting.title })).toBeVisible();
}

export async function openApplicationOf(page: Page, applicant: Person, posting: Posting) {
  await openApplicantsOf(page, posting);
  await page.getByRole("link", { name: `Open ${applicant.fullName}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: applicant.fullName })).toBeVisible();
}

export async function expectResumeCopy(page: Page) {
  await expect(page.getByRole("heading", { name: "Resume sent with this application" })).toBeVisible();
  await expect(page.getByText(RESUME_NAME).first()).toBeVisible();
}

export async function expectProfileDetails(page: Page, applicant: Person) {
  const profile = page.getByRole("heading", { name: "Profile" }).locator("xpath=ancestor::section[1]");
  await expect(profile.getByText(applicant.email)).toBeVisible();
}

const stageHistory = (page: Page) => page.getByRole("heading", { name: "Stage history" }).locator("xpath=ancestor::section[1]");

export async function expectApplicationAt(page: Page, stage: string) {
  const history = stageHistory(page);
  await expect(history.getByRole("listitem").last()).toContainText(stage);
}

// The other application is of the same applicant to a posting of another organization (BR-15)
export async function expectNothingAboutPosting(page: Page, posting: Posting) {
  await expect(page.getByRole("main").getByText(posting.title)).toHaveCount(0);
}

export async function expectNoApplications(page: Page) {
  await expect(page.getByText("No applications.")).toBeVisible();
}

async function applicationsOf(request: APIRequestContext, cast: Cast, applicant: Person) {
  const answer = await request.get(`${API}/api/applicant/applications`, { headers: await cast.token(request, applicant) });
  expect(answer.ok(), await answer.text()).toBeTruthy();
  const { applications }: { applications: { applicationId: number; postingId: number; applicationStatus: string }[] } =
    await answer.json();
  return applications;
}

async function applicationIdOf(request: APIRequestContext, cast: Cast, applicant: Person, posting?: Posting) {
  const applications = await applicationsOf(request, cast, applicant);
  const application = posting ? applications.find((candidate) => candidate.postingId === posting.id) : applications[0];
  expect(application, `${applicant.fullName} has no application to ${posting?.title ?? "any posting"}`).toBeDefined();
  return application!.applicationId;
}

// Someone else's application is not listed anywhere the asker can reach, so it is asked for by its address
export async function openApplicationByAddress(
  page: Page,
  request: APIRequestContext,
  cast: Cast,
  asker: Person,
  applicant: Person,
  posting: Posting,
) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  await page.goto(asker.email === ACCOUNTS.recruiter.email ? `/recruiter/applications/${id}` : `/applications/${id}`);
}

export async function expectApplicationNotFound(page: Page, asker: Person) {
  const answer =
    asker.email === ACCOUNTS.recruiter.email ? "There is no application at this address." : "This application could not be found.";
  await expect(page.getByText(answer)).toBeVisible();
}

export async function expectNothingAboutPerson(page: Page, person: Person) {
  await expect(page.getByText(person.fullName)).toHaveCount(0);
  await expect(page.getByText(person.email)).toHaveCount(0);
}

export async function moveToInterviewByApi(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const headers = await cast.token(request, ACCOUNTS.recruiter);
  for (const fromStage of ["APPLIED", "SCREENING"]) {
    const moved = await request.post(`${API}/api/recruiter/applications/${id}/advance`, { headers, data: { fromStage } });
    expect(moved.ok()).toBeTruthy();
  }
}

export async function moveOnScreen(page: Page, stage: string, note: string) {
  await page.getByRole("button", { name: `Move to ${stage}` }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Internal note/).fill(note);
  await dialog.getByRole("button", { name: `Move to ${stage}` }).click();
  await expect(dialog).toHaveCount(0);
}

export async function expectNoteOnLastStageChange(page: Page, note: string) {
  const history = stageHistory(page);
  await expect(history.getByRole("listitem").last()).toContainText(`${ACCOUNTS.recruiter.name}`);
  await expect(history.getByRole("listitem").last()).toContainText(`Note: “${note}”`);
}

// The applicant's own view carries the stage, never the recruiter's internal note (NFR-UC14.2, NFR-UC14.3)
export async function expectApplicantSeesStageNotNote(
  request: APIRequestContext,
  cast: Cast,
  applicant: Person,
  stage: string,
  note: string,
) {
  const id = await applicationIdOf(request, cast, applicant);
  const answer = await request.get(`${API}/api/applicant/applications/${id}`, { headers: await cast.token(request, applicant) });
  const body = await answer.text();
  expect(body).toContain(stage.toUpperCase());
  expect(body).not.toContain(note);
}

export async function expectNoMoveOffered(page: Page) {
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Move to/ })).toHaveCount(0);
}

// UC-14 extension 5a: rejecting an application, and extension 6a: a colleague moved it first

export async function colleagueMovesToScreeningByApi(request: APIRequestContext, cast: Cast, colleague: Person, applicant: Person, posting: Posting) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const moved = await request.post(`${API}/api/recruiter/applications/${id}/advance`, {
    headers: await cast.token(request, colleague),
    data: { fromStage: "APPLIED" },
  });
  expect(moved.ok(), await moved.text()).toBeTruthy();
}

export async function rejectApplicationOnScreen(page: Page, reason: string, comment = "") {
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /^Reject .*application\?$/ });
  await dialog.getByLabel("Reason").selectOption(reason);
  if (comment) {
    await dialog.getByLabel(/Comment for the applicant/).fill(comment);
  }
  await dialog.getByRole("button", { name: "Reject application" }).click();
  await expect(dialog).toHaveCount(0);
}

export async function expectRejectedOnScreen(page: Page) {
  const history = stageHistory(page);
  await expect(history.getByRole("listitem").last()).toContainText("Rejected");
  await expect(page.getByRole("button", { name: /^(Reject|Move to)/ })).toHaveCount(0);
}

export async function expectStillAtAndNotRejected(page: Page, stage: string) {
  await expect(page.getByRole("main").getByRole("alert")).toContainText(`It is at ${stage}.`);
  await expectApplicationAt(page, stage);
  const history = stageHistory(page);
  await expect(history.getByText("Rejected")).toHaveCount(0);
}

// The applicant's own view carries the rejection date, stage and reason; the comment goes in the notice only
export async function expectApplicantSeesRejection(
  request: APIRequestContext,
  cast: Cast,
  applicant: Person,
  posting: Posting,
  stage: string,
  reason: string,
) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const answer = await request.get(`${API}/api/applicant/applications/${id}`, { headers: await cast.token(request, applicant) });
  const body = await answer.json();
  expect(body.applicationStatus).toBe("REJECTED");
  expect(body.rejectedAtStage).toBe(stage.toUpperCase());
  expect(body.rejectionReason).toBe(reason);
  expect(body.rejectionDate).toBeTruthy();
}

// UC-14 extension 5d: moving several applications together

export async function moveSeveralOnScreen(page: Page, applicants: Person[], stage: string) {
  for (const applicant of applicants) {
    await page.getByRole("checkbox", { name: `Choose ${applicant.fullName}` }).check();
  }
  await page.getByRole("button", { name: `Move ${applicants.length} to ${stage}` }).click();
}

export async function expectCouldNotMove(page: Page, applicant: Person) {
  await expect(page.getByRole("status").filter({ hasText: "Could not move:" })).toContainText(applicant.fullName);
}

export async function expectApplicantSeesStage(request: APIRequestContext, cast: Cast, applicant: Person, stage: string) {
  const [application] = await applicationsOf(request, cast, applicant);
  expect(application.applicationStatus).toBe(stage.toUpperCase());
}

// UC-14 extension 5c: recording an interview and its outcome

export async function recordInterviewOnScreen(page: Page, format: string, location: string) {
  await page.getByRole("button", { name: "Record interview", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /^Record interview, round/ });
  await dialog.getByLabel("Date and time").fill("2030-03-04T10:30");
  await dialog.getByLabel("Format").fill(format);
  await dialog.getByLabel("Location or meeting link").fill(location);
  await dialog.getByRole("button", { name: "Record interview" }).click();
  await expect(dialog).toHaveCount(0);
}

export async function recordOutcomeOnScreen(page: Page, outcome: string, notes: string) {
  await page.getByRole("button", { name: "Record outcome", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: /^Record the outcome of round/ });
  await dialog.getByLabel("Outcome").selectOption({ label: outcome });
  await dialog.getByLabel(/^Notes/).fill(notes);
  await dialog.getByRole("button", { name: "Record outcome" }).click();
  await expect(dialog).toHaveCount(0);
}

export async function expectRoundWithOutcome(page: Page, outcome: string) {
  const round = page.getByRole("heading", { name: "Interview, round 1" }).locator("xpath=ancestor::section[1]");
  await expect(round.getByText("Outcome")).toBeVisible();
  await expect(round).toContainText(outcome);
}

// Rounds are recorded over the API when the scenario is about what follows them
export async function recordInterviewsByApi(page: Page, request: APIRequestContext, cast: Cast, recruiter: Person, rounds: number) {
  const id = page.url().match(/\/recruiter\/applications\/(\d+)/)?.[1];
  expect(id, "the recruiter has not taken up an application").toBeDefined();
  const headers = await cast.token(request, recruiter);
  for (let round = 1; round <= rounds; round++) {
    const recorded = await request.post(`${API}/api/recruiter/applications/${id}/interviews`, {
      headers,
      data: { scheduledTime: `2030-03-0${round}T10:30:00`, format: "Video call", location: `meet.example.com/round-${round}`, interviewers: null },
    });
    expect(recorded.ok(), await recorded.text()).toBeTruthy();
  }
}

export async function expectNoInterviewOffered(page: Page) {
  await page.reload();
  await expect(page.getByRole("heading", { name: "Interview, round 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Record interview", exact: true })).toHaveCount(0);
}

async function applicantInterviews(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const answer = await request.get(`${API}/api/applicant/applications/${id}`, { headers: await cast.token(request, applicant) });
  return answer.json();
}

export async function expectApplicantSeesInterview(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting, format: string, location: string) {
  const body = await applicantInterviews(request, cast, applicant, posting);
  expect(body.interviews).toHaveLength(1);
  expect(body.interviews[0]).toMatchObject({ format, location });
}

// NFR-UC14.3: the outcome and the notes never reach the applicant
export async function expectApplicantSeesNoOutcome(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const body = await applicantInterviews(request, cast, applicant, posting);
  expect(body.interviews[0]).not.toHaveProperty("outcome");
  expect(body.interviews[0]).not.toHaveProperty("notes");
  expect(cast.lastNotes).not.toBe("");
  expect(JSON.stringify(body)).not.toContain(cast.lastNotes);
}

// UC-04 Apply for Job

const APPLICATION_LIMIT = 5;

export async function registerWithResumeByApi(request: APIRequestContext, cast: Cast, applicant: Person) {
  await registerByApi(request, applicant);
  const resume = await request.post(`${API}/api/applicant/resume`, {
    headers: await cast.token(request, applicant),
    multipart: { file: { name: RESUME_NAME, mimeType: "application/pdf", buffer: readFileSync(RESUME_PDF) } },
  });
  expect(resume.ok(), await resume.text()).toBeTruthy();
}

// Each application goes to a posting of its own, which this scenario creates
const opening = (n: number) => `Opening ${n}`;

export async function activeApplicationsByApi(request: APIRequestContext, cast: Cast, applicant: Person, count: number) {
  for (let n = 1; n <= count; n++) {
    await postingByApi(request, cast, opening(n), true);
    await applyAgainByApi(request, cast, applicant, cast.posting(opening(n)));
  }
}

export async function closeByApi(request: APIRequestContext, cast: Cast, posting: Posting) {
  const closed = await request.post(`${API}/api/postings/${posting.id}/close`, {
    headers: await cast.token(request, ACCOUNTS.recruiter),
  });
  expect(closed.ok(), await closed.text()).toBeTruthy();
}

// The backend's own answer to an application, whatever the screens offer
export async function applicationAnswer(request: APIRequestContext, cast: Cast, person: Person, posting: Posting) {
  return request.post(`${API}/api/postings/${posting.id}/application`, { headers: await cast.token(request, person) });
}

// What the backend says before the form opens; null when nothing stands in the way
export async function applicationRefusalOf(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const answer = await request.get(`${API}/api/postings/${posting.id}/application`, {
    headers: await cast.token(request, applicant),
  });
  expect(answer.ok(), await answer.text()).toBeTruthy();
  return (await answer.json()).refusal ?? null;
}

export async function applicationsTo(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  return (await applicationsOf(request, cast, applicant)).filter((application) => application.postingId === posting.id);
}

const offered = (page: Page, name: string) =>
  page.getByRole("main").getByRole("link", { name, exact: true }).filter({ visible: true }).first();

// From the posting's page, as a person reading it would; a visitor and staff are offered no Apply
export async function askToApply(page: Page, posting: Posting) {
  if (!page.url().endsWith(`/jobs/${posting.id}`)) {
    await openPosting(page, posting);
  }
  await expect(page.getByRole("heading", { level: 1, name: posting.title })).toBeVisible();
  if (await offered(page, "Apply").count()) {
    await offered(page, "Apply").click();
    await expect(page).toHaveURL(new RegExp(`/jobs/${posting.id}/apply$`));
  }
}

export async function expectApplicationSummary(page: Page, posting: Posting, applicant: Person, active: number) {
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: posting.title })).toBeVisible();
  await expect(main.getByText(ORGANIZATION.name).first()).toBeVisible();
  await expect(main.getByText(applicant.email)).toBeVisible();
  await expect(main.getByText(RESUME_NAME)).toBeVisible();
  await expect(main.getByLabel(`${active} of ${APPLICATION_LIMIT} slots in use`)).toBeVisible();
}

export async function confirmApplication(page: Page) {
  await page.getByRole("checkbox", { name: /cannot be edited/ }).check();
  await page.getByRole("button", { name: "Submit application" }).click();
}

export async function expectSubmitted(page: Page, active: number) {
  await expect(page.getByRole("heading", { level: 1, name: "Application submitted" })).toBeVisible();
  await expect(page.getByText(`You now have ${active} of ${APPLICATION_LIMIT} active applications.`)).toBeVisible();
  await expect(page.getByRole("link", { name: "Track application status" })).toBeVisible();
}

export async function cancelApplication(page: Page, posting: Posting) {
  await page.getByRole("main").getByRole("link", { name: "Cancel" }).click();
  await expect(page).toHaveURL(new RegExp(`/jobs/${posting.id}$`));
}

export async function expectAskedToLogInToApply(page: Page) {
  await expect(offered(page, "Log in to apply")).toBeVisible();
  await expect(offered(page, "Register as an applicant")).toBeVisible();
  await expect(offered(page, "Apply")).toHaveCount(0);
}

export async function logInToApply(page: Page, applicant: Person) {
  await offered(page, "Log in to apply").click();
  await page.getByLabel("Email").fill(applicant.email);
  await page.getByLabel("Password").fill(applicant.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(accountMenu(page)).toBeVisible();
}

export async function expectOfferedToApplyTo(page: Page, posting: Posting) {
  await expect(page).toHaveURL(new RegExp(`/jobs/${posting.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: posting.title })).toBeVisible();
  await expect(offered(page, "Apply")).toBeVisible();
}

export async function expectOnlyApplicantsApply(page: Page) {
  await expect(page.getByRole("main").getByText("Only applicant accounts can apply.").filter({ visible: true }).first()).toBeVisible();
  await expect(offered(page, "Apply")).toHaveCount(0);
}

export async function expectNoLongerAccepting(page: Page) {
  await expect(page.getByRole("main").getByText("This posting no longer accepts applications.")).toBeVisible();
}

export async function expectResumeRequired(page: Page) {
  await expect(page.getByRole("main").getByRole("status")).toContainText("A resume is required to apply");
  await expect(page.getByRole("button", { name: "Submit application" })).toHaveCount(0);
}

// The profile sends the applicant back to the application once the resume is on file
export async function addResumeFromApplication(page: Page, posting: Posting) {
  await page.getByRole("link", { name: "Upload one in Profile & resume" }).click();
  await page.getByLabel("Choose a file").setInputFiles(RESUME_PDF);
  await expect(page).toHaveURL(new RegExp(`/jobs/${posting.id}/apply$`));
}

export async function expectLimitReached(page: Page) {
  await expect(page.getByRole("main")).toContainText(
    `You have ${APPLICATION_LIMIT} active applications, the most allowed at once.`,
  );
  await expect(page.getByRole("main")).toContainText(
    "A slot frees up when you withdraw one or it reaches Hired, Rejected or Offer Declined.",
  );
}

// The applications made by activeApplicationsByApi
export async function expectActiveApplicationsListed(page: Page, cast: Cast, count: number) {
  const refused = page.getByRole("main").getByRole("status");
  for (let n = 1; n <= count; n++) {
    await expect(refused.getByRole("listitem").filter({ hasText: cast.posting(opening(n)).title })).toBeVisible();
  }
}

export async function expectAlreadyApplied(page: Page, stage: string) {
  const refused = page.getByRole("main").getByRole("status");
  await expect(refused).toContainText("You already applied to this posting");
  await expect(refused).toContainText(`the application is at the ${stage} stage`);
  await expect(page.getByRole("button", { name: "Submit application" })).toHaveCount(0);
}

// UC-05 Track Application Status

export async function withdrawByApi(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const withdrawn = await request.post(`${API}/api/applicant/applications/${id}/withdraw`, {
    headers: await cast.token(request, applicant),
    data: { reason: null },
  });
  expect(withdrawn.ok(), await withdrawn.text()).toBeTruthy();
}

export async function moveToScreeningByApi(
  request: APIRequestContext,
  cast: Cast,
  applicant: Person,
  posting: Posting,
  note: string,
) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const moved = await request.post(`${API}/api/recruiter/applications/${id}/advance`, {
    headers: await cast.token(request, ACCOUNTS.recruiter),
    data: { fromStage: "APPLIED", note },
  });
  expect(moved.ok(), await moved.text()).toBeTruthy();
}

const A_DATE = String.raw`[A-Z][a-z]{2} \d{1,2}, \d{4}`;
const A_MOMENT = String.raw`[A-Z][a-z]+ \d{1,2}, \d{4}, \d{2}:\d{2}`;
const applicationRows = (page: Page) => page.getByRole("main").getByRole("listitem");
const applicationRow = (page: Page, posting: Posting) => applicationRows(page).filter({ hasText: posting.title });
const APPLICATION_FILTERS = { active: "Active", terminal: "Closed" };

export async function openApplications(page: Page, only?: keyof typeof APPLICATION_FILTERS) {
  await page.goto("/applications");
  await expect(page.getByRole("heading", { level: 1, name: "Applications" })).toBeVisible();
  if (only) {
    await page.getByRole("navigation", { name: "Filter applications" }).getByRole("link", { name: APPLICATION_FILTERS[only] }).click();
    await expect(page).toHaveURL(new RegExp(`filter=${APPLICATION_FILTERS[only].toLowerCase()}$`));
  }
}

export async function expectActiveCount(page: Page, active: number) {
  await expect(page.getByRole("main").locator("section").filter({ hasText: "of 5 active" })).toHaveText(
    new RegExp(`^\\s*${active}\\s*of 5 active\\s*$`),
  );
}

export async function expectListedFirst(page: Page, first: Posting, then: Posting) {
  await expect(applicationRows(page)).toHaveCount(2);
  await expect(applicationRows(page).first()).toContainText(first.title);
  await expect(applicationRows(page).last()).toContainText(then.title);
}

export async function expectListedWith(page: Page, posting: Posting, stage: string) {
  const row = applicationRow(page, posting);
  await expect(row).toContainText(posting.organization!);
  await expect(row).toContainText(new RegExp(`Applied ${A_DATE}`));
  await expect(row).toContainText(new RegExp(`last change ${A_DATE}`));
  await expect(row.getByText(stage, { exact: true })).toBeVisible();
}

export async function expectNotListed(page: Page, posting: Posting) {
  await expect(applicationRows(page).first()).toBeVisible();
  await expect(applicationRow(page, posting)).toHaveCount(0);
}

export async function expectNoApplicationsYet(page: Page) {
  await expect(page.getByRole("main").getByText("You have not applied to any job yet.")).toBeVisible();
}

export async function expectOfferedToSearchPostings(page: Page) {
  await page.getByRole("main").getByRole("link", { name: "Find open jobs" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
}

export async function openApplicationHistory(page: Page, posting: Posting) {
  await openApplications(page);
  await applicationRow(page, posting).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: posting.title })).toBeVisible();
}

export async function expectStagesEntered(page: Page, stages: string[]) {
  const entries = stageHistory(page).getByRole("listitem");
  await expect(entries).toHaveCount(stages.length);
  for (const [index, stage] of stages.entries()) {
    await expect(entries.nth(index)).toContainText(new RegExp(`^${stage}${A_MOMENT}`));
  }
}

export async function expectNoteNotShown(page: Page, note: string) {
  await expect(stageHistory(page).getByRole("listitem").first()).toBeVisible();
  await expect(page.getByText(note)).toHaveCount(0);
}

const withdrawButton = (page: Page) => page.getByRole("button", { name: "Withdraw application" });

export async function expectOfferedWithdrawOnly(page: Page) {
  await expect(withdrawButton(page)).toBeVisible();
  await expect(page.getByRole("main").getByRole("button", { name: /edit/i })).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("link", { name: /edit/i })).toHaveCount(0);
}

export async function expectWithdrawnOnADate(page: Page) {
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    new RegExp(`^Withdrawn on ${A_DATE}\\. No further actions are available\\.$`),
  );
}

export async function expectNoActionOffered(page: Page) {
  await expect(page.getByRole("main").getByRole("status")).toBeVisible();
  await expect(withdrawButton(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^(Accept|Decline)/ })).toHaveCount(0);
}

// UC-06 Withdraw Application

const withdrawal = (page: Page) => page.getByRole("dialog", { name: /^Withdraw your / });

export async function askToWithdraw(page: Page, posting: Posting) {
  await openApplicationHistory(page, posting);
  await withdrawButton(page).click();
  await expect(withdrawal(page)).toBeVisible();
}

export async function expectWithdrawalPrompt(page: Page, posting: Posting, stage: string) {
  const prompt = withdrawal(page);
  await expect(prompt.getByRole("heading")).toHaveText(`Withdraw your ${posting.title} application?`);
  await expect(prompt).toContainText(`${posting.organization} · Current stage: ${stage}`);
  await expect(prompt.getByRole("status")).toHaveText(
    "Withdrawing this application is final. You cannot reapply to this posting.",
  );
}

export async function confirmWithdrawal(page: Page, reason: string) {
  await withdrawal(page).getByLabel("Reason, optional").selectOption(reason);
  await withdrawal(page).getByRole("button", { name: "Withdraw, final" }).click();
}

export async function goBackFromWithdrawal(page: Page) {
  await withdrawal(page).getByRole("button", { name: "Go back" }).click();
  await expect(withdrawal(page)).toHaveCount(0);
}

export async function expectWithdrawnWithCount(page: Page, active: number) {
  await expect(page.getByRole("main").getByText(
    `Application withdrawn. You now have ${active} of 5 active applications.`,
  )).toBeVisible();
}

export async function expectNotWithdrawable(page: Page, stage: string) {
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    `This application is already ${stage} and can no longer be withdrawn.`,
  );
}

export async function expectCannotBeEdited(page: Page) {
  await expect(page.getByRole("main").getByText(/^Submitted applications cannot be edited\. You can withdraw/)).toBeVisible();
}

// The recruiter's own view of the application keeps it, read-only, with the date it was withdrawn
export async function expectRecruitersSeeWithdrawn(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const answer = await request.get(`${API}/api/recruiter/applications/${id}`, {
    headers: await cast.token(request, ACCOUNTS.recruiter),
  });
  expect(answer.ok(), await answer.text()).toBeTruthy();
  const view: { stage: string; history: { stage: string; date: string }[] } = await answer.json();
  expect(view.stage).toBe("WITHDRAWN");
  expect(view.history.at(-1)?.stage).toBe("WITHDRAWN");
  expect(view.history.at(-1)?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
}

export async function withdrawalsOf(request: APIRequestContext, cast: Cast, applicant: Person, posting: Posting) {
  const id = await applicationIdOf(request, cast, applicant, posting);
  const answer = await request.get(`${API}/api/applicant/applications/${id}`, { headers: await cast.token(request, applicant) });
  expect(answer.ok(), await answer.text()).toBeTruthy();
  const { statusHistory }: { statusHistory: { status: string }[] } = await answer.json();
  return statusHistory.filter((entry) => entry.status === "WITHDRAWN").length;
}

// UC-08 Register Recruiter and Organization

const JOB_TITLE = "HR manager";
const recruiterRegistration = (page: Page) => page.getByRole("form", { name: "Recruiter registration" });

export async function registerRecruiterOnScreen(page: Page, recruiter: Person, organization: Organization, jobTitle = JOB_TITLE, password = recruiter.password) {
  await page.goto("/recruiter/register");
  const form = recruiterRegistration(page);
  await form.getByLabel("Full name").fill(recruiter.fullName);
  await form.getByLabel("Job title").fill(jobTitle);
  await form.getByLabel("Work email").fill(recruiter.email);
  await form.getByLabel("Password").fill(password);
  await form.getByLabel("Legal name").fill(organization.name);
  await form.getByLabel("Website").fill(organization.website);
  await form.getByRole("button", { name: "Send for review" }).click();
}

export async function registerRecruiterWithTheEmailOf(page: Page, someone: Person, organization: Organization) {
  await registerRecruiterOnScreen(page, { ...someone, fullName: "Other Person" }, organization, JOB_TITLE, OTHER_PASSWORD);
}

export async function registerRecruiterWithoutJobTitleAndWeakPassword(page: Page, recruiter: Person, organization: Organization) {
  await registerRecruiterOnScreen(page, recruiter, organization, "", "short1");
}

export async function expectAskedToConfirmEmail(page: Page) {
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

// The test backend hands back the link the email would carry
export async function openVerificationLink(page: Page) {
  await page.getByRole("link", { name: "Open the verification link" }).click();
  await expect(page).toHaveURL(/\/recruiter\/verify/);
  await expect(page.getByRole("main").getByRole("heading", { level: 1 })).toBeVisible();
}

export async function expectRequestUnderReview(page: Page) {
  await expect(page.getByRole("heading", { name: "Your request is under review" })).toBeVisible();
}

export async function expectJobTitleRefused(page: Page) {
  await expect(recruiterRegistration(page).getByLabel("Job title")).toHaveAccessibleDescription("Job title is required.");
  await expect(page.getByRole("heading", { name: "Check your email" })).toHaveCount(0);
}

export async function expectOrganizationRegistered(page: Page, organization: Organization) {
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    `This organization is already registered. Ask to join ${organization.name} instead?`,
  );
}

export async function askToJoinInstead(page: Page) {
  await page.getByRole("main").getByRole("button", { name: "Request membership" }).click();
}

export async function expectPendingLogInRefused(page: Page) {
  await expect(page.getByRole("main")).toContainText(
    "Your request is under review. The decision will arrive by email. Until it is approved you cannot use recruiter functions.",
  );
}

type RecruiterRequest = { requestId: number; requestType: string; requesterName: string; organizationName: string; reviewFlag: string | null };

// Names repeat across scenarios, the organizations of a run do not
export async function recruiterRequestsOf(request: APIRequestContext, cast: Cast, recruiter: Person, organization: Organization) {
  const answer = await request.get(`${API}/api/admin/requests`, { headers: await cast.token(request, ACCOUNTS.administrator) });
  expect(answer.ok(), await answer.text()).toBeTruthy();
  const queue: RecruiterRequest[] = await answer.json();
  return queue.filter((each) => each.requesterName === recruiter.fullName && each.organizationName === organization.name);
}

// The whole of UC-08 and UC-10 for a recruiter the scenario needs: registered, confirmed and, if asked, approved
export async function registerRecruiterByApi(
  request: APIRequestContext,
  cast: Cast,
  recruiter: Person,
  organization: Organization,
  approved: boolean,
) {
  const registered = await request.post(`${API}/api/recruiters`, {
    data: {
      fullName: recruiter.fullName,
      jobTitle: JOB_TITLE,
      email: recruiter.email,
      phone: "",
      password: recruiter.password,
      organization: { name: organization.name, website: organization.website, industry: "", headquarters: "", size: "", description: "" },
      joinOrganizationId: null,
    },
  });
  expect(registered.ok(), await registered.text()).toBeTruthy();
  const token = new URL((await registered.json()).verificationLink, "http://localhost").searchParams.get("token");
  const verified = await request.post(`${API}/api/recruiters/verification`, { data: { token } });
  expect(verified.ok(), await verified.text()).toBeTruthy();
  if (approved) {
    await approveRequestByApi(request, cast, recruiter, organization);
  }
}

export async function approveRequestByApi(request: APIRequestContext, cast: Cast, recruiter: Person, organization: Organization) {
  const [pending] = await recruiterRequestsOf(request, cast, recruiter, organization);
  const decided = await request.post(`${API}/api/admin/requests/${pending.requestId}/approve`, {
    headers: await cast.token(request, ACCOUNTS.administrator),
    data: { note: "" },
  });
  expect(decided.ok(), await decided.text()).toBeTruthy();
}

// UC-09 Join Additional Organization

const memberships = (page: Page) => page.getByRole("list", { name: "Your memberships" });
const membership = (page: Page, organization: Organization) =>
  memberships(page).getByRole("listitem").filter({ hasText: organization.name });
const joinPanel = (page: Page) => page.getByRole("region", { name: "Join an organization" });

export async function openMemberships(page: Page) {
  await page.goto("/recruiter/organizations");
  await expect(memberships(page)).toBeVisible();
}

export async function lookUpOrganization(page: Page, organization: Organization) {
  await openMemberships(page);
  await joinPanel(page).getByLabel("Search organizations by name or website").fill(organization.name);
  await joinPanel(page).getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("list", { name: "Organizations found" }).getByRole("button", { name: organization.name }).click();
}

export async function expectOrganizationSummary(page: Page, organization: Organization) {
  await expect(joinPanel(page).getByText(organization.website, { exact: true })).toBeVisible();
}

export async function expectMembership(page: Page, organization: Organization, status: "Active" | "Pending") {
  await expect(membership(page, organization)).toContainText(status);
}

export async function expectNoMembership(page: Page, organization: Organization) {
  await expect(memberships(page).getByRole("listitem").first()).toBeVisible();
  await expect(membership(page, organization)).toHaveCount(0);
}

async function fillRequest(page: Page, organization: Organization, role: string, justification: string) {
  await page.getByLabel(`Your role at ${organization.name}`).fill(role);
  await page.getByLabel("Why you recruit for them").fill(justification);
}

export async function askToJoinOnScreen(page: Page, organization: Organization, role: string, justification: string) {
  await fillRequest(page, organization, role, justification);
  await joinPanel(page).getByRole("button", { name: "Send request" }).click();
}

export async function registerOrganizationToJoin(page: Page, organization: Organization, role: string, justification: string) {
  await openMemberships(page);
  await joinPanel(page).getByRole("button", { name: "Register a new organization" }).click();
  const form = page.getByRole("region", { name: "Register a new organization" });
  await form.getByLabel("Legal name").fill(organization.name);
  await form.getByLabel("Website").fill(organization.website);
  await fillRequest(page, organization, role, justification);
  await form.getByRole("button", { name: "Send request" }).click();
}

export async function cancelRequestOnScreen(page: Page, organization: Organization) {
  await openMemberships(page);
  await memberships(page).getByRole("button", { name: `Cancel request for ${organization.name}` }).click();
}

export async function expectMembershipNotice(page: Page, notice: string) {
  await expect(page.getByRole("main").getByRole("status")).toHaveText(notice);
}

async function organizationsFound(request: APIRequestContext, organization: Organization) {
  const found = await request.get(`${API}/api/organizations?query=${encodeURIComponent(organization.name)}`);
  expect(found.ok(), await found.text()).toBeTruthy();
  return found.json();
}

export async function askToJoinByApi(request: APIRequestContext, cast: Cast, recruiter: Person, organization: Organization) {
  const [registered]: { organizationId: number }[] = await organizationsFound(request, organization);
  const asked = await request.post(`${API}/api/recruiter/memberships`, {
    headers: await cast.token(request, recruiter),
    data: { organizationId: registered.organizationId, organization: null, role: "Contract recruiter", justification: "We share a hiring team." },
  });
  expect(asked.ok(), await asked.text()).toBeTruthy();
}

// UC-10 Approve Recruiter/Organization Request

const recruiterRequests = (page: Page) => page.getByRole("list", { name: "Requests" });
const recruiterRequest = (page: Page, recruiter: Person, organization: Organization) =>
  recruiterRequests(page).getByRole("listitem").filter({ hasText: recruiter.fullName }).filter({ hasText: organization.name });
const decision = (page: Page) => page.getByRole("region", { name: "Decision" });

const REQUEST_TYPE_LABELS = {
  NEW_RECRUITER_NEW_ORGANIZATION: "New recruiter, new organization",
  NEW_RECRUITER_EXISTING_ORGANIZATION: "New recruiter, existing organization",
  ADDITIONAL_ORGANIZATION: "Additional organization",
  ADDITIONAL_NEW_ORGANIZATION: "Additional organization, new organization",
};

export async function openRecruiterRequests(page: Page) {
  await page.goto("/admin/requests");
}

export async function expectRequestListed(
  page: Page,
  recruiter: Person,
  organization: Organization,
  type: keyof typeof REQUEST_TYPE_LABELS,
  flagged: boolean,
) {
  const row = recruiterRequest(page, recruiter, organization);
  await expect(row.getByText(REQUEST_TYPE_LABELS[type], { exact: true })).toBeVisible();
  await expect(row).toContainText(/Submitted \w{3} \d{1,2}/);
  await expect(row.getByText("Flagged", { exact: true })).toHaveCount(flagged ? 1 : 0);
}

export async function expectRequestListedBefore(page: Page, first: [Person, Organization], second: [Person, Organization]) {
  const rows = await recruiterRequests(page).getByRole("listitem").allInnerTexts();
  const at = ([recruiter, organization]: [Person, Organization]) =>
    rows.findIndex((row) => row.includes(recruiter.fullName) && row.includes(organization.name));
  expect(at(first)).toBeGreaterThanOrEqual(0);
  expect(at(first)).toBeLessThan(at(second));
}

export async function selectRequestOnScreen(page: Page, recruiter: Person, organization: Organization) {
  await openRecruiterRequests(page);
  await recruiterRequest(page, recruiter, organization).getByRole("link").click();
  await expect(page.getByRole("heading", { level: 1, name: recruiter.fullName })).toBeVisible();
}

export async function expectRequestDetails(page: Page, recruiter: Person, organization: Organization) {
  const requester = page.locator("section").filter({ has: page.getByRole("heading", { name: "Requester" }) });
  await expect(requester).toContainText(recruiter.email);
  await expect(requester).toContainText(JOB_TITLE);
  await expect(requester).toContainText("None yet");
  await expect(page.getByRole("link", { name: new RegExp(organization.website) })).toBeVisible();
}

export async function approveRequestOnScreen(page: Page) {
  await decision(page).getByRole("button", { name: "Approve", exact: true }).click();
}

export async function approveMembershipInsteadOnScreen(page: Page, organization: Organization) {
  await decision(page).getByRole("button", { name: `Approve membership in the existing ${organization.name} instead` }).click();
}

export async function expectMembershipInsteadOffered(page: Page, organization: Organization) {
  await expect(
    decision(page).getByRole("button", { name: `Approve membership in the existing ${organization.name} instead` }),
  ).toBeVisible();
  await expect(decision(page).getByRole("button", { name: "Approve", exact: true })).toHaveCount(0);
}

async function decideWithNote(page: Page, button: string, note: string) {
  await decision(page).getByLabel(/^Message to /).fill(note);
  await decision(page).getByRole("button", { name: button }).click();
}

export async function denyRequestOnScreen(page: Page, reason: string) {
  await decideWithNote(page, "Deny", reason);
}

export async function askForInformationOnScreen(page: Page, question: string) {
  await decideWithNote(page, "Ask for information", question);
}

export async function expectReasonRequired(page: Page) {
  await expect(decision(page).getByRole("alert")).toContainText(/^Write the reason .* will receive\.$/);
}

export async function expectBackAtRequestsWithout(page: Page, recruiter: Person, organization: Organization) {
  await expect(page).toHaveURL(/\/admin\/requests$/);
  await expect(page.getByRole("heading", { level: 1, name: "Recruiter requests" })).toBeVisible();
  await expect(recruiterRequest(page, recruiter, organization)).toHaveCount(0);
}

export async function expectInformationRequested(page: Page, recruiter: Person, organization: Organization) {
  await expect(page).toHaveURL(/\/admin\/requests$/);
  await expect(recruiterRequest(page, recruiter, organization).getByText("Information requested", { exact: true })).toBeVisible();
}

export async function expectAlreadyDecided(page: Page, status: string) {
  await expect(decision(page).getByRole("status")).toContainText(`This request is now ${status}.`);
}

export async function expectDeniedLogIn(page: Page, reason: string) {
  await expect(page.getByRole("main")).toContainText(`Your request was denied: ${reason}`);
}

export async function expectAskedLogIn(page: Page, question: string) {
  await expect(page.getByRole("main")).toContainText(`The administrator asked for more information by email: ${question}`);
}

// The public search lists only registered organizations, so it counts the Active ones of this name
export async function registeredOrganizationsNamed(request: APIRequestContext, organization: Organization) {
  const organizations: { name: string }[] = await organizationsFound(request, organization);
  return organizations.filter((each) => each.name === organization.name).length;
}

// A record still waiting for approval holds its name (OrganizationRules.rejectDuplicate), so a new
// registration under the name shows the record is gone
export async function nameFreeForNewOrganization(request: APIRequestContext, cast: Cast, organization: Organization) {
  const elsewhere = { ...cast.organization(`${organization.name} elsewhere`), name: organization.name };
  const registrant = cast.withWorkEmail("Max", elsewhere.domain);
  const registered = await request.post(`${API}/api/recruiters`, {
    data: {
      fullName: registrant.fullName,
      jobTitle: JOB_TITLE,
      email: registrant.email,
      phone: "",
      password: registrant.password,
      organization: { name: elsewhere.name, website: elsewhere.website, industry: "", headquarters: "", size: "", description: "" },
      joinOrganizationId: null,
    },
  });
  return registered.ok();
}

export async function recruiterRequestsAnswerFor(request: APIRequestContext, cast: Cast, someone: Person) {
  return (await request.get(`${API}/api/admin/requests`, { headers: await cast.token(request, someone) })).status();
}

export async function expectOnlyAdministratorReviewsRequests(page: Page) {
  await expect(page.getByRole("main")).toContainText("Only an administrator reviews recruiter requests.");
  await expect(recruiterRequests(page)).toHaveCount(0);
}
