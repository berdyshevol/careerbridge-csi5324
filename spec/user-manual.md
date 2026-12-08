# CareerBridge — User Manual

> Part of the CareerBridge specification — see the [index](README.md).

## 12. User Manual

How to use CareerBridge, for each kind of user: what the role can do, then its workflows step by
step. Menu entries, page titles and buttons are written in **bold**, exactly as the application
shows them. The screenshots come from a local copy with the demo data, so names, dates and numbers
on the online site may differ.

### 12.1 Getting started

**Where.** Open <https://careerbridge-csi5324.vercel.app> in any modern browser, on a phone, a
tablet or a laptop. The server sleeps when nobody uses it. On the first visit a page may say
"The server is not answering yet" for a minute or more while it wakes up; it tries again by
itself, so wait and do not reload.

**Who.** CareerBridge has four kinds of users. The header color tells the role: teal for a visitor
or applicant, blue for a recruiter, plum for the administrator.

| User | What they do |
| --- | --- |
| Visitor | Anyone without an account: searches open jobs and registers. |
| Applicant | Keeps a profile and a resume, applies for jobs, follows the applications, withdraws, answers offers. |
| Recruiter | Works for an approved organization: posts jobs, reviews the applicants and moves them through the pipeline. |
| Administrator | Approves job postings, new recruiters and organizations, and manages recruiter accounts. |

**Demo accounts.** Every demo account uses the password `Baylor@2026`.

| Role | Email |
| --- | --- |
| Administrator | admin@careerbridge.example |
| Recruiter | riley.chen@example.com, recruiter1@example.com … recruiter6@example.com |
| Applicant with three applications | jordan.lee@example.com |
| Applicant with none | sam.rivera@example.com, applicant1@example.com … applicant3@example.com |

**Workflow: log in and out.**

1. Select **Log in** in the header, enter your **Email** and **Password** and select **Log in**.
   The header shows your name and role, and the navigation of your role appears: a side column on
   a laptop, tiles on a tablet, a bar at the bottom on a phone.
2. A wrong email or password is refused without saying which one is wrong. Five wrong passwords
   within 15 minutes lock the account for 15 minutes.
3. To log out, select your initials in the header, then **Log out**.

Each role sees only its own pages. Another role's page shows a notice such as **Administrators
only**. The job board is open to everyone. **About CareerBridge**, at the foot of every page, says
what the application is and links the team website.

**Workflow: reset a forgotten password.**

1. On **Log in**, select **Forgot password?**. Enter the email you log in with and select **Send
   reset link**.
2. The page says **Check your email**. The answer is the same whether or not the account exists, so
   nobody can find out who has one. The system sends no real email yet: in a demonstration set up for
   it, such as a copy on your own computer (§11.2), the page shows **Open the reset link**.
3. On **Choose a new password**, type one with at least 10 characters, a letter and a number, and
   select **Save new password**. The old password no longer works.
4. A link works once, for 30 minutes. A link that no longer works offers **Ask for a new link**.

![Figure 44: Reset link sent](../demo/screenshots/F5c-link-sent.jpg)

**Figure 44: Reset link sent**

### 12.2 Visitor

**Key features:** search the open postings of every organization, read a posting, register as an
applicant, register as a recruiter with an organization.

![Figure 45: Front page](../demo/screenshots/00-start.jpg)

**Figure 45: Front page**

**Workflow: find a job.**

1. On the front page, type keywords, choose a location (**On-site**, **Hybrid** or **Remote**) and
   select **Search jobs**.
2. **Open job postings** lists the matching postings, newest first. Narrow the list by
   **Keywords**, **Location**, **Organization** and **Employment type**, then select **Search**.
   The search stays in the page's address, so you can share it. **Clear** empties every field
   and lists all open postings again. "No matching postings." means nothing fits.
3. Select a posting's title to read its organization, location, employment type, openings, deadline,
   description and requirements. **Back to results** returns to the same list.
4. To apply, select **Log in to apply**, or **Register as an applicant** under it. Afterwards you
   come back to the same posting.

![Figure 46: Job search with filters](user-manual/search.jpg)

**Figure 46: Job search with filters**

**Workflow: register as an applicant.**

1. Select **Register** in the header. The page is **Create your account**.
2. Enter **Full name** (first and last name), **Email** and **Password** (at least 10 characters,
   with a letter and a number) and select **Create account**. A field that is wrong is named with the
   reason; if the email is already used, the form offers **Log in instead**.
3. You are logged in at once and land on **Profile and resume**, or on the posting you came from.

![Figure 47: Applicant registration](../demo/screenshots/A1a-register-form.jpg)

**Figure 47: Applicant registration**

**Workflow: register as a recruiter and organization.**

1. On the front page, under **Hiring?**, select **Register your organization**. The page is
   **Register yourself and your organization**.
2. Fill in **1 · You** (phone is optional) and **2 · Your organization** (only **Legal name** and
   **Website** are required), then select **Send for review**. If the organization is already
   registered, select **Request membership** to ask to join it instead.
3. The page says **Check your email**. The system sends no real email yet: on your own computer, with
   the default in-memory database (§11.2), it shows **Open the verification link**. Select it, and the
   page says **Your request is under review**. The online site shows no link, so use a demo recruiter
   account there.
4. The administrator decides on the request (12.5). Until then, logging in only tells you that it is
   under review.

![Figure 48: Recruiter registration](../demo/screenshots/F6a-recruiter-register.jpg)

**Figure 48: Recruiter registration**

### 12.3 Applicant

**Key features:** profile and resume, apply for a job, follow every application, withdraw, answer an
offer, ask the help assistant.

**Navigation:** **Home**, **Find jobs**, **Applications**, **Profile**. The home page, **Welcome**,
counts your **Active applications** (out of 5) and your **Offers to answer**, and links to the three
tasks.

![Figure 49: Applicant home](../demo/screenshots/A2-logged-in-home.jpg)

**Figure 49: Applicant home**

**Rules the screens enforce:**

- A resume is a PDF or DOCX file of 5 MB or less. Applications already sent keep the copy they were
  sent with.
- At most 5 active applications at once. Applied, Screening, Interview and Offer are active; a slot
  frees up when you withdraw or the application reaches Hired, Rejected or Offer Declined.
- A posting can be applied to once, even after a withdrawal. A submitted application cannot be edited.

**Workflow: prepare the profile and resume.**

1. Open **Profile**. Under **Details**, fill in your name, phone, location, headline, skills,
   education and work experience, and select **Save details**. The page says **Profile saved.** A
   wrong phone number is named with the reason. The email cannot be changed here.
2. Under **Resume on file**, select **Choose a file** or drop the file on the box. It uploads at once
   and shows its name and date. Another file replaces it. A refused file is named with the reason.
3. To get a copy, select **Download** under or beside the file name. To remove the resume, select **Delete**,
   then **Delete resume**; you cannot apply until you upload another.

![Figure 50: Profile and resume](user-manual/profile-resume.jpg)

**Figure 50: Profile and resume**

**Workflow: apply for a job.**

1. In **Find jobs**, open a posting and select **Apply**.
2. Check **Your details**, the **Resume on file** and the **Application slots** in use. If something
   blocks the application, a message says why and links to the next step: no resume yet, already
   applied, 5 active applications, or a posting that no longer accepts applications.
3. Tick "I understand that a submitted application cannot be edited." **Submit application** becomes
   available; select it. **Cancel** sends nothing.
4. **Application submitted** shows the new count, for example "1 of 5 active applications". Select
   **Track application status** to follow it.

![Figure 51: Applying for a job](../demo/screenshots/A6a-apply-page.jpg)

**Figure 51: Applying for a job**

**Workflow: follow your applications.**

1. Open **Applications**. Every application shows its organization, dates and stage. **All**,
   **Active** and **Closed** narrow the list.
2. Select **View** to see one application: its stage, the **Stage history** with the date and time of each change, in your own time zone, and any
   scheduled interviews. A rejected application shows the reason.

![Figure 52: Applications, with an offer to answer](../demo/screenshots/F6b-applications-limit-and-offer.jpg)

**Figure 52: Applications, with an offer to answer**

**Workflow: withdraw an application.**

1. Open the application and select **Withdraw application**. It is offered in Applied, Screening and
   Interview.
2. Choose a reason and add a comment if you wish, then select **Withdraw, final**, or **Go back**. The
   page confirms the new count of active applications.

![Figure 53: Withdrawing an application](../demo/screenshots/A9a-withdraw-confirm.jpg)

**Figure 53: Withdrawing an application**

**Workflow: answer an offer.**

1. On **Applications**, select **Review offer**. The page shows the terms, the date to respond by
   and the stage history. After that date the offer can no longer be accepted.
2. Select **Accept offer**, then **Accept, final**: the application moves to Hired. Or select
   **Decline**, give a reason if you wish, then **Decline, final**: it moves to Offer Declined and
   frees a slot. **Go back** changes nothing; both answers are final.
3. If the recruiter attached a letter, the **Offer letter** line of the offer offers **Download** and the
   file name. After a revision it holds the revised letter. It stays available after you answer.

![Figure 54: An offer to answer](../demo/screenshots/F6c-offer-accept-decline.jpg)

**Figure 54: An offer to answer**

**Workflow: ask the help assistant.**

1. On any applicant page, select **Help assistant** in the bottom-right corner.
2. Choose a ready question, such as **Summarize my applications**, or type your own. It answers from
   your own applications and links to the right pages. It never changes anything.
3. Select **Close**, or press `Escape`, to leave it.

![Figure 55: Help assistant](../demo/screenshots/AI1-help-assistant.jpg)

**Figure 55: Help assistant**

### 12.4 Recruiter

**Key features:** create a posting and send it for approval, revise a returned one, close a published
one, see a posting's applicants by stage, move an application forward, record interviews, extend and
revise offers, reject, join another organization.

**Navigation:** **Postings**, **Organizations**. The **CareerBridge** link in the header opens the home
page, where three cards count your organization's postings, **Published**, **Pending approval** and
**Returned**; each opens **Postings**.

A recruiter acts for one approved organization at a time. If you belong to several, the pages use the
one you asked to join first. A recruiter with no approved organization cannot create a posting.

**Workflow: create and submit a posting.**

1. On **Postings**, select **New posting**. The page is **Create job posting** and names the
   organization.
2. Fill in **Title**, **Location**, **Employment type**, **Salary range, optional**, **Application
   deadline**, **Openings**, **Description** and **Requirements**, and select **Save draft**. The page
   says "Job posting saved successfully!".
3. Select **Submit for approval**, or **Edit draft** to keep working on it. The deadline must be
   between 1 and 90 days away; otherwise the page says so and the posting stays a draft.
4. A submitted posting waits for the administrator and is not on the job board yet.

![Figure 56: Draft saved](../demo/screenshots/R2b-draft-saved.jpg)

**Figure 56: Draft saved**

**Workflow: follow and change postings.**

1. **Postings** lists every posting of the organization with its status: **Draft**, **Pending
   approval**, **Returned**, **Published**, **Rejected**, **Expired** or **Closed**. Published and
   closed postings count their applications by stage.
2. Select **Continue** on a draft or **Revise** on a returned posting, which shows the administrator's
   comment. Change it, then **Save draft** or **Submit for approval**. A rejected posting cannot be sent
   again.
3. Only the recruiter who created a posting sees **Continue**, **Revise** and **Close** on it.

![Figure 57: Postings of the organization](user-manual/postings.jpg)

**Figure 57: Postings of the organization**

![Figure 58: A posting returned with the administrator's comment](../demo/screenshots/F6e-returned-with-comments.jpg)

**Figure 58: A posting returned with the administrator's comment**

**Workflow: close a posting.**

1. On **Postings**, select **Close** next to a published posting, then **Close posting, final**, or
   **Go back**. It leaves the job board, takes no new applications and cannot be opened again;
   applications in progress continue. The status becomes **Closed · by recruiter**.
2. A published posting also closes by itself after its application deadline.

**Workflow: review an application.**

1. On **Postings**, select **Applicants** next to a published posting, or a closed one that still has
   applications in progress. Every recruiter of the organization sees it.
2. The page counts the applications at **Applied**, **Screening**, **Interview** and **Offer**. Select
   a stage to list its applicants, then **Open** next to one.
3. The page shows the resume sent with this application, with a link to download it, the applicant's
   contact details and headline, and the **Stage history**. It shows nothing about the applicant's other
   applications.

![Figure 59: Applicants by stage](../demo/screenshots/J1-applicants-by-stage.jpg)

**Figure 59: Applicants by stage**

![Figure 60: Reviewing an application](user-manual/application-review.jpg)

**Figure 60: Reviewing an application**

**Workflow: move an application to the next stage.**

1. Open the application. At **Applied** and **Screening**, the button under **Next step** moves it to
   Screening or Interview.
2. Add an internal note if you wish; only recruiters of your organization see it. Confirm, or
   **Cancel**.
3. The **Stage history** shows the new stage, the date and time, your name and the note. The applicant sees the
   new stage only. An application moves one stage at a time and never back.
4. If a colleague changed the application since you opened it, the page says so and shows its stage now.

**Workflow: move several applications together.**

1. On a posting's applicants, select a stage. At **Applied** and **Screening** each applicant has a
   box. Tick the boxes of the applicants to move; a bar shows **Move 2 to Screening** (or
   **Interview**). The choice is dropped when you show another stage.
2. Select the bar's button. There is no dialog and no note: each application moves one stage, as
   when you move it alone, and each applicant is notified of the new stage.
3. An application that cannot move, because a colleague moved, rejected or withdrew it since you
   opened the page, stays where it is. The page lists it under **Could not move**; the others
   have moved. At most 50 can be chosen at once; the other boxes are then
   unavailable until you untick one.

**Workflow: record an interview and its outcome.**

1. On an application at Interview, select **Record interview**. Enter **Date and time**, **Format** and
   **Location or meeting link**, add interviewers if you wish, and select **Record interview**. The
   applicant sees the date, time, format and location, but not the interviewers.
2. After the interview, select **Record outcome**, choose **Passed**, **Not passed** or **No-show**,
   add notes if you wish, and select **Record outcome**. The applicant never sees the outcome or the
   notes, and an outcome cannot be changed.
3. An application has at most two rounds; recording a second interview makes round 2.

![Figure 61: An interview recorded](user-manual/interview-recorded.jpg)

**Figure 61: An interview recorded**

**Workflow: extend or revise an offer.**

1. On an application at Interview, select **Extend offer**. If no interview was passed, or the offer would
   fill the openings, the page warns you; select **Continue** or **Cancel**.
2. Enter **Start date**, **Respond by** (7 days from today unless you change it), **Amount**,
   **Currency**, **Period** and, if you wish, **Other terms**. The start date must come after the date to
   respond by. Under **Offer letter, optional**, you may attach a PDF of at most 5 MB. The preview shows
   what the applicant will see, the letter included.
3. Select **Send offer**, and **Send offer** again to confirm. The application moves to Offer, and the
   applicant is told at once.
4. Until the applicant answers, **Revise offer** opens the same form with the current terms. Change them,
   select **Revise offer**, then **Send revised offer**.
5. In the same form you can attach another letter, which replaces the current one, or select
   **Remove** followed by the file name to send the offer without a letter. A revision may change only
   the letter. The old letter is not kept, and the applicant is told that the letter changed.

![Figure 62: An offer and its preview](user-manual/offer.jpg)

**Figure 62: An offer and its preview**

**Workflow: reject an application.**

1. On an active application, select **Reject**.
2. Choose a **Reason**: Does not meet the requirements, Another candidate was selected, Interview
   outcome, Position no longer available, or Other. Add a comment for the applicant if you wish. At
   Offer, the page warns that rejecting rescinds the offer.
3. Select **Reject application**, or **Cancel**. A rejection is final, and the applicant is sent the
   reason and the comment.

![Figure 63: Rejecting an application](user-manual/reject.jpg)

**Figure 63: Rejecting an application**

**Workflow: join another organization.**

1. Open **Organizations**. **Your memberships** lists each organization with its status.
2. Under **Join another organization**, search by name or website and select an organization. Enter
   **Your role at …** and **Why you recruit for them**, then select **Send request**.
3. If it is not listed, select **Register a new organization**, fill in its details and the same two
   fields, and select **Send request**.
4. The request waits for the administrator. Until it is decided you can **Cancel request**.

![Figure 64: Memberships of a recruiter](../demo/screenshots/F6d-organizations-memberships.jpg)

**Figure 64: Memberships of a recruiter**

If you belong to more than one organization, the name of the one you act for sits in the header. Choose another from that list to switch; every screen then shows only that organization's postings and applications, and you return to the postings list. The choice is kept when you log out.


### 12.5 Administrator

**Key features:** approve, return or reject submitted postings; approve, question or deny recruiter
and organization requests; see all users; deactivate and reactivate recruiters.

**Navigation:** **Posting approvals**, **Recruiter requests**, **Users**. The **CareerBridge** link in
the header opens the home page, where three cards, **Postings to review**, **Recruiter requests** and **Users**, each open their list.

**Workflow: review a posting.**

1. Open **Posting approvals**. Each submitted posting is shown in full. **Refresh postings** reloads
   the list; "All caught up!" means nothing is waiting.
2. Select **Approve & publish** to put it on the job board at once.
3. Or write the reason in **Administrator review comment** and select **Return for corrections** (the
   recruiter can revise it and send it again) or **Reject**, then confirm (the posting cannot be sent
   again). Without a reason, neither is done.

![Figure 65: Reviewing a posting](../demo/screenshots/Dx-approve-posting.jpg)

**Figure 65: Reviewing a posting**

**Workflow: review a recruiter request.**

1. Open **Recruiter requests**. They are listed oldest first. **Flagged** marks a work email that does
   not match the organization's website.
2. Select a request to see the **Requester**, the organization and, for another organization, the
   **Justification**.
3. Select **Approve**. Or write a **Message to …** and select **Ask for information** (the request
   stays, marked "Information requested") or **Deny** (the message is the reason the requester
   receives). If the organization duplicates one already registered, you approve membership in the
   existing one instead.

![Figure 66: A recruiter request](../demo/screenshots/D3b-request-detail.jpg)

**Figure 66: A recruiter request**

**Workflow: see users and manage recruiters.**

1. Open **Users**. The page counts the users of each role and lists everyone with name, role, email
   and status: Active, Pending verification, Pending approval, Inactive (a denied request) or
   Deactivated.
2. Select **Deactivate** next to an active recruiter. The recruiter can no longer log in, and the
   log-in page says why; the recruiter's postings stay as they are.
3. Select **Reactivate** to let the recruiter log in again at once.

Pending and denied recruiters have no button here: they are decided under **Recruiter requests**.

![Figure 67: Users, with a deactivated recruiter](../demo/screenshots/D3d-recruiter-deactivated.jpg)

**Figure 67: Users, with a deactivated recruiter**
