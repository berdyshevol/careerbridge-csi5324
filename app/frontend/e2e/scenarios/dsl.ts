import { expect } from "@playwright/test";
import { createBdd, test as base } from "playwright-bdd";
import { ACCOUNTS } from "../accounts";
import * as system from "./driver";
import { ADMINISTRATOR, Cast } from "./driver";

// The DSL of spec/user-scenarios/*.feature, its step definitions: each step says what happens in the words of the
// use cases and calls the driver, which alone knows the screens. Every scenario gets its own cast.

export const test = base.extend<{ cast: Cast }>({
  cast: async ({}, provide) => provide(new Cast()),
});

const { Given, When, Then } = createBdd(test);

// People

Given("a visitor {string} who is not logged in", async ({ page, cast }, alias: string) => {
  cast.person(alias);
  await system.arriveAsVisitor(page);
});

Given("an applicant {string} is registered", async ({ request, cast }, alias: string) => {
  await system.registerByApi(request, cast.person(alias));
});

Given("an applicant {string} is registered and logged in", async ({ page, request, cast }, alias: string) => {
  await system.registerByApi(request, cast.person(alias));
  await system.logInOnScreen(page, cast.person(alias));
});

Given(
  "an applicant {string} is registered with the phone number {string}",
  async ({ request, cast }, alias: string, phone: string) => {
    await system.registerByApi(request, cast.person(alias));
    await system.setPhoneByApi(request, cast, cast.person(alias), phone);
  },
);

Given("{string} is logged in", async ({ page, cast }, alias: string) => {
  await system.logInOnScreen(page, cast.person(alias));
});

Given("a recruiter {string} with an active account", async ({ cast }, alias: string) => {
  cast.castAsDemoRecruiter(alias);
});

Given("a recruiter {string} of the same organization with an active account", async ({ cast }, alias: string) => {
  cast.castAsDemoRecruiter(alias, ACCOUNTS.colleague);
});

// The administrator is set up with the system, not created by anyone
Given("the administrator", async () => {});

// Postings

Given("an open posting {string}", async ({ request, cast }, alias: string) => {
  await system.postingByApi(request, cast, alias, true);
});

Given("an open posting {string} of the organization {string} acts for", async ({ request, cast }, alias: string, _recruiter: string) => {
  await system.postingByApi(request, cast, alias, true, true);
});

Given("an open posting {string} of another organization", async ({ request, cast }, alias: string) => {
  await system.postingByApi(request, cast, alias, true);
});

Given(
  "a posting {string} of the organization {string} acts for, waiting for approval",
  async ({ request, cast }, alias: string, _recruiter: string) => {
    await system.postingByApi(request, cast, alias, false, true);
  },
);

Given("a posting {string} waiting for approval", async ({ request, cast }, alias: string) => {
  await system.postingByApi(request, cast, alias, false);
});

Given("no open posting mentions {string}", async ({ request }, keyword: string) => {
  expect(await system.openPostingsMatching(request, keyword)).toEqual([]);
});

// UC-02 Register as Applicant

When(
  "{string} registers as an applicant with a full name, a new email address and a password that meets the policy",
  async ({ page, cast }, alias: string) => {
    await system.registerOnScreen(page, cast.person(alias));
  },
);

When(
  "{string} registers as an applicant with a full name that has no last name and a password that does not meet the policy",
  async ({ page, cast }, alias: string) => {
    await system.registerWithOneWordNameAndWeakPassword(page, cast.person(alias));
  },
);

// The refused attempt saved nothing, or this second registration of the same email would be refused too
When(
  "{string} corrects the full name and the password and registers again with the same email address",
  async ({ page, cast }, alias: string) => {
    await system.correctRegistration(page, cast.person(alias));
  },
);

When("a visitor registers as an applicant with the email address of {string}", async ({ page, cast }, alias: string) => {
  await system.registerWithTheEmailOf(page, cast.person(alias));
});

When(
  "{string} fills in the applicant registration and then chooses a recruiter account instead",
  async ({ page, cast }, alias: string) => {
    await system.fillRegistrationThenChooseRecruiter(page, cast.person(alias));
  },
);

Then("{string} is invited to add a resume, with no resume on file", async ({ page }, _alias: string) => {
  await system.expectInvitedToAddResume(page);
});

Then("the registration is refused because the full name needs a last name", async ({ page }) => {
  await system.expectRegistrationRefused(page, "last name");
});

Then(
  "the registration is refused because the password needs at least 10 characters, including a letter and a number",
  async ({ page }) => {
    await system.expectRegistrationRefused(page, "password policy");
  },
);

Then("the registration is refused because an account already exists for that email", async ({ page }) => {
  await system.expectRegistrationRefused(page, "email taken");
});

Then("the visitor is offered to log in instead", async ({ page }) => {
  await system.expectOfferedToLogInInstead(page);
});

Then("{string} still has only the original account", async ({ request, cast }, alias: string) => {
  expect(await system.hasOnlyItsOwnPassword(request, cast.person(alias))).toBeTruthy();
});

// Registering that email now succeeds, which it would not if an account existed
Then(/^no (?:applicant )?account exists for "(.*)"$/, async ({ request, cast }, alias: string) => {
  await system.registerByApi(request, cast.person(alias));
});

Then("{string} is handed to registering a recruiter and an organization", async ({ page }, _alias: string) => {
  await system.expectOnRecruiterRegistration(page);
});

// Log In

When("{string} logs in", async ({ page, cast }, alias: string) => {
  await system.logInOnScreen(page, cast.person(alias));
});

When("the administrator logs in", async ({ page }) => {
  await system.logInOnScreen(page, ADMINISTRATOR);
});

When("{string} logs out and logs in again with that email address and password", async ({ page, cast }, alias: string) => {
  await system.logOutOnScreen(page);
  await system.logInOnScreen(page, cast.person(alias));
});

When("{string} logs out", async ({ page }, _alias: string) => {
  await system.logOutOnScreen(page);
});

When("someone logs in as {string} with a wrong password", async ({ page, cast }, alias: string) => {
  await system.tryWrongPassword(page, cast.person(alias));
});

When("someone logs in with an email address that has no account", async ({ page, cast }) => {
  await system.tryWrongPassword(page, cast.stranger);
});

When("someone fails to log in as {string} five times", async ({ request, cast }, alias: string) => {
  await system.failLogIns(request, cast.person(alias), 5);
});

When("{string} then logs in with the right password", async ({ page, cast }, alias: string) => {
  const applicant = cast.person(alias);
  await system.tryToLogIn(page, applicant.email, applicant.password);
});

Then("{string} is logged in as an applicant", async ({ page, cast }, alias: string) => {
  await system.expectLoggedInAs(page, cast.person(alias), "Applicant");
});

Then("{string} is logged in as a recruiter", async ({ page, cast }, alias: string) => {
  await system.expectLoggedInAs(page, cast.person(alias), "Recruiter");
});

Then("the administrator is logged in as the administrator", async ({ page }) => {
  await system.expectLoggedInAs(page, ADMINISTRATOR, "Administrator");
});

Then("the log-in is refused because the email or password is not right", async ({ page }) => {
  await system.expectLogInRefused(page, "credentials");
});

Then("the log-in is refused because the account is locked", async ({ page }) => {
  await system.expectLogInRefused(page, "locked");
});

Then("nobody is logged in", async ({ page }) => {
  await system.expectNobodyLoggedIn(page);
});

// What each role reaches

When("{string} asks to review the postings waiting for approval", async ({ page }, _alias: string) => {
  await system.openApprovalQueue(page);
});

Then("{string} is refused because only an administrator reviews postings", async ({ page }, _alias: string) => {
  await system.expectOnlyAdministratorNotice(page);
});

Then("{string} is not shown {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.expectPostingNotShown(page, cast.posting(posting));
});

Then("{string} is still waiting for approval", async ({ request, cast }, posting: string) => {
  expect(await system.isWaitingForApproval(request, cast, cast.posting(posting))).toBeTruthy();
});

Then("{string} is offered only the applicant's own work", async ({ page }, _alias: string) => {
  await system.expectApplicantNavigation(page);
});

Then("{string} can create a job posting", async ({ page }, _alias: string) => {
  await system.expectCanCreatePosting(page);
});

Then("{string} is offered nothing of an applicant's work", async ({ page }, _alias: string) => {
  await system.expectNoApplicantNavigation(page);
});

Then("creating a job posting asks to log in first", async ({ page }) => {
  await system.expectCreatingPostingAsksToLogIn(page);
});

Then("the administrator can review the postings waiting for approval", async ({ page }) => {
  await system.expectApprovalQueue(page);
});

// UC-03 Update Applicant Profile

When("{string} views the profile", async ({ page }, _alias: string) => {
  await system.openProfile(page);
});

Then(
  "{string} sees the name and email address {string} registered with",
  async ({ page, cast }, alias: string, _registeredAs: string) => {
    await system.expectProfileOf(page, cast.person(alias));
  },
);

Then("{string} sees that no resume is on file", async ({ page }, _alias: string) => {
  await system.expectNoResume(page);
});

When("{string} changes the headline to {string}", async ({ page }, _alias: string, headline: string) => {
  await system.changeHeadline(page, headline);
});

When("{string} changes the phone number to {string}", async ({ page }, _alias: string, phone: string) => {
  await system.changePhone(page, phone);
});

Then("the profile details are saved", async ({ page }) => {
  await system.expectProfileSaved(page);
});

Then("the update is refused because the phone number is malformed", async ({ page }) => {
  await system.expectPhoneRefused(page);
});

Then("the profile of {string} has the headline {string}", async ({ request, cast }, alias: string, headline: string) => {
  expect((await system.profileOf(request, cast, cast.person(alias))).headline).toBe(headline);
});

Then("the profile of {string} has the phone number {string}", async ({ request, cast }, alias: string, phone: string) => {
  expect((await system.profileOf(request, cast, cast.person(alias))).phone).toBe(phone);
});

When("{string} uploads a PDF resume", async ({ page }, _alias: string) => {
  await system.uploadPdfResume(page);
});

When("{string} deletes the resume on file", async ({ page }, _alias: string) => {
  await system.deleteResume(page);
});

When("{string} uploads a DOCX resume", async ({ page }, _alias: string) => {
  await system.uploadDocxResume(page);
});

When("{string} uploads a plain-text file as the resume", async ({ page }, _alias: string) => {
  await system.uploadPlainTextResume(page);
});

Then("the resume is on file with its file name and today's date", async ({ page }) => {
  await system.expectResumeOnFile(page, true);
});

Then("the resume is still on file when {string} views the profile again", async ({ page }, _alias: string) => {
  await system.openProfile(page);
  await system.expectResumeOnFile(page);
});

Then("the file is refused because only a PDF or DOCX of at most 5 MB is accepted", async ({ page }) => {
  await system.expectPlainTextResumeRefused(page);
});

Then("the PDF resume is still on file", async ({ page }) => {
  await system.openProfile(page);
  await system.expectResumeOnFile(page);
});

Then("the DOCX resume is the one resume on file of {string}", async ({ page, request, cast }, alias: string) => {
  await system.expectDocxResumeOnFile(page);
  expect((await system.profileOf(request, cast, cast.person(alias))).resume.fileName).toBe(system.DOCX_RESUME_NAME);
});

// UC-01 Search Job Postings

When("a visitor searches the open postings for {string}", async ({ page, cast }, keyword: string) => {
  cast.lastKeyword = keyword;
  await system.search(page, keyword);
});

When(/^(?:a visitor|"(?:.*)") views the details of "(.*)"$/, async ({ page, cast }, posting: string) => {
  await system.openPosting(page, cast.posting(posting));
});

Then("{string} is returned with its organization, location and employment type", async ({ page, cast }, posting: string) => {
  await system.expectReturnedWithSummary(page, cast.posting(posting));
});

Then("{string} is not returned", async ({ page, cast }, posting: string) => {
  await system.expectNotReturned(page, cast.posting(posting));
});

Then("the visitor is told that no posting matches the criteria", async ({ page }) => {
  await system.expectNoMatch(page);
});

Then("the criteria are kept for another search", async ({ page, cast }) => {
  await system.expectKeywordKept(page, cast.lastKeyword);
});

Then(
  "the visitor sees the title, organization, location, employment type, openings, description and requirements of {string}",
  async ({ page, cast }, posting: string) => {
    await system.expectPostingDetails(page, cast.posting(posting));
  },
);

// Minimum scope Administrator 2: the users and their roles

When("the administrator views the users", async ({ page }) => {
  await system.openUsers(page);
});

When("{string} asks to see the users", async ({ page }, _alias: string) => {
  await system.openUsers(page);
});

Then("{string} is listed as an applicant", async ({ page, cast }, alias: string) => {
  await system.expectListedAs(page, cast.person(alias), "Applicant");
});

Then("{string} is listed as a recruiter", async ({ page, cast }, alias: string) => {
  await system.expectListedAs(page, cast.person(alias), "Recruiter");
});

Then("the administrator is listed as an administrator", async ({ page }) => {
  await system.expectListedAs(page, ADMINISTRATOR, "Administrator");
});

Then("{string} is refused because only an administrator sees the users", async ({ page }, _alias: string) => {
  await system.expectUsersRefused(page);
});

// UC-11 Create Job Posting

When("{string} saves the posting {string} as a draft", async ({ page, cast }, _alias: string, posting: string) => {
  await system.saveDraftOnScreen(page, cast, posting);
});

When("{string} submits it for approval", async ({ page }, _alias: string) => {
  await system.submitForApprovalOnScreen(page);
});

When(
  "{string} saves the posting {string} with a deadline more than 90 days away",
  async ({ page, cast }, _alias: string, posting: string) => {
    await system.saveDraftMoreThan90DaysAway(page, cast, posting);
  },
);

When("{string} saves a posting with no title", async ({ page }, _alias: string) => {
  await system.saveWithoutTitle(page);
});

Then("the posting is sent to the administrator for approval", async ({ page }) => {
  await system.expectSubmittedForApproval(page);
});

Then("the posting is kept as a draft", async ({ page }) => {
  await system.expectSavedAsDraft(page);
});

Then("the posting is refused because the title is missing", async ({ page }) => {
  await system.expectTitleRefused(page);
});

Then("no posting is saved", async ({ page }) => {
  await system.expectNothingSaved(page);
});

Then("the submission is refused because the deadline must be 1 to 90 days away", async ({ page }) => {
  await system.expectDeadlineRefused(page);
});

Then("{string} is waiting for approval", async ({ request, cast }, posting: string) => {
  expect(await system.isWaitingForApproval(request, cast, cast.posting(posting))).toBeTruthy();
});

Then("{string} is not waiting for approval", async ({ request, cast }, posting: string) => {
  expect(await system.isWaitingForApproval(request, cast, cast.posting(posting))).toBeFalsy();
});

Then("{string} is not on the job board", async ({ request, cast }, posting: string) => {
  expect(await system.isOnJobBoard(request, cast.posting(posting))).toBeFalsy();
});

// UC-12 Approve Job Posting

When("the administrator approves {string}", async ({ page, cast }, posting: string) => {
  await system.approveOnScreen(page, cast.posting(posting));
});

When(
  "the administrator returns {string} with the comment {string}",
  async ({ page, cast }, posting: string, comment: string) => {
    await system.returnOnScreen(page, cast.posting(posting), comment);
  },
);

When(
  "the administrator rejects {string} with the reason {string}",
  async ({ page, cast }, posting: string, reason: string) => {
    await system.rejectOnScreen(page, cast.posting(posting), reason);
  },
);

Then("the administrator is told {string} is published", async ({ page, cast }, posting: string) => {
  await system.expectDecision(page, cast.posting(posting), "published");
});

Then(
  "the administrator is told {string} is returned with the comment {string}",
  async ({ page, cast }, posting: string, comment: string) => {
    await system.expectDecision(page, cast.posting(posting), "returned", comment);
  },
);

Then("the administrator is told {string} is rejected", async ({ page, cast }, posting: string) => {
  await system.expectDecision(page, cast.posting(posting), "rejected");
});

Then("{string} is on the job board", async ({ request, cast }, posting: string) => {
  expect(await system.isOnJobBoard(request, cast.posting(posting))).toBeTruthy();
});

Then("{string} cannot be submitted again", async ({ request, cast }, posting: string) => {
  expect(await system.submitAgainByApi(request, cast, cast.posting(posting))).toBe(409);
});

// UC-11 extension 6a: revising a returned posting

Given(
  "{string} was returned with the comment {string}",
  async ({ request, cast }, posting: string, comment: string) => {
    await system.returnByApi(request, cast, cast.posting(posting), comment);
  },
);

When("{string} opens {string} to revise it", async ({ page, cast }, _alias: string, posting: string) => {
  await system.openForRevision(page, cast.posting(posting));
});

Then("{string} sees the comment {string}", async ({ page }, _alias: string, comment: string) => {
  await system.expectAdministratorsComment(page, comment);
});

When("{string} adds the salary range {string} and submits it again", async ({ page }, _alias: string, salary: string) => {
  await system.addSalaryAndSubmit(page, salary);
});

// UC-13 extension *a: the recruiter closes their posting

When("{string} closes {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.closeOnScreen(page, cast.posting(posting));
});

Then("{string} shows as closed by its recruiter", async ({ page, cast }, posting: string) => {
  await system.expectClosedByRecruiter(page, cast.posting(posting));
});

// UC-14 Screen Applications

Given("an applicant {string} has applied to {string}", async ({ request, cast }, alias: string, posting: string) => {
  await system.applyByApi(request, cast, cast.person(alias), cast.posting(posting));
});

When("{string} asks to review the applications to the organization's postings", async ({ page }, _alias: string) => {
  await system.openRecruiterPostings(page);
});

Then(
  /^"(.*)" is shown with (\d+) applications? at (Applied|Screening|Interview|Offer)$/,
  async ({ page, cast }, posting: string, count: string, stage: string) => {
    await system.expectApplicationsAtStage(page, cast.posting(posting), Number(count), stage);
  },
);

Then("{string} is shown as waiting for approval", async ({ page, cast }, posting: string) => {
  await system.expectPostingStatus(page, cast.posting(posting), "waiting for approval");
});

// UC-14 steps 3-4: reviewing one application

Given("{string} has also applied to {string}", async ({ request, cast }, alias: string, posting: string) => {
  await system.applyAgainByApi(request, cast, cast.person(alias), cast.posting(posting));
});

When(
  "{string} takes up the application of {string} to {string}",
  async ({ page, cast }, _recruiter: string, applicant: string, posting: string) => {
    await system.openApplicationOf(page, cast.person(applicant), cast.posting(posting));
  },
);

Then("{string} is shown the resume copy that {string} sent with the application", async ({ page }, _recruiter: string, _applicant: string) => {
  await system.expectResumeCopy(page);
});

Then("{string} is shown the profile details of {string}", async ({ page, cast }, _recruiter: string, applicant: string) => {
  await system.expectProfileDetails(page, cast.person(applicant));
});

Then(
  /^"(.*)" is shown that the application is at (Applied|Screening|Interview|Offer)$/,
  async ({ page }, _recruiter: string, stage: string) => {
    await system.expectApplicationAt(page, stage);
  },
);

Then(
  "{string} is shown nothing about the application of {string} to {string}",
  async ({ page, cast }, _recruiter: string, _applicant: string, posting: string) => {
    await system.expectNothingAboutPosting(page, cast.posting(posting));
  },
);

// UC-14 extension 3a

When("{string} asks to review the applications to {string}", async ({ page, cast }, _recruiter: string, posting: string) => {
  await system.openApplicantsOf(page, cast.posting(posting));
});

Then("{string} is told that {string} has no applications", async ({ page }, _recruiter: string, _posting: string) => {
  await system.expectNoApplications(page);
});

// UC-14 extension *a: an application of another organization

When(
  "{string} asks for the application of {string} to {string}",
  async ({ page, request, cast }, asker: string, applicant: string, posting: string) => {
    await system.openApplicationByAddress(page, request, cast, cast.person(asker), cast.person(applicant), cast.posting(posting));
  },
);

Then("{string} is told that the application was not found", async ({ page, cast }, asker: string) => {
  await system.expectApplicationNotFound(page, cast.person(asker));
});

Then("{string} is shown nothing about {string}", async ({ page, cast }, _recruiter: string, applicant: string) => {
  await system.expectNothingAboutPerson(page, cast.person(applicant));
});

// UC-14 steps 5-7 and extension 5b: moving an application along the fixed pipeline

Given(
  "the application of {string} to {string} has reached Interview",
  async ({ request, cast }, applicant: string, posting: string) => {
    await system.moveToInterviewByApi(request, cast, cast.person(applicant), cast.posting(posting));
  },
);

When(
  "{string} moves the application to {word} with the note {string}",
  async ({ page }, _recruiter: string, stage: string, note: string) => {
    await system.moveOnScreen(page, stage, note);
  },
);

Then("{string} is shown the note {string} on the stage change", async ({ page }, _recruiter: string, note: string) => {
  await system.expectNoteOnLastStageChange(page, note);
});

Then(
  "{string} is shown the application at {word} and nothing of the note {string}",
  async ({ request, cast }, applicant: string, stage: string, note: string) => {
    await system.expectApplicantSeesStageNotNote(request, cast, cast.person(applicant), stage, note);
  },
);

Then("{string} is offered no move to another stage", async ({ page }, _recruiter: string) => {
  await system.expectNoMoveOffered(page);
});

// UC-14 extension 5a and 6a: rejecting an application

When(
  "{string} rejects the application with the reason {string} and the comment {string}",
  async ({ page }, _recruiter: string, reason: string, comment: string) => {
    await system.rejectApplicationOnScreen(page, reason, comment);
  },
);

When("{string} rejects the application with the reason {string}", async ({ page }, _recruiter: string, reason: string) => {
  await system.rejectApplicationOnScreen(page, reason);
});

Then("{string} is shown that the application is rejected", async ({ page }, _recruiter: string) => {
  await system.expectRejectedOnScreen(page);
});

Then(
  "{string} is shown the application as rejected at {word} with the reason {string}",
  async ({ request, cast }, applicant: string, stage: string, reason: string) => {
    await system.expectApplicantSeesRejection(request, cast, cast.person(applicant), cast.onlyPosting(), stage, reason);
  },
);

Given(
  "{string} moves the application of {string} to Screening",
  async ({ request, cast }, colleague: string, applicant: string) => {
    await system.colleagueMovesToScreeningByApi(request, cast, cast.person(colleague), cast.person(applicant), cast.onlyPosting());
  },
);

Then(
  "{string} is shown that the application is at {word} and was not rejected",
  async ({ page }, _recruiter: string, stage: string) => {
    await system.expectStillAtAndNotRejected(page, stage);
  },
);

// UC-14 extension 5d: moving several applications together

Given("{string} has the applicants of {string} in view", async ({ page, cast }, _recruiter: string, posting: string) => {
  await system.openApplicantsOf(page, cast.posting(posting));
});

When(
  "{string} moves the applications of {string} and {string} together to {word}",
  async ({ page, cast }, _recruiter: string, first: string, second: string, stage: string) => {
    await system.moveSeveralOnScreen(page, [cast.person(first), cast.person(second)], stage);
  },
);

Then("{string} is told that the application of {string} could not be moved", async ({ page, cast }, _recruiter: string, applicant: string) => {
  await system.expectCouldNotMove(page, cast.person(applicant));
});

Then("{string} is shown the application at {word}", async ({ request, cast }, applicant: string, stage: string) => {
  await system.expectApplicantSeesStage(request, cast, cast.person(applicant), stage);
});

// UC-14 extension 5c: recording an interview and its outcome

Given(
  "the application of {string} to {string} is at the Interview stage",
  async ({ request, cast }, applicant: string, posting: string) => {
    await system.moveToInterviewByApi(request, cast, cast.person(applicant), cast.posting(posting));
  },
);

Given("{string} has recorded two interviews", async ({ page, request, cast }, recruiter: string) => {
  await system.recordInterviewsByApi(page, request, cast, cast.person(recruiter), 2);
  await page.reload();
});

When(
  "{string} records an interview with the format {string} and the location {string}",
  async ({ page }, _recruiter: string, format: string, location: string) => {
    await system.recordInterviewOnScreen(page, format, location);
  },
);

When(
  "{string} records the outcome {string} with the notes {string}",
  async ({ page, cast }, _recruiter: string, outcome: string, notes: string) => {
    cast.lastNotes = notes;
    await system.recordOutcomeOnScreen(page, outcome, notes);
  },
);

Then("{string} is shown the interview with the outcome {string}", async ({ page }, _recruiter: string, outcome: string) => {
  await system.expectRoundWithOutcome(page, outcome);
});

Then(
  "{string} is shown the interview with the format {string} and the location {string}",
  async ({ request, cast }, applicant: string, format: string, location: string) => {
    await system.expectApplicantSeesInterview(request, cast, cast.person(applicant), cast.onlyPosting(), format, location);
  },
);

Then("{string} is not shown the outcome or the notes", async ({ request, cast }, applicant: string) => {
  await system.expectApplicantSeesNoOutcome(request, cast, cast.person(applicant), cast.onlyPosting());
});

Then("{string} is not offered another interview to record", async ({ page }, _recruiter: string) => {
  await system.expectNoInterviewOffered(page);
});

// UC-04 Apply for Job

Given("an applicant {string} with a resume on file is logged in", async ({ page, request, cast }, alias: string) => {
  await system.registerWithResumeByApi(request, cast, cast.person(alias));
  await system.logInOnScreen(page, cast.person(alias));
});

Given("an applicant {string} with a resume on file", async ({ request, cast }, alias: string) => {
  await system.registerWithResumeByApi(request, cast, cast.person(alias));
});

Given("{string} has {int} active applications", async ({ request, cast }, alias: string, count: number) => {
  await system.activeApplicationsByApi(request, cast, cast.person(alias), count);
});

When("{string} asks to apply to {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.askToApply(page, cast.posting(posting));
});

When("{string} confirms the application, knowing it cannot be edited", async ({ page }, _alias: string) => {
  await system.confirmApplication(page);
});

When("{string} cancels the application to {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.cancelApplication(page, cast.posting(posting));
});

When("{string} logs in to apply", async ({ page, cast }, alias: string) => {
  await system.logInToApply(page, cast.person(alias));
});

When("{string} adds a resume and comes back to applying to {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.addResumeFromApplication(page, cast.posting(posting));
});

// Another person acts while the first one is on the posting or its form: through the backend, as from
// another browser
When("{string} closes {string} meanwhile", async ({ request, cast }, _recruiter: string, posting: string) => {
  await system.closeByApi(request, cast, cast.posting(posting));
});

When("{string} applies to {string} meanwhile", async ({ request, cast }, alias: string, posting: string) => {
  await system.applyAgainByApi(request, cast, cast.person(alias), cast.posting(posting));
});

Then(
  /^"(.*)" is shown "(.*)", the contact details, the resume on file and (\d) of 5 active applications$/,
  async ({ page, cast }, alias: string, posting: string, active: string) => {
    await system.expectApplicationSummary(page, cast.posting(posting), cast.person(alias), Number(active));
  },
);

Then(
  /^"(.*)" is told the application is submitted, with (\d) of 5 active applications$/,
  async ({ page }, _alias: string, active: string) => {
    await system.expectSubmitted(page, Number(active));
  },
);

Then(
  /^"(.*)" has an application to "(.*)" at (Applied|Screening|Interview|Offer)$/,
  async ({ request, cast }, alias: string, posting: string, stage: string) => {
    const applications = await system.applicationsTo(request, cast, cast.person(alias), cast.posting(posting));
    expect(applications.map((application) => application.applicationStatus)).toEqual([stage.toUpperCase()]);
  },
);

Then("{string} has no application to {string}", async ({ request, cast }, alias: string, posting: string) => {
  expect(await system.applicationsTo(request, cast, cast.person(alias), cast.posting(posting))).toEqual([]);
});

Then("{string} can still apply to {string}", async ({ request, cast }, alias: string, posting: string) => {
  expect(await system.applicationRefusalOf(request, cast, cast.person(alias), cast.posting(posting))).toBeNull();
});

// Not only the screens: the backend itself takes no such application
Then("the system takes no application from {string} to {string}", async ({ request, cast }, alias: string, posting: string) => {
  const answer = await system.applicationAnswer(request, cast, cast.person(alias), cast.posting(posting));
  expect(answer.status()).toBeGreaterThanOrEqual(400);
});

Then("{string} is asked to log in or register before applying", async ({ page }, _alias: string) => {
  await system.expectAskedToLogInToApply(page);
});

Then("{string} is back at {string} and offered to apply", async ({ page, cast }, _alias: string, posting: string) => {
  await system.expectOfferedToApplyTo(page, cast.posting(posting));
});

Then("{string} is told that only applicant accounts can apply", async ({ page }, _alias: string) => {
  await system.expectOnlyApplicantsApply(page);
});

Then("{string} is told that {string} no longer accepts applications", async ({ page }, _alias: string, _posting: string) => {
  await system.expectNoLongerAccepting(page);
});

Then("{string} is told that a resume is required to apply", async ({ page }, _alias: string) => {
  await system.expectResumeRequired(page);
});

Then(
  "{string} is told that 5 applications is the most at once and that a slot frees up when one is withdrawn or ends",
  async ({ page }, _alias: string) => {
    await system.expectLimitReached(page);
  },
);

Then("{string} is shown the {int} active applications", async ({ page, cast }, _alias: string, count: number) => {
  await system.expectActiveApplicationsListed(page, cast, count);
});

Then(
  /^"(.*)" is told of the application to "(.*)" at (Applied|Screening|Interview|Offer), as a posting takes one application$/,
  async ({ page }, _alias: string, _posting: string, stage: string) => {
    await system.expectAlreadyApplied(page, stage);
  },
);

// UC-05 Track Application Status

Given(/^"(.*)" has withdrawn the application to "(.*?)"(?: in another session)?$/, async ({ request, cast }, alias: string, posting: string) => {
  await system.withdrawByApi(request, cast, cast.person(alias), cast.posting(posting));
});

Given(
  "{string} has moved the application of {string} to {string} to Screening with the note {string}",
  async ({ request, cast }, _recruiter: string, applicant: string, posting: string, note: string) => {
    await system.moveToScreeningByApi(request, cast, cast.person(applicant), cast.posting(posting), note);
  },
);

When("{string} asks to see the applications", async ({ page }, _alias: string) => {
  await system.openApplications(page);
});

When(/^"(.*)" asks to see only the (active|terminal) applications$/, async ({ page }, _alias: string, only: "active" | "terminal") => {
  await system.openApplications(page, only);
});

When("{string} asks for the history of the application to {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.openApplicationHistory(page, cast.posting(posting));
});

Then("{string} is shown {int} of 5 active applications in use", async ({ page }, _alias: string, active: number) => {
  await system.expectActiveCount(page, active);
});

Then("{string} is listed before {string}", async ({ page, cast }, first: string, then: string) => {
  await system.expectListedFirst(page, cast.posting(first), cast.posting(then));
});

Then(
  /^"(.*)" is listed with its organization, the date applied, the date of the last change and the stage (Applied|Screening|Interview|Offer|Withdrawn)$/,
  async ({ page, cast }, posting: string, stage: string) => {
    await system.expectListedWith(page, cast.posting(posting), stage);
  },
);

Then("{string} is not listed", async ({ page, cast }, posting: string) => {
  await system.expectNotListed(page, cast.posting(posting));
});

Then("{string} is told that there are no applications yet", async ({ page }, _alias: string) => {
  await system.expectNoApplicationsYet(page);
});

Then("{string} is offered to search the job postings", async ({ page }, _alias: string) => {
  await system.expectOfferedToSearchPostings(page);
});

Then(
  /^"(.*)" is shown the stages ((?:Applied|Screening|Interview|Offer)(?:, (?:Applied|Screening|Interview|Offer))*), each with the date it was entered$/,
  async ({ page }, _alias: string, stages: string) => {
    await system.expectStagesEntered(page, stages.split(", "));
  },
);

Then("{string} is shown nothing of the note {string}", async ({ page }, _alias: string, note: string) => {
  await system.expectNoteNotShown(page, note);
});

Then("{string} is offered to withdraw the application and never to edit it", async ({ page }, _alias: string) => {
  await system.expectOfferedWithdrawOnly(page);
});

Then("{string} is shown the date the application was withdrawn", async ({ page }, _alias: string) => {
  await system.expectWithdrawnOnADate(page);
});

Then("{string} is offered no further action on the application", async ({ page }, _alias: string) => {
  await system.expectNoActionOffered(page);
});

// UC-06 Withdraw Application

When("{string} asks to withdraw the application to {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.askToWithdraw(page, cast.posting(posting));
});

// No change of a submitted application is offered anywhere, so asking for one ends where a withdrawal starts
When("{string} asks to change the application to {string}", async ({ page, cast }, _alias: string, posting: string) => {
  await system.openApplicationHistory(page, cast.posting(posting));
});

When("{string} withdraws it, giving the reason {string}", async ({ page }, _alias: string, reason: string) => {
  await system.confirmWithdrawal(page, reason);
});

When("{string} goes back without withdrawing", async ({ page }, _alias: string) => {
  await system.goBackFromWithdrawal(page);
});

Then(
  /^"(.*)" is shown "(.*)", its organization and the stage (Applied|Screening|Interview), and told that withdrawing is final and the posting cannot be applied to again$/,
  async ({ page, cast }, _alias: string, posting: string, stage: string) => {
    await system.expectWithdrawalPrompt(page, cast.posting(posting), stage);
  },
);

Then(
  /^"(.*)" is told the application is withdrawn, with (\d) of 5 active applications$/,
  async ({ page }, _alias: string, active: string) => {
    await system.expectWithdrawnWithCount(page, Number(active));
  },
);

Then(
  "{string} still has the application of {string} to {string}, as withdrawn on a recorded date",
  async ({ request, cast }, _recruiter: string, applicant: string, posting: string) => {
    await system.expectRecruitersSeeWithdrawn(request, cast, cast.person(applicant), cast.posting(posting));
  },
);

Then(
  /^"(.*)" is told that the application is already (Withdrawn|Rejected) and can no longer be withdrawn$/,
  async ({ page }, _alias: string, stage: string) => {
    await system.expectNotWithdrawable(page, stage);
  },
);

Then(
  "the application of {string} to {string} was withdrawn only once",
  async ({ request, cast }, applicant: string, posting: string) => {
    expect(await system.withdrawalsOf(request, cast, cast.person(applicant), cast.posting(posting))).toBe(1);
  },
);

Then("{string} cannot apply to {string} again, because a posting takes one application", async ({ request, cast }, alias: string, posting: string) => {
  const refusal = await system.applicationRefusalOf(request, cast, cast.person(alias), cast.posting(posting));
  expect(refusal?.reason).toBe("ALREADY_APPLIED");
});

Then("{string} is told that a submitted application cannot be edited, only withdrawn", async ({ page }, _alias: string) => {
  await system.expectCannotBeEdited(page);
});

// UC-08 Register Recruiter and Organization

Given(
  "a recruiter {string} of the approved organization {string}",
  async ({ request, cast }, alias: string, organization: string) => {
    const registered = cast.organization(organization);
    await system.registerRecruiterByApi(request, cast, cast.withWorkEmail(alias, registered.domain), registered, true);
  },
);

Given(
  /^a recruiter "([^"]*)" of a new organization "([^"]*)" has registered and confirmed (?:the|a) work email( at another domain)?$/,
  async ({ request, cast }, alias: string, organization: string, elsewhere?: string) => {
    const registered = cast.organization(organization);
    const recruiter = cast.withWorkEmail(alias, elsewhere ? "mail.example" : registered.domain);
    await system.registerRecruiterByApi(request, cast, recruiter, registered, false);
  },
);

When(
  /^"(.*)" registers as a recruiter of (?:a new|the) organization "(.*)", with a work email (at its website|at another domain)$/,
  async ({ page, cast }, alias: string, organization: string, where: string) => {
    const registering = cast.organization(organization);
    const recruiter = cast.withWorkEmail(alias, where === "at its website" ? registering.domain : "mail.example");
    await system.registerRecruiterOnScreen(page, recruiter, registering);
  },
);

When(
  "{string} registers as a recruiter with no job title and a password that does not meet the policy",
  async ({ page, cast }, alias: string) => {
    const registering = cast.organization(`${alias}'s company`);
    await system.registerRecruiterWithoutJobTitleAndWeakPassword(page, cast.withWorkEmail(alias, registering.domain), registering);
  },
);

When("a visitor registers as a recruiter with the email address of {string}", async ({ page, cast }, alias: string) => {
  await system.registerRecruiterWithTheEmailOf(page, cast.person(alias), cast.organization(`${alias}'s company`));
});

When("{string} opens the verification link", async ({ page }, _alias: string) => {
  await system.openVerificationLink(page);
});

When("{string} asks to join {string} instead", async ({ page }, _alias: string, _organization: string) => {
  await system.askToJoinInstead(page);
});

// The password is right, so only the pending request stands between the recruiter and a session
When(/^"(.*)" tries to log in(?: before the request is approved)?$/, async ({ page, cast }, alias: string) => {
  const recruiter = cast.person(alias);
  await system.tryToLogIn(page, recruiter.email, recruiter.password);
});

Then("{string} is asked to confirm the work email", async ({ page }, _alias: string) => {
  await system.expectAskedToConfirmEmail(page);
});

Then("{string} is told that the request is under review", async ({ page }, _alias: string) => {
  await system.expectRequestUnderReview(page);
});

Then(
  "{string} is told that the request is under review and recruiter functions wait for its approval",
  async ({ page }, _alias: string) => {
    await system.expectPendingLogInRefused(page);
  },
);

Then("the registration is refused because the job title is missing", async ({ page }) => {
  await system.expectJobTitleRefused(page);
});

Then(
  "{string} is told that {string} is already registered and offered to ask to join it",
  async ({ page, cast }, _alias: string, organization: string) => {
    await system.expectOrganizationRegistered(page, cast.organization(organization));
  },
);

const REQUEST_TYPES = {
  "for a new organization": "NEW_RECRUITER_NEW_ORGANIZATION",
  "to join": "NEW_RECRUITER_EXISTING_ORGANIZATION",
  "to join, as an additional organization,": "ADDITIONAL_ORGANIZATION",
  "for an additional new organization": "ADDITIONAL_NEW_ORGANIZATION",
} as const;
const KINDS = `(${Object.keys(REQUEST_TYPES).join("|")})`;

Then(
  new RegExp(`^the administrator has the request of "(.*)" ${KINDS} "(.*)" waiting for approval(, flagged for closer review)?$`),
  async ({ request, cast }, alias: string, kind: keyof typeof REQUEST_TYPES, organization: string, flagged?: string) => {
    const requests = await system.recruiterRequestsOf(request, cast, cast.person(alias), cast.organization(organization));
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ requestType: REQUEST_TYPES[kind], organizationName: cast.organization(organization).name });
    expect(Boolean(requests[0].reviewFlag)).toBe(Boolean(flagged));
  },
);


// UC-09 Join Additional Organization

Given("{string} has asked to join {string}", async ({ request, cast }, alias: string, organization: string) => {
  await system.askToJoinByApi(request, cast, cast.person(alias), cast.organization(organization));
});

When("{string} looks up the organization {string}", async ({ page, cast }, _alias: string, organization: string) => {
  await system.lookUpOrganization(page, cast.organization(organization));
});

When(
  /^"(.*)" asks to join "(.*)" as "(.*)", because "(.*)"$/,
  async ({ page, cast }, _alias: string, organization: string, role: string, justification: string) => {
    await system.askToJoinOnScreen(page, cast.organization(organization), role, justification);
  },
);

When(
  /^"(.*)" registers the new organization "(.*)" to join it as "(.*)", because "(.*)"$/,
  async ({ page, cast }, _alias: string, organization: string, role: string, justification: string) => {
    await system.registerOrganizationToJoin(page, cast.organization(organization), role, justification);
  },
);

When("{string} cancels the request to join {string}", async ({ page, cast }, _alias: string, organization: string) => {
  await system.cancelRequestOnScreen(page, cast.organization(organization));
});

Then("{string} is shown the website of {string}", async ({ page, cast }, _alias: string, organization: string) => {
  await system.expectOrganizationSummary(page, cast.organization(organization));
});

Then(
  /^"(.*)" is listed as (Active|Pending) among the memberships of "(.*)"$/,
  async ({ page, cast }, organization: string, status: "Active" | "Pending", _alias: string) => {
    await system.expectMembership(page, cast.organization(organization), status);
  },
);

Then("{string} is not listed among the memberships of {string}", async ({ page, cast }, organization: string, _alias: string) => {
  await system.expectNoMembership(page, cast.organization(organization));
});

Then(
  "{string} is told that it already belongs to {string}",
  async ({ page, cast }, _alias: string, organization: string) => {
    await system.expectMembershipNotice(page, `You already belong to ${cast.organization(organization).name}.`);
  },
);

Then(
  "{string} is told that a request to join {string} is already pending",
  async ({ page, cast }, _alias: string, organization: string) => {
    await system.expectMembershipNotice(page, `You already asked to join ${cast.organization(organization).name}. Status: Pending.`);
  },
);

Then(
  "the administrator has no request of {string} to join {string}",
  async ({ request, cast }, alias: string, organization: string) => {
    expect(await system.recruiterRequestsOf(request, cast, cast.person(alias), cast.organization(organization))).toEqual([]);
  },
);

// UC-10 Approve Recruiter/Organization Request

Given(
  /^the request of "(.*)" for "(.*)" has been approved(?: in another session)?$/,
  async ({ request, cast }, alias: string, organization: string) => {
    await system.approveRequestByApi(request, cast, cast.person(alias), cast.organization(organization));
  },
);

Given(
  "a recruiter {string} of a new organization {string} at the website of {string} has registered and confirmed the work email",
  async ({ request, cast }, alias: string, organization: string, other: string) => {
    const registered = cast.organizationAtWebsiteOf(organization, other);
    await system.registerRecruiterByApi(request, cast, cast.withWorkEmail(alias, registered.domain), registered, false);
  },
);

When("the administrator opens the recruiter requests", async ({ page }) => {
  await system.openRecruiterRequests(page);
});

When("{string} asks to review the recruiter requests", async ({ page }, _alias: string) => {
  await system.openRecruiterRequests(page);
});

When("the administrator selects the request of {string} for {string}", async ({ page, cast }, alias: string, organization: string) => {
  await system.selectRequestOnScreen(page, cast.person(alias), cast.organization(organization));
});

When("the administrator approves the request", async ({ page }) => {
  await system.approveRequestOnScreen(page);
});

When("the administrator approves the membership in the registered {string} instead", async ({ page, cast }, organization: string) => {
  await system.approveMembershipInsteadOnScreen(page, cast.organization(organization));
});

When("the administrator denies the request without a reason", async ({ page }) => {
  await system.denyRequestOnScreen(page, "");
});

When("the administrator denies the request with the reason {string}", async ({ page }, reason: string) => {
  await system.denyRequestOnScreen(page, reason);
});

When("the administrator asks for more information: {string}", async ({ page }, question: string) => {
  await system.askForInformationOnScreen(page, question);
});

When("the administrator logs out", async ({ page }) => {
  await system.logOutOnScreen(page);
});

When("{string} views the organizations they recruit for", async ({ page }, _alias: string) => {
  await system.openMemberships(page);
});

Then(
  new RegExp(`^the request of "(.*)" ${KINDS} "(.*)" is listed with its submission date(, flagged for closer review)?$`),
  async ({ page, cast }, alias: string, kind: keyof typeof REQUEST_TYPES, organization: string, flagged?: string) => {
    await system.expectRequestListed(page, cast.person(alias), cast.organization(organization), REQUEST_TYPES[kind], Boolean(flagged));
  },
);

Then(
  "the request of {string} for {string} is listed before the request of {string} for {string}",
  async ({ page, cast }, first: string, firstOrganization: string, second: string, secondOrganization: string) => {
    await system.expectRequestListedBefore(
      page,
      [cast.person(first), cast.organization(firstOrganization)],
      [cast.person(second), cast.organization(secondOrganization)],
    );
  },
);

Then(
  "the administrator is shown the work email, job title and memberships of {string} and the website of {string}",
  async ({ page, cast }, alias: string, organization: string) => {
    await system.expectRequestDetails(page, cast.person(alias), cast.organization(organization));
  },
);

Then(
  "the administrator is back at the recruiter requests, without the request of {string} for {string}",
  async ({ page, cast }, alias: string, organization: string) => {
    await system.expectBackAtRequestsWithout(page, cast.person(alias), cast.organization(organization));
  },
);

Then(
  "the request of {string} for {string} is still waiting, marked as information requested",
  async ({ page, cast }, alias: string, organization: string) => {
    await system.expectInformationRequested(page, cast.person(alias), cast.organization(organization));
  },
);

Then("the administrator is told that a reason is required", async ({ page }) => {
  await system.expectReasonRequired(page);
});

Then(
  "the administrator is offered to approve the membership in the registered {string} instead",
  async ({ page, cast }, organization: string) => {
    await system.expectMembershipInsteadOffered(page, cast.organization(organization));
  },
);

Then("the administrator is told that the request is already approved and nothing changes", async ({ page }) => {
  await system.expectAlreadyDecided(page, "Approved");
});

Then("{string} is told that the request was denied because {string}", async ({ page }, _alias: string, reason: string) => {
  await system.expectDeniedLogIn(page, reason);
});

Then("{string} is told that the administrator asks {string}", async ({ page }, _alias: string, question: string) => {
  await system.expectAskedLogIn(page, question);
});

Then("{string} is a registered organization", async ({ request, cast }, organization: string) => {
  expect(await system.registeredOrganizationsNamed(request, cast.organization(organization))).toBe(1);
});

Then("{string} is not a registered organization", async ({ request, cast }, organization: string) => {
  expect(await system.registeredOrganizationsNamed(request, cast.organization(organization))).toBe(0);
});

Then("the name {string} is free for a new organization", async ({ request, cast }, organization: string) => {
  expect(await system.nameFreeForNewOrganization(request, cast, cast.organization(organization))).toBeTruthy();
});

Then("{string} is refused because only an administrator reviews recruiter requests", async ({ page, request, cast }, alias: string) => {
  await system.expectOnlyAdministratorReviewsRequests(page);
  expect(await system.recruiterRequestsAnswerFor(request, cast, cast.person(alias))).toBe(403);
});
