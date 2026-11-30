# User scenarios

Acceptance scenarios for UC-01 Search Job Postings, UC-02 Register as Applicant, UC-03 Update
Applicant Profile, UC-04 Apply for Job, UC-05 Track Application Status, UC-06 Withdraw Application, UC-08 Register Recruiter and Organization, UC-09 Join Additional Organization, UC-10 Approve Recruiter/Organization Request, UC-11 Create Job Posting, UC-12 Approve Job Posting, UC-14 Screen Applications (steps
1-7 and extensions 3a, 5a to 5d, 6a and \*a) and Log In, written in Gherkin (`.feature` files) and run as end-to-end tests with
[playwright-bdd](https://github.com/vitalets/playwright-bdd). Every scenario comes from a use case in
[use-cases.md](../use-cases.md), its main success scenario or one of its extensions, and names the item
of the course's minimum scope for the final iteration that it shows, where it has one. The owner of another use case adds
its scenarios the same way; the `user-scenario` skill (`.claude/skills/user-scenario/`) writes or audits
them in this order.

The style follows Dave Farley's acceptance tests: a scenario says **what** the system does, in the words
of the use case, never **how** a screen does it, so it stays true when the screens change.

## Run them

```bash
cd app/frontend
npm run test:e2e                                          # with all end-to-end tests
npx bddgen && npx playwright test --project=scenarios     # only the scenarios
npx bddgen && npx playwright test --project=scenarios --grep @UC-02          # one use case
npx bddgen && npx playwright test --project=scenarios --grep @scope-applicant-1   # one minimum-scope item
```

`bddgen` turns the `.feature` files into Playwright tests in `app/frontend/.features-gen/` (not committed).
They run in their own Playwright project, `scenarios`, at laptop width only, against a backend on a fresh
database, like the other end-to-end tests. A scenario passes when every `Then` holds. Each one can also be walked by hand on the running app.

## How it is built

Three layers, as in Farley's model:

| Layer | Where | Knows |
| --- | --- | --- |
| Scenarios | `spec/user-scenarios/*.feature` | The use cases' language only |
| DSL: the step definitions, the scenarios' vocabulary | [app/frontend/e2e/scenarios/dsl.ts](../../app/frontend/e2e/scenarios/dsl.ts) | What each step means, in calls to the driver |
| Driver | [app/frontend/e2e/scenarios/driver.ts](../../app/frontend/e2e/scenarios/driver.ts) | The screens, their wording and the backend's addresses |

The DSL only calls the driver; they hold no addresses, labels or wording. When a screen changes
its wording, only the driver changes. When a use case changes, its scenarios change, and the steps only
if new words are needed.

**Isolation.** Every scenario creates its own people and postings in its `Given` steps. The driver gives
each alias ("Sam", "Cloud Developer") this run's suffix, so scenarios never meet each other's data and
can run in parallel and again on the same database. Two exceptions: `a recruiter "Riley" with an active
account` is the demo recruiter Riley Chen, because a recruiter of one's own takes UC-08 and UC-10 to set
up (the UC-08 scenarios do it, through `registerRecruiterByApi`), and `the administrator` is the demo
administrator Avery Morgan, because no use case creates one (`config/DemoUsers.java`).

## How a scenario is written

One scenario per file. Copy an existing one, such as
[applicant-1-register-email-taken.feature](applicant-1-register-email-taken.feature).

```gherkin
# UC-02 extension 2b; minimum scope Applicant 1, meaningful errors
@UC-02 @extension-2b @scope-applicant-1 @meaningful-errors
Feature: UC-02 Register as Applicant

  Scenario: Registration is refused when an account already exists for the email
    Given an applicant "Sam" is registered
    When a visitor registers as an applicant with the email address of "Sam"
    Then the registration is refused because an account already exists for that email
    ...
```

- **File name:** `role-n-what.feature` for a use case's main success scenario and `role-n-what-outcome.feature`
  for one of its extensions. The role is `applicant`, `recruiter` or `administrator`, and `n` is the number
  of the minimum-scope item it shows. Lower case, words joined by hyphens.
- **First line:** a comment with the use case's steps or extension and the minimum-scope item.
- **Tags:** the use case (`@UC-02`, `@Log-In`), the steps (`@main-success-scenario`, `@extension-2b`), the
  item (`@scope-applicant-1`), and any system-wide requirement shown (`@validation`, `@meaningful-errors`,
  `@permissions`, `@authentication`).
- **Feature:** the use case's number and name. **Scenario:** the outcome, as a sentence.
- **Steps:** domain language only, what a person achieves and what the system decides. No buttons, fields,
  page titles, addresses or exact messages: those belong in the driver.
  - Names are always in quotes (`"Sam"`), so one step definition serves every scenario.
  - Reuse a step from `dsl.ts` before writing a new one; a new step is one line there that calls the driver.
  - `Given` creates the data; each `Then` is an outcome the use case requires, including what must not
    happen ("no account exists for ..."), and may check its postconditions after the last step (the
    account works when logging in again).
  - One scenario, one outcome: the main success scenario, or one extension. Extensions that end in the
    same outcome of the same request may share a scenario, tagged with each (2a and 2c: one refused
    registration). An extension with several cases (2a: a field missing, malformed, or no last name)
    shows one; the others are listed under Coverage.
- Write the wording yourself; do not copy text from course pages.
- When a use case or a screen changes, update its scenarios, steps or driver in the same pull request.

## Scenarios

| Scenario | Use case and minimum scope |
| --- | --- |
| [A visitor registers as an applicant and is logged in at once](applicant-1-register.feature) | UC-02 main success scenario, steps 1-3; minimum scope Applicant 1 |
| [A registration with no last name and a weak password is refused on both, nothing is saved, and the corrected registration succeeds](applicant-1-register-fields-wrong.feature) | UC-02 extensions 2a and 2c; minimum scope Applicant 1, input validation |
| [Registration is refused when an account already exists for the email](applicant-1-register-email-taken.feature) | UC-02 extension 2b; minimum scope Applicant 1, meaningful errors |
| [A visitor who wants a recruiter account is handed to recruiter and organization registration](applicant-1-register-recruiter-instead.feature) | UC-02 extension 1a, which continues in UC-08; minimum scope Applicant 1 |
| [An applicant logs in and gets an applicant session](applicant-2-log-in.feature) | Log In; minimum scope Applicant 2 |
| [A wrong password and an unknown email are refused alike](applicant-2-log-in-wrong-password.feature) | Log In: an unknown email and a wrong password get the same answer; minimum scope Applicant 2, meaningful errors |
| [Five failed log-ins lock the account, even against the right password](applicant-2-log-in-locked.feature) | Log In: five failed attempts in 15 minutes lock the account for 15 minutes (A15); minimum scope Applicant 2 |
| [An applicant cannot review job postings, which only an administrator does](applicant-2-log-in-other-roles-pages.feature) | Log In: the role decides what the user can reach; minimum scope Applicant 2, permissions by role |
| [An applicant's changed profile details are kept](applicant-3-view-and-update-profile.feature) | UC-03 main success scenario, steps 1-4; minimum scope Applicant 3 |
| [A malformed phone number is refused, the saved profile is kept, and the corrected number is saved](applicant-3-update-profile-phone-wrong.feature) | UC-03 extension 4a; minimum scope Applicant 3, input validation |
| [A visitor finds the open postings that match a keyword](applicant-4-search-jobs.feature) | UC-01 main success scenario, steps 1-2; minimum scope Applicant 4 |
| [A search that matches nothing says no posting matches](applicant-4-search-jobs-no-match.feature) | UC-01 extension 2b; minimum scope Applicant 4, meaningful errors |
| [A visitor views an open posting's details without logging in](applicant-5-view-job-details.feature) | UC-01 step 2, the details of a posting, shown on its own page (UC-04 step 1); minimum scope Applicant 5 |
| [An applicant with no resume puts one on file](applicant-7-upload-resume.feature) | UC-03 main success scenario, steps 5-6; minimum scope Applicant 7 (UC-04 sends a copy of this resume with each application) |
| [A resume that is not a PDF or DOCX is refused, the current resume is kept, and another file replaces it](applicant-7-upload-resume-wrong-file.feature) | UC-03 extension 6a; minimum scope Applicant 7, input validation |
| [An applicant deletes the resume on file and then cannot apply without one](applicant-7-delete-resume.feature) | UC-03 extension 5a |
| [An applicant applies to an open posting with the resume on file and is told how many applications are active](applicant-6-apply.feature) | UC-04 main success scenario, steps 1-7; minimum scope Applicant 6 |
| [A visitor who asks to apply is asked to log in first, and after logging in comes back to the same posting](applicant-6-apply-not-logged-in.feature) | UC-04 extension 1a; minimum scope Applicant 6, authentication |
| [A recruiter who asks to apply is told that only applicants apply, and the system takes no application from them](applicant-6-apply-recruiter.feature) | UC-04 extension 1b; minimum scope Applicant 6, permissions by role |
| [A posting that closed after the applicant opened it no longer takes applications](applicant-6-apply-posting-closed.feature) | UC-04 extension 1c; minimum scope Applicant 6, meaningful errors |
| [An applicant with no resume is sent to add one and then applies to the same posting](applicant-6-apply-no-resume.feature) | UC-04 extension 2a; minimum scope Applicant 6 and 7 |
| [An applicant with 5 active applications cannot apply to another and is shown how a slot frees up](applicant-6-apply-limit-reached.feature) | UC-04 extension 2b; minimum scope Applicant 6, meaningful errors |
| [An applicant who cancels the application saves nothing and can still apply later](applicant-6-apply-cancelled.feature) | UC-04 extension 3b; minimum scope Applicant 6 |
| [A posting that closes while the applicant is confirming refuses the application](applicant-6-apply-closed-while-applying.feature) | UC-04 extension 4a; minimum scope Applicant 6, meaningful errors |
| [An application that becomes the sixth while the applicant is confirming is refused](applicant-6-apply-limit-reached-while-applying.feature) | UC-04 extension 4b; minimum scope Applicant 6, meaningful errors |
| [An applicant who already applied to a posting is told the stage of that application and cannot apply again](applicant-6-apply-already-applied.feature) | UC-04 extension 4c; minimum scope Applicant 6, meaningful errors |
| [An applicant sees every application, active ones first, with the count of active applications in use](applicant-8-view-applications.feature) | UC-05 main success scenario, steps 1-2; minimum scope Applicant 8 |
| [An applicant sees the stages an application went through, without the recruiter's note, and is offered only to withdraw it](applicant-8-view-application-history.feature) | UC-05 main success scenario, steps 3-5, and extension 5a; minimum scope Applicant 8, permissions by role |
| [An applicant with no applications is told so and sent to the job postings](applicant-8-view-applications-none.feature) | UC-05 extension 2a; minimum scope Applicant 8, meaningful errors |
| [An applicant lists only the active or only the terminal applications](applicant-8-view-applications-filtered.feature) | UC-05 extension 2b; minimum scope Applicant 8 |
| [A withdrawn application shows the date it was withdrawn and offers no further action](applicant-8-view-application-withdrawn.feature) | UC-05 extension 4c; minimum scope Applicant 8 |
| [An application of another applicant is reported as not found and nothing of it is shown](applicant-8-view-application-not-found.feature) | UC-05 extension \*a, the answer "not found"; minimum scope Applicant 8, permissions by role |
| [An applicant withdraws an application with a reason, frees its slot and cannot apply to the posting again](applicant-9-withdraw.feature) | UC-06 main success scenario, steps 1-7; minimum scope Applicant 9 |
| [An applicant who wants to change a submitted application is told it can only be withdrawn](applicant-9-withdraw-instead-of-change.feature) | UC-06 extension 1a; minimum scope Applicant 9 |
| [An applicant who goes back from withdrawing keeps the application as it was](applicant-9-withdraw-cancelled.feature) | UC-06 extension 3a; minimum scope Applicant 9 |
| [An application withdrawn in another session while the applicant was confirming is reported as withdrawn and not changed again](applicant-9-withdraw-already-ended.feature) | UC-06 extension 4b, withdrawn in another session; minimum scope Applicant 9, meaningful errors |
| [A visitor registers as a recruiter of a new organization, confirms the work email and the request waits for the administrator](recruiter-register.feature) | UC-08 main success scenario, steps 1-8 |
| [A recruiter whose request is not approved yet is told where it stands and gets no recruiter session](recruiter-register-pending-log-in.feature) | UC-08 extension \*a; permissions by role, authentication |
| [A recruiter registration with no job title and a weak password is refused on both and nothing is sent for review](recruiter-register-fields-wrong.feature) | UC-08 extension 4a; input validation |
| [A recruiter registration is refused when an account already exists for the email](recruiter-register-email-taken.feature) | UC-08 extension 4b; meaningful errors |
| [A visitor who enters an organization that is already registered asks to join it instead](recruiter-register-organization-taken.feature) | UC-08 extension 4c |
| [A work email outside the organization's website is accepted but flagged for the administrator's closer review](recruiter-register-domain-mismatch.feature) | UC-08 extension 4d |
| [An approved recruiter asks to join another registered organization and the request waits for the administrator](recruiter-join-organization.feature) | UC-09 main success scenario, steps 1-8 |
| [A recruiter cancels a pending request to join and it leaves the administrator's queue](recruiter-join-organization-cancelled.feature) | UC-09 extension \*a |
| [A recruiter registers a new organization and asks to join it](recruiter-join-organization-new.feature) | UC-09 extension 3a |
| [A recruiter who asks to join an organization they already belong to is told so](recruiter-join-organization-already-member.feature) | UC-09 extension 6a; meaningful errors |
| [A second request to join an organization shows the pending one and creates nothing new](recruiter-join-organization-already-pending.feature) | UC-09 extension 6b; meaningful errors |
| [The administrator approves a new recruiter's request and the recruiter can recruit for the new organization](administrator-approve-request.feature) | UC-10 main success scenario, steps 1-8 |
| [The administrator denies a request with a reason, and the account and the organization stay inactive](administrator-approve-request-denied.feature) | UC-10 extension 5a |
| [The administrator asks for more information and the request stays waiting, marked as information requested](administrator-approve-request-information.feature) | UC-10 extension 5b |
| [A request for a new organization that duplicates a registered one is approved as a membership in it, and the duplicate is discarded](administrator-approve-request-duplicate.feature) | UC-10 extension 5c |
| [A request decided in another session after the administrator selected it is not decided again](administrator-approve-request-decided-meanwhile.feature) | UC-10 extension 6a |
| [A recruiter cannot see the recruiter requests](administrator-approve-request-refused.feature) | UC-10 special requirement: only the Administrator opens the queue; permissions by role |
| [A recruiter logs in and reaches only the recruiter's work](recruiter-1-log-in.feature) | Log In; minimum scope Recruiter 1 |
| [A recruiter sees every posting of the organization, whatever its status, with its applications at each stage](recruiter-3-view-postings.feature) | UC-14 main success scenario, steps 1-2; minimum scope Recruiter 3 (view own postings), permissions by role |
| [A recruiter reviews one application and sees its resume copy, the applicant's details and its history, and nothing of the applicant's other applications](recruiter-review-application.feature) | UC-14 main success scenario, steps 3-4; minimum-scope item to confirm with Oleg, permissions by role |
| [A posting that took no applications says so](recruiter-review-application-no-applications.feature) | UC-14 extension 3a; minimum-scope item to confirm with Oleg |
| [A recruiter moves an application to the next stage with a note, and the applicant sees the new stage but not the note](recruiter-advance-application.feature) | UC-14 main success scenario, steps 5-7; minimum-scope item to confirm with Oleg, permissions by role |
| [An application at Interview is not offered a move to another stage, because its next step is an offer or a rejection](recruiter-advance-application-at-interview.feature) | UC-14 extension 5b; minimum-scope item to confirm with Oleg, permissions by role |
| [A recruiter rejects an application with a reason and a comment, and the applicant sees the rejection and the reason](recruiter-reject-application.feature) | UC-14 extension 5a; minimum-scope item to confirm with Oleg, permissions by role |
| [An application is not rejected if a colleague moved it since the recruiter opened it](recruiter-reject-application-moved.feature) | UC-14 extension 6a; minimum-scope item to confirm with Oleg |
| [Several applications are moved together, and the one a colleague moved first is reported](recruiter-advance-several-applications.feature) | UC-14 extension 5d; minimum-scope item to confirm with Oleg |
| [A recruiter records an interview, and the applicant sees when and where but never the outcome](recruiter-record-interview.feature) | UC-14 extension 5c; minimum-scope item to confirm with Oleg |
| [A recruiter cannot record a third interview round](recruiter-record-interview-third-round.feature) | UC-14 extension 5c, A13 |
| [An application of another organization is reported as not found and nothing of it is shown](recruiter-review-application-not-found.feature) | UC-14 extension \*a, the answer "not found"; minimum-scope item to confirm with Oleg, permissions by role |
| [The administrator logs in and reaches the posting approval queue](administrator-1-log-in.feature) | Log In: a session with the Administrator role, which UC-12 requires (FR-UC12.1); minimum scope Administrator 1 |
| [A recruiter creates a posting and sends it for approval](recruiter-2-create-posting.feature) | UC-11 main success scenario, steps 1-7; minimum scope Recruiter 2 |
| [A posting saved as a draft is not sent for approval or shown to the public](recruiter-2-create-posting-draft.feature) | UC-11 extension 3b; minimum scope Recruiter 2 |
| [A posting with no title is refused and nothing is saved](recruiter-2-create-posting-field-missing.feature) | UC-11 extension 5a; minimum scope Recruiter 2, input validation |
| [A posting whose deadline is more than 90 days away cannot be sent for approval](recruiter-2-create-posting-deadline-wrong.feature) | UC-11 extension 5b; minimum scope Recruiter 2, input validation |
| [The administrator approves a posting and it opens on the job board](administrator-approve-posting.feature) | UC-12 main success scenario, steps 1-8 |
| [The administrator returns a posting with a comment and it stays off the job board](administrator-return-posting.feature) | UC-12 extension 5a |
| [The administrator rejects a posting, and it cannot be sent for approval again](administrator-reject-posting.feature) | UC-12 extension 5b |
| [A recruiter revises a returned posting and sends it for approval again](recruiter-3-revise-returned-posting.feature) | UC-11 extension 6a; minimum scope Recruiter 3 |
| [A recruiter closes their open posting and it leaves the job board](recruiter-4-close-posting.feature) | UC-13 extension \*a; minimum scope Recruiter 4 |
| [The administrator sees every user with their role](administrator-2-view-users.feature) | Administration, FR-ADM.1; minimum scope Administrator 2 |
| [An applicant cannot see the list of users](administrator-2-view-users-refused.feature) | Administration, NFR-ADM.1; minimum scope Administrator 2, permissions by role |

## Coverage

**Minimum scope.** Of the items that belong to these use cases, every one has a scenario: Applicant 1
(register), 2 (log in), 3 (view and update own profile), 4 (browse and search jobs), 5 (view a job's
details), 6 (submit an application, UC-04), 7 (the resume that goes with an application, uploaded in UC-03), 8 (view own applications and their status, UC-05) and 9 (withdraw an application, UC-06), Recruiter 1 and
Administrator 1 (log in), Administrator 2 (view users and their roles), and Recruiter 2 (create a job
posting), 3 (view own postings, UC-14 step 2, and modify them) and 4 (close own postings). Approving a
posting (UC-12), registering a recruiter (UC-08), joining another organization (UC-09) and approving a recruiter's request (UC-10) are not items of the minimum scope, so their scenarios carry
no scope tag. The system-wide
requirements shown are input validation, meaningful errors,
authentication and permissions by role. The other recruiter and administrator items belong to UC-07
to UC-15.

**Use cases.** Every main success scenario has a scenario, and so does every extension a scenario can set
up on its own, except:

| Use case | Not covered | Why |
| --- | --- | --- |
| UC-02 | 2a: a missing field, a malformed email | Shown by "no last name", the same refusal of the same request. |
| UC-01 | 2a: no posting is open at all | Other postings are always open on a shared database. |
| UC-01 | A closed posting is not returned | A scenario cannot close a posting yet: only the deadline does (UC-13). |
| UC-01, UC-02, UC-03 | \*a: the system fails | Needs the backend to fail in the middle of a request. JUnit makes a repository or service fail instead: `SearchFailureTest`, `RegistrationFailureTest`, `ApplicantProfileFailureTest`. |
| UC-03 | 4a: the other invalid fields; 6a: a file that is too large, empty or has too long a name | Other inputs to the same refusals; `ApplicantProfileServiceTest` and `ResumeUploadLimitTest` check each one. |
| UC-03 | step 7: the download | Checked in the browser by `update-profile.spec.ts`. |
| UC-03 | 5b: no resume on file to delete | The profile offers no Delete without a resume; `ApplicantProfileServiceTest` and `ApplicantProfileControllerTest` check the refusal. |
| UC-03 | 7a: no resume file to download | The profile offers no download without a resume, and no scenario can set up a resume without its file; `ApplicantProfileServiceTest` and `ApplicantProfileControllerTest` check the refusal. |
| UC-01 | No applicant or application data on public pages (special requirement) | A check that something is absent from a page proves little; left to review. |
| UC-04 | 3a: update the resume first | Shown by 2a, the same return from the profile to the application. |
| UC-04 | 4c: a withdrawn application to the posting | The backend refuses it as it refuses an active one, which its tests check. The screen does not report its stage, only that "that application has ended": a gap against 4c, left for UC-04's owner. |
| UC-04 | 1b: an administrator asks to apply | The same notice and the same backend refusal as for a recruiter. |
| UC-04 | \*a: the system fails; 6a: the Notification Service is unavailable | Needs the backend to fail in the middle of a request; no mail service exists yet. |
| UC-04 | The limit holds for submissions at the same moment (special requirement) | A scenario cannot send two at once. No test checks it, and `submitApplication` counts the active applications without a lock. 4b shows the limit checked again on submit. |
| UC-05 | Step 4: the date, time, format and location of a recorded interview, and that its outcome is not shown | The UC-14 scenario "A recruiter records an interview…" checks the format, the location and the absent outcome and notes, in the applicant's response. The date and time, and the screen the applicant reads, are checked by `e2e/track-application-status.spec.ts` against the sample data. |
| UC-05 | 4a: rejected by a recruiter; 4b: rejected because the posting was filled | Rejecting (UC-14 5a) is not built, and filling a posting needs an offer, which only UC-15 makes. |
| UC-05 | 5b: an application at Offer | Only UC-15 makes an offer; `e2e/respond-to-offer.spec.ts` uses the sample data. |
| UC-05 | \*a: that the attempt is recorded | The backend writes it to its log, which a scenario cannot read. The scenario checks the answer "not found" only. |
| UC-05 | A stage change is visible within 1 minute (special requirement) | The history scenario shows the change at once; a time limit is not something a scenario checks. |
| UC-06 | Step 5: the reason given is recorded | The backend keeps it (`ApplicationServiceTest` checks it), but no screen or answer shows it, to the applicant or the recruiters. The scenario checks that the recruiters still have the application, as withdrawn. |
| UC-06 | 4a: the application reached Offer after step 1 | Only UC-15 makes an offer. |
| UC-06 | 4b: rejected after step 1, including because the posting closed | Rejecting (UC-14 5a) is not built, and filling a posting needs an offer. Shown by "withdrawn in another session", the same refusal. |
| UC-06 | \*a: the system fails; 6a: the Notification Service is unavailable; step 6: the notices | Needs the backend to fail in the middle of a request; no mail service exists yet. |
| UC-06 | Recruiters see Withdrawn within 1 minute (special requirement) | The scenario shows it at once; a time limit is not something a scenario checks. |
| UC-08 | 4a: other missing or invalid fields | Shown by "no job title" and a weak password, the same refusal of the same request. |
| UC-08 | 4b: the account is an approved recruiter's, pointed to UC-09 | The screen shows one notice for both, with the link to join an additional organization. |
| UC-08 | 6a: the verification link has expired | A scenario cannot move the clock; `VerifyEmail.test.tsx` and the backend's tests check it. |
| UC-08 | 7a: the Notification Service is unavailable; the alert and emails of steps 5 and 7 | No mail service exists yet. |
| UC-08 | The request is in the queue within 1 minute (special requirement); 3a: a logo | The scenario finds it at once; no logo upload is built. |
| UC-09 | Postcondition: no access to the organization's postings and applications until approved; the special requirements on one organization at a time | The switch between a recruiter's organizations is not built (`RecruiterOrganization` says so), so a scenario has no second view to compare. |
| UC-09 | 3a.2: the new organization is in Pending Approval; the search by website domain | The request's type, a new organization, shows it was created; its own status is UC-10's to show. Every lookup searches by name; `MembershipServiceTest` covers the search. |
| UC-09 | 7a: the Notification Service is unavailable; the alert and confirmation of step 7 | No mail service exists yet. |
| UC-10 | 2a: the queue is empty | Other requests are always waiting on a shared database. |
| UC-10 | Step 7, 5a and 5b: the notice to the requester; 7a: the Notification Service is unavailable | No mail service exists yet. The scenarios show the reason and the question where the requester meets them, on logging in. |
| UC-10 | 6a: the request was cancelled by the requester after step 3 | The same answer, the request's current status, as for a request decided in another session; `MembershipApprovalServiceTest` checks both. |
| UC-10 | Every decision is logged with who decided, when and why (special requirement) | The decision is stored with the administrator and the date, but no screen shows them and the audit log is not built yet (SCRUM-201). |
| UC-10 | Variation 5a: the organization's website opens from the request | The main scenario checks the website is shown as a link; opening it leaves the system. |
| UC-11 | \*a: the membership is revoked before step 6; 2a: a recruiter of several organizations chooses one | No endpoint revokes a membership, and the step that asks which organization is not built. |
| UC-11 | 3a: start from an earlier posting | Not built. |
| UC-11 | 5a: other missing or invalid fields | Shown by "no title", the same refusal of the same request. |
| UC-11 | 5b: a deadline in the past | The form does not offer a past date; shown by a deadline more than 90 days away. |
| UC-12 | 2a: the queue is empty | Other postings are always waiting on a shared database. |
| UC-12 | 6a: the deadline passed while the posting waited | A posting cannot be sent for approval with a deadline that is about to pass. |
| UC-12 | 6b: the organization or recruiter is no longer active | Not written yet. It can be set up now: a recruiter of one's own (UC-08) whom the administrator deactivates. |
| UC-12 | 6c: another administrator decided first | There is only one administrator account. |
| UC-13 | Expire Job Posting | A scenario cannot move a deadline into the past; `e2e/expire-job-posting.spec.ts` checks expiry against the sample data. |
| UC-14 | Extension 2a | Not built yet (SCRUM-197). The use case has seven steps; they, the other extensions and the audit log are built (SCRUM-195, 196, 200, 201, 202, 203, 204). |
| UC-14 | 5d: a refusal other than a colleague's earlier move | The scenario shows one refused application, the one a colleague moved first (6a). The other reasons, such as an application of another organization or an unknown one, are reached only through the backend and are checked by `BatchAdvanceServiceTest` and `RecruiterApplicantsControllerTest`. |
| UC-14 | 5c: an outcome that is not Passed, Not passed or No-show; a second outcome; an application no longer at Interview (6a) | The screen offers only the three outcomes and no second outcome, so the refusals are reached only through the backend and are checked by its tests; 6a is checked by the page's unit tests. |
| UC-14 | 5b: the explanation of a refused move | The screen offers no move that skips or reverses a stage, so the refusal and its explanation are reached only through the backend and are checked by its tests. The scenario checks that no move is offered at Interview. 6a (an application moved since it was opened) is checked by the page's unit tests. |
| UC-14 | \*a: that the attempt is recorded | The scenario checks the answer "not found" only; the log is the backend's, and `RecruiterAuditLogTest` checks that each refused attempt is in it. The other organization is not one the recruiter belongs to by the stand-in of SCRUM-198; a recruiter with several memberships is UC-09. |
| UC-14 | 7a: the Notification Service is unavailable | Needs the backend to fail in the middle of a request. Until a mail service exists every notice stays Pending, which the backend's tests check. |

The UC-02 extension 1a scenario checks that the visitor is handed to recruiter registration; the
registration itself belongs to UC-08.
