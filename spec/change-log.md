# CareerBridge — Change Logs

> Part of the CareerBridge specification — see the [index](README.md).

## Change Logs

The main functional, non-functional and documentation changes of each iteration, newest last.

### Iteration I

**Functional changes**

- No application code was written; the 15 use cases of the system were identified and analyzed.

**Non-functional changes**

- Non-functional requirements defined for every use case (section 3.2).
- JavaScript on Node.js chosen as the platform (section 2.2 of that document, replaced in Iteration II).

**Documentation changes**

- Vision and scope, assumptions and the requirements clarifications (sections 1, 2 and 3.3).
- Functional requirements of 15 use cases, with a traceability matrix (sections 3.1 and 3.4).
- Use case diagram and 15 fully-dressed use cases, three per member, with system sequence diagrams and operation contracts (section 4).
- First user interface drafts (section 4.4 of that document, removed later) and the domain model (section 5).

### Iteration II

**Functional changes**

- UC-01 Search Job Postings: search by keyword, location, organization and employment type.
- UC-02 Register as Applicant and Log In: accounts with roles, and a lock after five failed log-ins.
- UC-03 Update Applicant Profile: view and save the profile, upload a resume that replaces the previous one.
- UC-04 Apply for Job: apply with the resume on file; a refusal names its reason.
- UC-11 Create Job Posting, UC-12 Approve Job Posting and UC-13 Expire Job Posting: a recruiter creates and submits a posting, the Administrator approves, returns or rejects it, and it expires after its deadline.

**Non-functional changes**

- Spring Boot backend and Next.js frontend, replacing the Node.js choice of Iteration I; every check runs before a deployment.
- Data in PostgreSQL on Neon; tests run on PostgreSQL in Docker.
- Log-in with signed tokens, and role checks in the backend.
- Automated tests run on every change before it is merged.
- One look for all screens: shared components and theme, on phone, tablet and laptop.

**Documentation changes**

- UC-01 and UC-03 renamed after the Iteration I feedback; UC-01 reduced to one transaction after the Deliverable 3 feedback.
- Domain model corrected: an applicant can register without a resume, and each application keeps a copy of it.
- Sequence diagrams (6), a design class diagram (7), an implementation overview (8) and test cases (9) added. After the Deliverable 3 feedback, the sequence diagrams of UC-01 to UC-04 hold no user interface steps.
- Main architecture decisions recorded, and the project website opened with the group overview.

### Final Deliverable

**Functional changes**

- UC-01 to UC-03: screens redesigned; the search can be cleared; an applicant downloads or deletes the resume on file.
- UC-04 Apply for Job: the page names a closed posting, or one already applied to, before the form.
- UC-05 Track Application Status, UC-06 Withdraw Application and UC-07 Respond to Job Offer: the applicant follows each application with its stage history, withdraws it, and accepts or declines an offer; a filled posting closes by itself.
- UC-08 to UC-10: recruiter and organization registration, memberships in further organizations, and the Administrator's decision on each request.
- UC-11 to UC-13: a recruiter edits their own draft or returned posting and closes their own published one.
- UC-14 Screen Applications: applicants by stage, application review, moving an application forward, interviews and their outcomes, rejection with a reason.
- UC-15 Extend Job Offer: a recruiter extends an offer, with a PDF offer letter if they wish, and revises the terms or the letter until it is answered; the applicant downloads the current letter.
- Administrator: the list of users, and deactivating or reactivating a recruiter.
- Navigation shows only what the logged-in role may use, which answers the Iteration II feedback.
- Password reset, summary cards on the home pages, a color for each role, and the applicant's help assistant.

**Non-functional changes**

- The database schema is built by versioned migrations.
- An audit log records recruiter changes to applications and offers, and requests refused because the posting or application is not the recruiter's or has moved on.
- Simultaneous actions on the same posting are handled in a fixed order when a filled posting closes.
- Acceptance scenarios, written in plain language, run as end-to-end tests; architecture tests keep the backend layers apart.
- Consistent theme, font, and loading, empty and error states.

**Documentation changes**

- Introduction rewritten as an overview of the whole system, the use-case index corrected and material outside the template removed, after the Iteration II feedback.
- Additional features (2.3), setup guide (11) and user manual with screenshots (12) added; the README in the repository explains how to run the application, after the Iteration II feedback.
- UC-01 to UC-03: use cases, sequence diagrams and test cases updated to match the code. UC-11 to UC-13: sequence diagrams and test cases updated, and the multiplicities of their class diagram match the domain model. These test cases name the tester and credit the AI tool, after the Iteration II feedback.
- Sequence diagrams of UC-08 to UC-10 added, and test cases of UC-15, password reset and user administration.
- Requirements added for password reset and administration; domain model extended with audit entries, interviewers and membership requests.
