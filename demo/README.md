# CareerBridge final demo

In 15 minutes we tell one story. A company's recruiter joins CareerBridge and posts a job, our
administrator publishes it, a job seeker finds it and applies, the recruiter moves the application
forward, and the applicant follows it. Each of us presents the use cases we own
([spec/README.md](../spec/README.md)).

The tags show what each step proves: **A1–A9**, **R1–R7** and **D1–D3** are the 19 minimum-scope
activities, and **F** marks an additional feature.

## Running order

| Part | Story | Presenter | Use cases | Time | Logged in as |
| --- | --- | --- | --- | --- | --- |
| 0 | [Opening](#part-0--opening--zeba-tusnia-towshi-100) | Zeba Tusnia Towshi | — | 1:00 | nobody |
| 1 | [A recruiter joins](#part-1--a-recruiter-joins--reagan-rubio-230) | Reagan Rubio | UC-08 to UC-10 | 2:30 | visitor, admin, Riley |
| 2 | [Posting a job](#part-2--posting-a-job--zeba-tusnia-towshi-300) | Zeba Tusnia Towshi | UC-11 to UC-13 | 3:00 | Riley, admin |
| 3 | [Finding a job, creating an account](#part-3--finding-a-job-and-creating-an-account--oleg-berdyshev-230) | Oleg Berdyshev | UC-01 to UC-03, Log in | 2:30 | visitor, new applicant |
| 4 | [Applying and screening](#part-4--applying-and-screening--josh-job-joseph-300) | Josh Job Joseph | UC-04, UC-14 | 3:00 | new applicant, Riley |
| 5 | [Following the application](#part-5--following-the-application--rabeya-nazara-230) | Rabeya Nazara | UC-05 to UC-07 | 2:30 | new applicant, Jordan |
| 6 | [Closing](#part-6--closing--zeba-tusnia-towshi-030) | Zeba Tusnia Towshi | — | 0:30 | — |

Logging in and resetting a password are not a numbered use case, so Oleg shows them next to
registration. Reagan shows the administrator's user list (D2, D3) in the administrator part.

## Before the demo

- **Our site:** [careerbridge-csi5324.vercel.app](https://careerbridge-csi5324.vercel.app)
- **We deploy `main` first,** so the recruiter review (PR #178, #180), the help assistant
  (PR #183) and offers (UC-15, PR #208 to #212) are live:
  `gh workflow run deploy.yml --repo berdyshevol/careerbridge-csi5324 --ref main`.
- **We wake the backend 5 minutes before we start.** It sleeps when nobody visits and takes 2 to 3
  minutes to wake. We open the job board, and once postings show, it is awake.
- **Every account below uses the password** `Baylor@2026`.

| Account | Email | Used in |
| --- | --- | --- |
| Administrator | `admin@careerbridge.example` | Parts 1 and 2 |
| Recruiter Riley Chen | `riley.chen@example.com` | Parts 1, 2 and 4 |
| New applicant | we register one live with a fresh email, e.g. `pat.kim.demo1@example.com` | Parts 3 to 5 |
| Applicant with an offer | `jordan.lee@example.com` | Part 5 |
| Account lock | `applicant3@example.com` (locked for 15 minutes afterwards) | Part 3 |

- **We keep a small PDF resume on the laptop,** e.g. `demo-resume-pat-kim.pdf`.
- **Each rehearsal uses things up:** a new applicant email, the next pending recruiter request
  (Morgan Diaz after Taylor Brooks), a published posting to close, and a stage move, since moves are
  final.
- **The colors tell us the role:** teal for the applicant, blue for the recruiter, plum for the
  administrator.
- We took the screenshots on a local copy of `main` with the same demo data, so names, dates and
  numbers on the live site may differ a little.

## Part 0 · Opening — Zeba Tusnia Towshi (1:00)

**0.1 The problem and the roles.** CareerBridge is one job board that many organizations share.
Applicants search and apply, recruiters post jobs for their organization and move applications
through a fixed pipeline, and an administrator approves recruiters and postings. Everything we show
is the live system: a Spring Boot backend, a PostgreSQL database and a Next.js frontend, with no mock
data.

![CareerBridge front page](screenshots/00-start.jpg)

## Part 1 · A recruiter joins — Reagan Rubio (2:30)

**1.1 Recruiter registration (UC-08, F).** As a visitor, we open **Register** and choose "Hiring?
Register your organization". The form asks for the recruiter, a work email, and a new or existing
organization. We don't submit it live, because a request is already waiting for the administrator.

![Recruiter registration form](screenshots/F6a-recruiter-register.jpg)

**1.2 The administrator logs in (D1).** We log in as `admin@careerbridge.example`. The header turns
plum, and we open **Posting approvals**. (**Log in** in the header returns to the page it was selected
on, so we open the page ourselves.)

![Administrator logged in](screenshots/D1-admin-logged-in.jpg)

**1.3 We approve the recruiter (D3, UC-10).** We open **Recruiter requests**, pick Taylor Brooks and
select **Approve**. The request leaves the queue.

![Recruiter requests](screenshots/D3a-recruiter-requests.jpg)

![Request detail with Approve](screenshots/D3b-request-detail.jpg)

**1.4 Users and roles (D2).** **Users** lists everyone with their role and status, with counts per
role. Taylor Brooks is now **Active**.

![Users with the approved recruiter Active](screenshots/D3c-recruiter-approved.jpg)

**1.5 We manage a recruiter (D3).** We **Deactivate** Recruiter Five, and the status turns
**Deactivated**. **Reactivate** brings the account back.

![Recruiter deactivated](screenshots/D3d-recruiter-deactivated.jpg)

**1.6 One recruiter, several organizations (UC-09, F).** We log out and log in as
`riley.chen@example.com`. **Organizations** lists Riley's memberships and lets Riley ask to join
another organization. Then we hand over: "Riley's company needs to hire."

![Organizations and memberships](screenshots/F6d-organizations-memberships.jpg)

## Part 2 · Posting a job — Zeba Tusnia Towshi (3:00)

**2.1 The recruiter's home (R1, F dashboard).** Still as Riley, we click **CareerBridge** in the
header. The home counts the organization's postings by status, and each card opens its list.

![Recruiter home with summary cards](screenshots/F4a-recruiter-dashboard.jpg)

**2.2 We create a posting (R2, UC-11).** On **Create job posting** we fill in the title, location,
employment type, salary, application deadline, openings, description and requirements, then select
**Save draft**. At the top of the page we see "Job posting saved successfully!" and the **Draft**
status.

![Create job posting form](screenshots/R2a-create-form.jpg)

![Draft saved](screenshots/R2b-draft-saved.jpg)

**2.3 We view and change it (R3).** **Postings** lists all of Riley's postings with their status. We
open the new draft with **Continue** and change the salary and the number of openings.

![Postings list](screenshots/R3a-postings-list.jpg)

![Editing the posting](screenshots/R3b-edit-posting.jpg)

**2.4 Deadlines are enforced (F).** We set the deadline more than 90 days ahead and select **Submit
for approval**. The system refuses and tells us the allowed range. We put a date within 90 days back
and submit again: "Submitted for approval", and the status is **Pending approval**.

![Deadline more than 90 days ahead is refused](screenshots/F3a-deadline-refused.jpg)

![Submitted for approval](screenshots/R3c-submitted-for-approval.jpg)

**2.5 We close a posting (R4).** We pick one of Riley's **Published** postings and first open it in a
second tab (**CareerBridge** in the header, then **See all open jobs**): a closed posting leaves the
job board, and Part 4 needs its address. Then, on **Postings**, we select **Close** and **Close posting,
final**. It now shows **Closed · by recruiter**. Josh comes back to this posting in Part 4.

![Close posting confirmation](screenshots/R4a-close-confirm.jpg)

![Closed by recruiter](screenshots/R4b-closed.jpg)

**2.6 The administrator reviews it (UC-12).** We log out, log in as the administrator and
open **Posting approvals**. Each posting can be approved, returned for corrections with a comment, or
rejected. We select **Approve & publish** on Riley's posting.

![Approve and publish the posting](screenshots/Dx-approve-posting.jpg)

![Approve, return for corrections or reject](screenshots/F6f-admin-review-actions.jpg)

**2.7 Returned with comments (F).** We explain this one with the screenshot: when a posting is
returned, the recruiter sees the administrator's comment under **Revise**, fixes the posting and
resubmits it.

![Returned with the administrator's comment](screenshots/F6e-returned-with-comments.jpg)

**2.8 It's published (UC-12).** We select **CareerBridge** in the header, then **See all open
jobs**, and the posting is on the public board. (The administrator has no **Find jobs** entry.) If a
posting's deadline passes, a scheduled job closes it within 15 minutes and marks it **Closed ·
Expired** (UC-13). Then we hand over: "Now a job seeker comes looking."

![Approved posting on the job board](screenshots/Dy-posting-on-job-board.jpg)

## Part 3 · Finding a job and creating an account — Oleg Berdyshev (2:30)

**3.1 We search as a visitor (A4, UC-01, F advanced search).** We log out. On the front page we type
"engineer", choose **Remote** and select **Search jobs**; on the list we add **Full-time** and select
**Search**. (A visitor has no **Find jobs** entry.) The filters stay in the
address bar, so anyone can share the search.

![Keyword plus location and type filters](screenshots/F1a-search-filters.jpg)

**3.2 No match.** We search for something that doesn't exist, and the page says so clearly.

![No matching postings](screenshots/F1b-search-no-match.jpg)

**3.3 Password reset (F, told, not shown).** We don't show it live: we have no mail service, and the
page must not hand the reset link to anyone who types an email. In one sentence: "A user who forgot the
password chooses a new one through a one-time link that works for 30 minutes." The screenshots are from
a local copy.

![Forgot password form](screenshots/F5b-forgot-form.jpg)

![Reset link shown on the page](screenshots/F5c-link-sent.jpg)

![Choose a new password](screenshots/F5d-choose-new-password.jpg)

![Password changed](screenshots/F5e-password-changed.jpg)

**3.4 Account lock (F, we skip it if time is short).** After five wrong passwords for
`applicant3@example.com`, the account is locked for 15 minutes.

![Account locked](screenshots/F6g-account-locked.jpg)

**3.5 We register (A1, UC-02).** On **Register** we enter Pat Kim's name, a fresh email and a
password, then select **Create account**. Pat is logged in right away and lands on **Profile and
resume**.

![Register form](screenshots/A1a-register-form.jpg)

![Registered, on Profile](screenshots/A1b-registered-profile.jpg)

**3.6 We log in (A2).** We log out from the avatar menu and log in again as Pat. The home shows
"Active applications 0 of 5" and "Offers to answer 0".

![Applicant home after log in](screenshots/A2-logged-in-home.jpg)

**3.7 We update the profile (A3, UC-03).** On **Profile** we fill in the phone, location, headline and
skills and select **Save details**. When we reload the page, the values are still there, because
they're saved in the database.

![Profile saved](screenshots/A3-profile-saved.jpg)

**3.8 We upload a resume (A7, F).** We select **Choose a file** and pick the PDF. It shows under
**Resume on file** with its date. Choosing another file replaces it, and applications we already
sent keep the copy they were sent with. Then we hand over: "Pat is ready to apply."

![Resume uploaded](screenshots/A7-resume-uploaded.jpg)

![Resume replaced](screenshots/F2b-resume-replaced.jpg)

## Part 4 · Applying and screening — Josh Job Joseph (3:00)

**4.1 We open the job (A5).** On **Find jobs** we open the posting Riley published in Part 2 (the
screenshot shows **Site Reliability Engineer**). We see the organization, location, type, openings,
deadline, the role and its requirements.

![Posting details](screenshots/A5-posting-details.jpg)

**4.2 We apply (A6, UC-04).** We select **Apply**, check the details and the resume copy, tick the box
confirming the application can't be edited, and select **Submit application**. The page says "You
now have 1 of 5 active applications."

![Apply page](screenshots/A6a-apply-page.jpg)

![Application submitted](screenshots/A6b-application-submitted.jpg)

**4.3 A closed posting refuses applications (F deadline enforcement).** Logged in as Pat, we go to the
tab from step 2.5, add `/apply` to the posting's address (so it ends like `/jobs/24/apply`) and open it.
The page says that the posting no longer takes applications and points us to other open jobs.

![A closed posting refuses applications](screenshots/F3c-closed-refuses-apply.jpg)

**4.4 We see the applicants by stage (R5, UC-14).** We log out and log in as
`riley.chen@example.com`. On **Postings** we select **Applicants** next to the posting Pat applied
to. The page counts the applications at **Applied**, **Screening**, **Interview** and **Offer**, and
we pick a stage to list its applicants.

![Applicants by stage](screenshots/J1-applicants-by-stage.jpg)

**4.5 We review the applicant (R6, UC-14).** We select **Open** next to Pat. We see the resume Pat
sent with this application, Pat's contact details and headline, and the stage history, but nothing
about Pat's other applications.

![Application review](screenshots/J2-application-review.jpg)

**4.6 We move the application forward (R7, UC-14).** We select **Move to Screening**, add an internal
note and confirm. Only recruiters see the note; Pat sees just the new stage. The pipeline is fixed:
an application moves one stage at a time and never goes back.

![Move to Screening with an internal note](screenshots/J3-move-dialog.jpg)

![Stage history with the move, the recruiter and the note](screenshots/J4-moved.jpg)

Then we hand over: "Pat logs in to see what happened."

## Part 5 · Following the application — Rabeya Nazara (2:30)

**5.1 We check our applications (A8, UC-05).** We log out and log in as Pat. **Applications** lists
the application with its date and its status, which is now **Screening**. (We took the screenshot
before the move, so it still shows **Applied**.)

![My applications](screenshots/A8-my-applications.jpg)

**5.2 We withdraw (A9, UC-06).** We select **View**, then **Withdraw application**, then **Withdraw,
final**. The status becomes **Withdrawn**, and Pat is back to "0 of 5 active".

![Withdraw confirmation](screenshots/A9a-withdraw-confirm.jpg)

![Status Withdrawn](screenshots/A9b-withdrawn.jpg)

**5.3 Offers and the 5-application limit (UC-05, F).** We log out and log in as
`jordan.lee@example.com`. **Applications** shows how many of the 5 slots Jordan uses, and an offer
waiting for an answer.

![Applications with the limit and an offer](screenshots/F6b-applications-limit-and-offer.jpg)

**5.4 We look at the offer (UC-07).** **Review offer** shows the terms, the deadline to answer and
the stage history, with **Accept offer** and **Decline**. We don't click either, because the answer
is final.

![Offer with stage history](screenshots/F6c-offer-accept-decline.jpg)

**5.5 We ask the help assistant (F, AI).** We open **Help assistant** in the bottom-right corner and
choose **Summarize my applications**. It answers from Jordan's own applications, links to the right
pages, and never changes anything. It uses Google Gemini when the server has a key and built-in
answers when it doesn't ([ADR-0016](../spec/adr/0016-applicant-ai-assistant.md)); the badge shows
which one answered.

![Help assistant summarizing the applications](screenshots/AI1-help-assistant.jpg)

## Part 6 · Closing — Zeba Tusnia Towshi (0:30)

| | What works |
| --- | --- |
| Minimum scope | 19 of 19: applicant 9, recruiter 7, administrator 3 |
| Additional features | Advanced search, resume management, deadline enforcement, password reset, an AI help assistant, a basic recruiter dashboard, and the features from our earlier iterations |

**What the story leaves out.** A recruiter can extend an offer at Interview and revise it at Offer
(UC-15); the offer we showed is from our demo data. We haven't built the offer letter as a file, AI job
recommendations or charts on the dashboard.

**How we wrap up.** Everything is saved in a PostgreSQL database, so nothing is lost when the server
restarts. Every pull request runs our tests (JUnit for the backend, Vitest and Playwright for the
frontend), and they check that bad input is refused, not only that the normal case works.

## Coverage

| Activity | Step |
| --- | --- |
| A1 Register · A2 Log in · A3 Profile · A4 Search · A7 Resume | 3.5 · 3.6 · 3.7 · 3.1 · 3.8 |
| A5 Job details · A6 Apply | 4.1 · 4.2 |
| A8 Applications · A9 Withdraw | 5.1 · 5.2 |
| R1 Log in · R2 Create · R3 Modify · R4 Close | 2.1 · 2.2 · 2.3 · 2.5 |
| R5 Applications · R6 Review the applicant · R7 Update status | 4.4 · 4.5 · 4.6 |
| D1 Log in · D2 Users · D3 Manage recruiters | 1.2 · 1.4 · 1.3 and 1.5 |
| F Advanced search · Resume management · Deadlines · Dashboard · Password reset · AI assistant | 3.1 · 3.8 · 2.4 and 4.3 · 2.1 · 3.3 and 3.4 · 5.5 |
| F Earlier iterations: recruiter registration, organizations, posting review, offers | 1.1 · 1.6 · 2.6 and 2.7 · 5.3 and 5.4 |
