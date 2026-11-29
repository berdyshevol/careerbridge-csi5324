# CareerBridge final demo

One story in 15 minutes: a hospital's recruiter joins CareerBridge and posts a job, the administrator
publishes it, a job seeker finds it and applies, the recruiter moves the application forward, and the
applicant follows it. Each part is presented by the owner of its use cases
([spec/README.md](../spec/README.md)).

Tags show what a step proves: **A1–A9**, **R1–R7** and **D1–D3** are the 19 minimum-scope activities,
**F** is an additional feature.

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

Log in and password reset are not a numbered use case; Oleg presents them next to registration. The
administrator's user list (D2, D3) goes with Reagan's administrator part.

## Before the demo

- **Site:** [careerbridge-csi5324.vercel.app](https://careerbridge-csi5324.vercel.app)
- **Deploy `main` first.** The recruiter review (PR #178, #180) and the help assistant (PR #183) must
  be live: `gh workflow run deploy.yml --repo berdyshevol/careerbridge-csi5324 --ref main`.
- **Wake the backend 5 minutes before you start.** It sleeps when nobody visits and takes 2 to 3
  minutes to wake. Open the job board; when postings show, it is awake.
- **Password** `Baylor@2026` for every account below.

| Account | Email | Used in |
| --- | --- | --- |
| Administrator | `admin@careerbridge.example` | Parts 1 and 2 |
| Recruiter Riley Chen | `riley.chen@example.com` | Parts 1, 2 and 4 |
| New applicant | register live with a fresh email, e.g. `pat.kim.demo1@example.com` | Parts 3 to 5 |
| Applicant with an offer | `jordan.lee@example.com` | Part 5 |
| Password reset | `applicant2@example.com` (its password really changes) | Part 3 |
| Account lock | `applicant3@example.com` (locked for 15 minutes after) | Part 3 |

- **Resume file:** have a small PDF on the laptop, e.g. `demo-resume-pat-kim.pdf`.
- **Each rehearsal uses things up:** a new applicant email, the next pending recruiter request
  (Morgan Diaz after Taylor Brooks), a published posting to close, and a stage move (moves are final).
- **Colors tell the role:** teal applicant, blue recruiter, plum administrator.
- The screenshots come from a local copy of `main` with the same demo data; names, dates and numbers
  on the live site may differ slightly.

## Part 0 · Opening — Zeba Tusnia Towshi (1:00)

**0.1 The problem and the roles.** Say: CareerBridge is one job board shared by many organizations.
Applicants search and apply, recruiters post jobs for their organization and move applications through
a fixed pipeline, and an administrator approves recruiters and postings. Everything you will see is the
live system: a Spring Boot backend, a PostgreSQL database and a Next.js frontend, no mock data.

![CareerBridge front page](screenshots/00-start.jpg)

## Part 1 · A recruiter joins — Reagan Rubio (2:30)

**1.1 Recruiter registration (UC-08, F).** As a visitor: **Register** → "Hiring? Register your
organization". Show the form: the recruiter, a work email, and a new or existing organization. Do not
submit live; a request is already waiting for the administrator.

![Recruiter registration form](screenshots/F6a-recruiter-register.jpg)

**1.2 The administrator logs in (D1).** **Log in** as `admin@careerbridge.example`. Plum header; the
page is **Job posting approvals**.

![Administrator logged in](screenshots/D1-admin-logged-in.jpg)

**1.3 Approve the recruiter (D3, UC-10).** **Recruiter requests** → Taylor Brooks → **Approve**. The
request leaves the queue.

![Recruiter requests](screenshots/D3a-recruiter-requests.jpg)

![Request detail with Approve](screenshots/D3b-request-detail.jpg)

**1.4 Users and roles (D2).** **Users** lists everyone with role, status and counts per role; Taylor
Brooks is now **Active**.

![Users with the approved recruiter Active](screenshots/D3c-recruiter-approved.jpg)

**1.5 Manage a recruiter (D3).** **Deactivate** Recruiter Five; the status turns **Deactivated**.
**Reactivate** to undo.

![Recruiter deactivated](screenshots/D3d-recruiter-deactivated.jpg)

**1.6 One recruiter, several organizations (UC-09, F).** Log out, **Log in** as
`riley.chen@example.com`. **Organizations** lists Riley's memberships and offers to join another
organization. Hand over: "Riley's hospital now needs to hire."

![Organizations and memberships](screenshots/F6d-organizations-memberships.jpg)

## Part 2 · Posting a job — Zeba Tusnia Towshi (3:00)

**2.1 Recruiter home (R1, F dashboard).** Still as Riley, click **CareerBridge** in the header. The
home counts the organization's postings by status; each card links to its list.

![Recruiter home with summary cards](screenshots/F4a-recruiter-dashboard.jpg)

**2.2 Create a posting (R2, UC-11).** **Create job posting** → Title, Location, Employment type,
Salary, Application deadline, Openings, Description, Requirements → **Save draft**. Scroll up: "Job
posting saved successfully!" and **Draft**.

![Create job posting form](screenshots/R2a-create-form.jpg)

![Draft saved](screenshots/R2b-draft-saved.jpg)

**2.3 View and modify (R3).** **Postings** lists every posting with its status → the new draft →
**Continue** → change Salary and Openings.

![Postings list](screenshots/R3a-postings-list.jpg)

![Editing the posting](screenshots/R3b-edit-posting.jpg)

**2.4 Deadline enforcement (F).** Set the deadline more than 90 days ahead and **Submit for
approval**: refused with the allowed range. Put a date within 90 days back and submit again:
"Submitted for approval", status **Pending approval**.

![Deadline more than 90 days ahead is refused](screenshots/F3a-deadline-refused.jpg)

![Submitted for approval](screenshots/R3c-submitted-for-approval.jpg)

**2.5 Close a posting (R4).** On one of Riley's **Published** postings: **Close** → **Close posting,
final**. It shows **Closed · by recruiter**. Josh uses it in Part 4.

![Close posting confirmation](screenshots/R4a-close-confirm.jpg)

![Closed by recruiter](screenshots/R4b-closed.jpg)

**2.6 The administrator reviews (UC-12).** Log out, **Log in** as the administrator. **Posting
approvals**: each posting can be approved, returned for corrections with a comment, or rejected. On
Riley's posting: **Approve & publish**.

![Approve and publish the posting](screenshots/Dx-approve-posting.jpg)

![Approve, return for corrections or reject](screenshots/F6f-admin-review-actions.jpg)

**2.7 Returned with comments (F).** Explain with the screenshot: a returned posting shows the
administrator's comment to the recruiter under **Revise**, and the recruiter resubmits.

![Returned with the administrator's comment](screenshots/F6e-returned-with-comments.jpg)

**2.8 Published (UC-12).** Open **Find jobs**: the posting is on the public board. Say: postings whose
deadline passes are closed every 15 minutes by a scheduled job and show **Closed · Expired** (UC-13).
Hand over: "Now a job seeker comes looking."

![Approved posting on the job board](screenshots/Dy-posting-on-job-board.jpg)

## Part 3 · Finding a job and creating an account — Oleg Berdyshev (2:30)

**3.1 Search as a visitor (A4, UC-01, F advanced search).** Log out. **Find jobs** → Keywords
"engineer", Location **Remote**, Employment type **Full-time** → **Search**. The filters stay in the
address bar, so a search can be shared.

![Keyword plus location and type filters](screenshots/F1a-search-filters.jpg)

**3.2 No match.** Search for something that does not exist to show the empty state.

![No matching postings](screenshots/F1b-search-no-match.jpg)

**3.3 Forgot password (F).** On **Log in**: **Forgot password?** → `applicant2@example.com` → **Send
reset link**. The answer is the same whether or not the account exists. There is no mail service, so
the page shows **Open the reset link**.

![Forgot password form](screenshots/F5b-forgot-form.jpg)

![Reset link shown on the page](screenshots/F5c-link-sent.jpg)

**3.4 Choose a new password (F).** A new password (10 or more characters, a letter and a number) →
**Save new password**. The link works once, for 30 minutes.

![Choose a new password](screenshots/F5d-choose-new-password.jpg)

![Password changed](screenshots/F5e-password-changed.jpg)

**3.5 Account lock (F, optional if time is short).** Five wrong passwords for
`applicant3@example.com` lock the account for 15 minutes.

![Account locked](screenshots/F6g-account-locked.jpg)

**3.6 Register (A1, UC-02).** **Register** → Full name, a fresh Email, Password → **Create account**.
The applicant is logged in at once and lands on **Profile and resume**.

![Register form](screenshots/A1a-register-form.jpg)

![Registered, on Profile](screenshots/A1b-registered-profile.jpg)

**3.7 Log in (A2).** Avatar → **Log out**, then **Log in** again. The home shows "Active applications
0 of 5" and "Offers to answer 0".

![Applicant home after log in](screenshots/A2-logged-in-home.jpg)

**3.8 Update the profile (A3, UC-03).** **Profile** → Phone, Location, Headline, Skills → **Save
details**. Reload the page: the values are still there, saved in the database.

![Profile saved](screenshots/A3-profile-saved.jpg)

**3.9 Resume management (A7, F).** **Choose a file** → the PDF. It shows under **Resume on file** with
its date. Choosing another file replaces it; applications already sent keep the copy they were sent
with. Hand over: "Pat is ready to apply."

![Resume uploaded](screenshots/A7-resume-uploaded.jpg)

![Resume replaced](screenshots/F2b-resume-replaced.jpg)

## Part 4 · Applying and screening — Josh Job Joseph (3:00)

**4.1 Job details (A5).** **Find jobs** → the posting Riley published in Part 2 (the screenshot shows
**Site Reliability Engineer**). It shows organization, location, type, openings, deadline, role and
requirements.

![Posting details](screenshots/A5-posting-details.jpg)

**4.2 Apply (A6, UC-04).** **Apply** → check the details and the resume copy → tick that it cannot be
edited → **Submit application**. "You now have 1 of 5 active applications."

![Apply page](screenshots/A6a-apply-page.jpg)

![Application submitted](screenshots/A6b-application-submitted.jpg)

**4.3 A closed posting refuses applications (F deadline enforcement).** Open **Apply** on the posting
Riley closed in Part 2: it no longer accepts applications and offers other open jobs.

![A closed posting refuses applications](screenshots/F3c-closed-refuses-apply.jpg)

**4.4 Applicants by stage (R5, UC-14).** Log out, **Log in** as `riley.chen@example.com`.
**Postings** → **Applicants** next to the posting Pat applied to. The page counts the applications at
**Applied**, **Screening**, **Interview** and **Offer**; select a stage to list its applicants.

![Applicants by stage](screenshots/J1-applicants-by-stage.jpg)

**4.5 Review the applicant (R6, UC-14).** **Open** next to Pat. The page shows the resume sent with
this application, the applicant's contact details and headline, and the stage history. It shows
nothing about Pat's other applications.

![Application review](screenshots/J2-application-review.jpg)

**4.6 Move to the next stage (R7, UC-14).** **Move to Screening** → add an internal note → confirm.
The note is for recruiters only; the applicant sees the new stage. Say: the pipeline is fixed, one
stage at a time, never back.

![Move to Screening with an internal note](screenshots/J3-move-dialog.jpg)

![Stage history with the move, the recruiter and the note](screenshots/J4-moved.jpg)

Hand over: "Pat logs in to see what happened."

## Part 5 · Following the application — Rabeya Nazara (2:30)

**5.1 My applications (A8, UC-05).** Log out, **Log in** as Pat. **Applications** lists the
application with its date and its status, now **Screening**. (The screenshot was taken before the move
and shows **Applied**.)

![My applications](screenshots/A8-my-applications.jpg)

**5.2 Withdraw (A9, UC-06).** **View** → **Withdraw application** → **Withdraw, final**. The status
becomes **Withdrawn**, "0 of 5 active".

![Withdraw confirmation](screenshots/A9a-withdraw-confirm.jpg)

![Status Withdrawn](screenshots/A9b-withdrawn.jpg)

**5.3 Offers and the 5-application limit (UC-05, F).** Log out, **Log in** as
`jordan.lee@example.com`. **Applications** shows "N of 5 active" and an offer to review.

![Applications with the limit and an offer](screenshots/F6b-applications-limit-and-offer.jpg)

**5.4 Respond to an offer (UC-07).** **Review offer**: the terms, the answer deadline and the stage
history, with **Accept offer** and **Decline**. Do not click: the answer is final.

![Offer with stage history](screenshots/F6c-offer-accept-decline.jpg)

**5.5 Help assistant (F, AI).** **Help assistant** in the bottom-right corner → **Summarize my
applications**. It answers from Jordan's own applications with links to the right pages, and changes
nothing. Say: it uses Google Gemini when the key is set on the server and falls back to built-in
answers otherwise ([ADR-0016](../spec/adr/0016-applicant-ai-assistant.md)); the badge shows which.

![Help assistant summarizing the applications](screenshots/AI1-help-assistant.jpg)

## Part 6 · Closing — Zeba Tusnia Towshi (0:30)

| | Works |
| --- | --- |
| Minimum scope | 19 of 19: applicant 9, recruiter 7, administrator 3 |
| Additional features | Advanced search, resume management, deadline enforcement, password reset, an AI help assistant, a basic recruiter dashboard, and the earlier-iteration features |

**What's not done yet.** Say it plainly: a recruiter can't send an offer yet (UC-15), so the offers
you saw were set up in our demo data. We also don't have AI job recommendations or charts on the
dashboard.

**Then wrap up.** Everything is saved in a PostgreSQL database, so nothing is lost when the server
restarts. Every pull request runs our tests (JUnit for the backend, Vitest and Playwright for the
frontend), and they check that bad input is refused, not only that the normal case works.

## Coverage

| Activity | Step |
| --- | --- |
| A1 Register · A2 Log in · A3 Profile · A4 Search · A7 Resume | 3.6 · 3.7 · 3.8 · 3.1 · 3.9 |
| A5 Job details · A6 Apply | 4.1 · 4.2 |
| A8 Applications · A9 Withdraw | 5.1 · 5.2 |
| R1 Log in · R2 Create · R3 Modify · R4 Close | 2.1 · 2.2 · 2.3 · 2.5 |
| R5 Applications · R6 Review the applicant · R7 Update status | 4.4 · 4.5 · 4.6 |
| D1 Log in · D2 Users · D3 Manage recruiters | 1.2 · 1.4 · 1.3 and 1.5 |
| F Advanced search · Resume management · Deadlines · Dashboard · Password reset · AI assistant | 3.1 · 3.9 · 2.4 and 4.3 · 2.1 · 3.3 to 3.5 · 5.5 |
| F Earlier iterations: recruiter registration, organizations, posting review, offers | 1.1 · 1.6 · 2.6 and 2.7 · 5.3 and 5.4 |
