# CareerBridge — Domain model

> Part of the CareerBridge specification — see the [index](README.md). Section numbers are those of the project documentation, so references such as "section 4.3" work across files.

## 5. Domain Model (Analysis)

Figure 25 shows CareerBridge's conceptual classes, their attributes and the associations between them, with multiplicities. It models what exists in the job-board domain: users in their three roles, organizations and memberships, job postings, applications with their resume copy and history, interviews, offers and notifications. The operation contracts are written with these class and attribute names.

![Figure 25: CareerBridge domain model](diagrams/fig-25-careerbridge-domain-model.png)

**Figure 25: CareerBridge domain model** (as drawn for Iteration 1; sections 5.1 to 5.3 are the current model, and section 5.4 lists where they differ from the figure)

### 5.1 Classes and attributes

The current model, as text. This is what code and tickets refer to. Names are spelled as in
Figure 25; classes and associations that are not in the figure are listed in section 5.4.

| Class | Attributes |
| --- | --- |
| User | userId, First Name, Last Name, email, phone #, account Status, password (kept only as a salted hash, NFR-UC02.1), failed log-ins, locked until (A15) |
| Applicant | location, headline, skills, education, work experience (a kind of User) |
| Recruiter | job title, email verified, acting organization (a kind of User) |
| Administrator | none of its own (a kind of User) |
| Resume | resumeId, file Name, file Type, file Size, content, upload Date |
| Application | applicationId, dateApplied, applicationStatus, rejectionReason, withdrawnAt |
| Resume Snapshot | file Name, file Type, file Size, content |
| Status History Entry | status, date, changed at, reason, note |
| Organization Membership | status, membershipId, requested at, approved at, request type, role, justification, review flag, decided by, decided at, decision note |
| Organization | organizationId, name, organization Status, website, description, timeZone, industry, headquarters, size |
| Job Posting | jobPostId, title, description, location, applicationDeadline, postStatus, date posted, numberOfOpenings, salaryRange, approvalStatus, approvedBy, approvedAt, reviewComment, employmentType, jobRequirements, closingReason, closedAt |
| Offer | offerId, dateExtended, startDate, salary, terms, expirationDate, status, responseDate, revision |
| Offer Letter | file Name, file Size, content |
| Interview | interviewId, roundNumber, scheduledTime, format, location, interviewers, outcome, notes |
| Notification | notificationId, type, message, sentAt, status |
| Audit Entry | auditEntryId, occurred at, action, outcome, target type, target id, detail |

- **Resume Snapshot** is the copy of the resume kept with an application as it was at submission
  (A6), the file's content included, so it outlives a Resume that is replaced or deleted. The
  operation contracts call it the Application's _resumeSnapshot_.
- **Offer Letter** is the PDF a Recruiter attaches to an offer (UC-15 step 3), at most 5 MB. An offer has
  at most one. A revision may add, replace or remove it, and the old file is not kept. The letter stays
  with the offer for as long as the offer exists, whatever its status. Changing the letter alone is a
  revision of the offer, so an applicant who read the old letter cannot accept it by mistake
  (FR-UC07.11, extension 6b).
- **Status History Entry** is one stage an application reached, with the date, the _changed at_ moment
  (empty for an entry made before it was kept, SCRUM-286) and an optional
  reason. A stage a recruiter moved the application to also records that Recruiter and an optional
  internal _note_ (UC-14 step 5), which no applicant sees (NFR-UC14.3). A rejection stores the Recruiter's
  optional comment for the applicant in the same _note_ field; the applicant is sent it in the rejection notice (UC-14 extension 5a). The operation contracts call
  the entries of an application its _statusHistory_.
- An **Interview**'s _location_ holds a place or a meeting link, and its _interviewers_ are the names the Recruiter
  types, as one optional text. Its _outcome_ is empty until the Recruiter records it (FR-UC14.7, CO-14.4).
- A **Job Posting**'s _location_ is On-site, Hybrid or Remote (UC-11 step 3), and its
  _employmentType_ is Full-time, Part-time, Internship, Contract or Temporary. The job board
  filters by these same values (UC-01 step 1).
- An **Organization**'s _timeZone_ is where its deadlines are read: a **Job Posting** stops
  accepting applications at 23:59 on its _applicationDeadline_ in that zone (UC-13 variation 2a,
  NFR-UC13.5). An organization with no zone recorded uses UTC.
- An **Organization Membership** is also the request for it that the Administrator decides (UC-08,
  UC-09, UC-10). Its _status_ is Awaiting Verification, Pending, Information Requested, Active,
  Denied or Cancelled; only Pending and Information Requested are in the approval queue. Its
  _request type_ tells the queue's three kinds apart (UC-10 step 2): a new recruiter with a new
  organization, a new recruiter joining an existing one, or an existing recruiter joining another,
  with or without a new organization (UC-09 extension 3a). _Decided by_ and _decided at_ record the
  Administrator and the time of every decision; the _decision note_ is a denial's reason or the
  question asked (UC-10 extensions 5a, 5b; NFR-UC10.1). A decided request is kept, not deleted.
- A **User**'s _account Status_ is Pending Verification, Pending Approval (a recruiter waiting for
  UC-10, BR-14), Active or Inactive (a recruiter whose only request was denied). An
  **Organization**'s _organization Status_ is Pending Approval, Active or Inactive.
- A **Job Posting** closed by the system or a recruiter keeps why in _closingReason_ (Expired, for
  UC-13; Closed by recruiter, for UC-13 extension \*a; Filled, for UC-07) and when in _closedAt_, a UTC instant.

### 5.2 Generalization

Applicant, Recruiter and Administrator are specializations of User.

### 5.3 Associations

Multiplicities are read as "one A is linked to … B".

| From | Multiplicity | To | Multiplicity | Meaning |
| --- | --- | --- | --- | --- |
| Notification | * | User | 1 | A notification is addressed to one user; a user has many notifications. |
| Applicant | 1 | Resume | 0..1 | An applicant has at most one resume on file; a new applicant has none yet. |
| Applicant | 1 | Application | * | An applicant submits applications: at most 5 active (BR-4, A7) and at most one per job posting (A5). |
| Job Posting | 1 | Application | * | An application is for one job posting. |
| Application | 1 | Resume Snapshot | 1 | An application keeps a copy of the resume as it was at submission (role name resumeSnapshot). |
| Application | 1 | Status History Entry | 1..* | An application records each stage it reached (role name statusHistory). |
| Status History Entry | * | Recruiter | 0..1 | A stage a recruiter moved the application to records who moved it; the first entry, made by the applicant, has none. |
| Recruiter | 1 | Organization Membership | * | A recruiter has a membership for each organization they recruit for. |
| Recruiter | * | Organization | 0..1 | A recruiter may name the organization they act for now (A16, FR-UC14.11); it must be one they have an Active membership in, and until they choose, the first they joined is used. |
| Organization Membership | * | Organization | 1 | Each membership is in one organization. |
| Organization | 1 | Job Posting | * | A job posting belongs to one organization. |
| Recruiter | 1 | Job Posting | * | A job posting is created by one recruiter. |
| Application | 1 | Offer | 0..1 | An application has at most one offer. |
| Offer | 1 | Offer Letter | 0..1 | An offer has at most one letter, kept for as long as the offer exists. |
| Application | 1 | Interview | * | An application has any number of interviews. |
| Audit Entry | * | Recruiter | 1 | An audit entry records the recruiter who acted or asked. |
| Audit Entry | * | Organization | 0..1 | An audit entry records the organization the recruiter was acting for; none when they had no Active membership. |

### 5.4 Differences from Figure 25

The figure was drawn for Iteration 1 and has not been redrawn. The text above corrects it in fifteen
places:

| # | Figure 25 | Current model | Why |
| --- | --- | --- | --- |
| 1 | No association between Applicant and Application | Applicant 1 — * Application | UC-04 postcondition: "A new application exists in the Applied stage, linked to the Applicant and the posting". The limit of 5 active applications (BR-4) and the no-reapply rule (A5) are both about the applicant's applications. |
| 2 | Resume 1 — 1 Application | Removed; Application 1 — 1 Resume Snapshot instead | An applicant has one resume and many applications, so 1 — 1 cannot hold. The application must not follow later changes to the resume (A6), so it keeps a copy, not a link to the resume on file. |
| 3 | Applicant 1 — 1 Resume | Applicant 1 — 0..1 Resume | UC-02 postcondition: "An empty applicant profile with no resume has been created". UC-04 extension 2a handles an applicant with no resume. |
| 4 | Application has the attribute resumeSnapshot | Class Resume Snapshot (file Name, file Type, file Size, content) | The copy has its own data ("available as a PDF or DOCX, in the format the applicant uploaded"), so it is a class, not a simple attribute. |
| 5 | Application has the attribute statusHistory | Class Status History Entry (status, date, reason, note, and the Recruiter who moved it) | The history has one entry per stage, each with its own date, an optional reason when an applicant withdraws (CO-06.2) or declines an offer (CO-07.3), and the Recruiter and optional internal note of a move (CO-14.2) or comment of a rejection (CO-14.3), so it is a class, not a simple attribute. |
| 6 | Job Posting has no review comment; approvedBy and approvedAt suggest an approval only | Job Posting has reviewComment; approvedBy and approvedAt record the Administrator who made any decision (approve, return or reject) and when | UC-12 requires comments to return or reject a posting (extensions 5a, 5b), and logs every decision with who decided and when (Special Requirements). |
| 7 | Organization has no time zone | Organization has timeZone | UC-13 variation 2a: a deadline means 23:59 on that date in the organization's time zone (A11, NFR-UC13.5). |
| 8 | Job Posting does not record how or when it closed | Job Posting has closingReason and closedAt | UC-13 closes an overdue posting with the reason Expired and the time it closed (FR-UC13.3). |
| 9 | Applicant has no attributes of its own | Applicant has location, headline, skills, education and work experience | UC-03 step 2 and FR-UC03.1: the applicant views and edits these profile details, so the model keeps them. |
| 10 | Interview has no round number, format, or location | Interview has roundNumber, format, and location | UC-05 step 4, FR-UC05.3, A13, and FR-UC14.7 display and schedule each interview round's number, format, and location. |
| 11 | Offer has no start date, other terms, offer letter, or revision | Offer has startDate, terms, an optional Offer Letter (row 16), and revision | UC-07 step 2 and FR-UC07.1 show start date, terms, and optional offer letter; FR-UC07.11 (ext 6b) detects revised terms before recording a response. |
| 12 | Recruiter has no attributes of its own; Organization has no industry, headquarters or size | Recruiter has job title and email verified; Organization has industry, headquarters and size | UC-08 step 3 asks for them, and UC-10 step 4 shows them to the Administrator. Email verified is UC-08 steps 6-7. |
| 13 | Organization Membership has status, membershipId, requested at and approved at only | It also has request type, role, justification, review flag, decided by, decided at and decision note | CO-09.1 takes the role and the justification; UC-10 step 2 shows the request type and the review flag of A17; UC-10 records who decided, when, and why (NFR-UC10.1). |
| 14 | Interview has no interviewers and an outcome of any text | Interview has interviewers, and its outcome is Passed, Not passed or No-show | UC-14 extension 5c and FR-UC14.7 record who interviews, and CO-14.4 limits the outcome to three values. |
| 15 | No class for the log that NFR-UC14.4 and FR-UC14.9 require | Class Audit Entry (occurred at, action, outcome, target type, target id, detail), with the Recruiter and the Organization they acted for | The Status History Entry holds the stage changes the applicant may see, with a date and no time, and nothing for an interview or a refused request. [ADR-0017](adr/0017-recruiter-audit-log.md). |
| 16 | Offer has the attribute offerLetterFileName | Class Offer Letter (file Name, file Size, content), Offer 1 — 0..1 Offer Letter | The letter is a PDF the applicant downloads (UC-07 step 2), so it has a size and content, like the Resume Snapshot; its type is always PDF. A separate class keeps up to 5 MB out of every read of an Offer. |
| 17 | Status History Entry has a date and no time | It also has changed at, a moment (UTC) beside the date, empty for older entries | NFR-UC14.4 asks for the date and time of every stage change. The date stays the organization's calendar day, as before. [ADR-0019](adr/0019-stage-change-time.md). |

Two more things in the figure are not carried into the text:

- The Organization Membership box shows a line "+ item: attribute". It is a leftover of the
  drawing tool, not an attribute.
- A label "creates\ manages" floats beside the Resume box without touching a line. It is read as
  the meaning of Applicant — Resume.

### 5.5 Known gaps

A review of the model against the whole specification found these.

| Class | Gap | Where it comes from |
| --- | --- | --- |
| Job Posting | approvedBy is an attribute, not an association to Administrator; approvalStatus repeats postStatus; no submission date | CO-12.1; UC-12; Close Job Posting |
| Interview | The limit of two rounds (A13) is not in the multiplicity; the service enforces it. A cancelled interview, which A13 does not count, cannot be recorded yet | FR-UC14.7; CO-14.4 |

Wording elsewhere in the specification that still follows the figure and should be aligned with
5.3:

- CO-14.2, CO-14.3, CO-14.4, CO-15.1 and CO-15.2 say "the Applicant who owns the Application's
  Resume"; it is the Applicant who submitted the Application.
