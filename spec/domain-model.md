# CareerBridge — Domain model

> Part of the CareerBridge specification — see the [index](README.md). Section numbers are those of the project documentation, so references such as "section 4.3" work across files.

## 5. Domain Model (Analysis)

Figure 5 shows CareerBridge's conceptual classes, their attributes and the associations between them, with multiplicities. It models what exists in the job-board domain: users in their three roles, organizations and memberships, job postings, applications with their resume copy and history, interviews, offers and notifications. The operation contracts are written with these class and attribute names.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}}}%%
classDiagram
    direction LR

    class User {
        userId
        First Name
        Last Name
        email
        phone #
        account Status
        password
        failed log-ins
        locked until
    }
    class Applicant {
        location
        headline
        skills
        education
        work experience
    }
    class Recruiter {
        job title
        email verified
    }
    class Administrator
    class Resume {
        resumeId
        file Name
        file Type
        file Size
        content
        upload Date
    }
    class Application {
        applicationId
        dateApplied
        applicationStatus
        rejectionReason
        withdrawnAt
    }
    class ResumeSnapshot {
        file Name
        file Type
        file Size
        content
    }
    class StatusHistoryEntry {
        status
        date
        changed at
        reason
        note
    }
    class OrganizationMembership {
        status
        membershipId
        requested at
        approved at
        request type
        role
        justification
        review flag
        decided by
        decided at
        decision note
    }
    class Organization {
        organizationId
        name
        organization Status
        website
        description
        timeZone
        industry
        headquarters
        size
    }
    class JobPosting {
        jobPostId
        title
        description
        location
        applicationDeadline
        postStatus
        date posted
        numberOfOpenings
        salaryRange
        approvedBy
        approvedAt
        reviewComment
        employmentType
        jobRequirements
        closingReason
        closedAt
    }
    class Offer {
        offerId
        dateExtended
        startDate
        salary
        terms
        expirationDate
        status
        responseDate
        revision
    }
    class OfferLetter {
        file Name
        file Size
        content
    }
    class Interview {
        interviewId
        roundNumber
        scheduledTime
        format
        location
        interviewers
        outcome
        notes
    }
    class Notification {
        notificationId
        type
        message
        sentAt
        status
    }
    class AuditEntry {
        auditEntryId
        occurred at
        action
        outcome
        target type
        target id
        detail
    }

    User <|-- Applicant
    User <|-- Recruiter
    User <|-- Administrator

    Notification "*" -- "1" User : addressed to
    Applicant "1" -- "0..1" Resume : has on file
    Applicant "1" -- "*" Application : submits
    JobPosting "1" -- "*" Application : receives
    Application "1" -- "1" ResumeSnapshot : resumeSnapshot
    Application "1" -- "1..*" StatusHistoryEntry : statusHistory
    StatusHistoryEntry "*" -- "0..1" Recruiter : moved by
    Recruiter "1" -- "*" OrganizationMembership : holds
    Recruiter "*" -- "0..1" Organization : acting organization
    OrganizationMembership "*" -- "1" Organization : is in
    Organization "1" -- "*" JobPosting : owns
    Recruiter "1" -- "*" JobPosting : creates
    Application "1" -- "0..1" Offer : leads to
    Offer "1" -- "0..1" OfferLetter : attaches
    Application "1" -- "*" Interview : schedules
    AuditEntry "*" -- "1" Recruiter : actor
    AuditEntry "*" -- "0..1" Organization : acting for
```

**Figure 5: CareerBridge domain model**

### 5.1 Classes and attributes

The model of Figure 5, as text. This is what code and tickets refer to. Names are spelled as in
Figure 5.

| Class | Attributes |
| --- | --- |
| User | userId, First Name, Last Name, email, phone #, account Status, password (kept only as a salted hash, NFR-UC02.1), failed log-ins, locked until (A15) |
| Applicant | location, headline, skills, education, work experience (a kind of User) |
| Recruiter | job title, email verified (a kind of User; the organization it acts for is an association, section 5.3) |
| Administrator | none of its own (a kind of User) |
| Resume | resumeId, file Name, file Type, file Size, content, upload Date |
| Application | applicationId, dateApplied, applicationStatus, rejectionReason, withdrawnAt |
| Resume Snapshot | file Name, file Type, file Size, content |
| Status History Entry | status, date, changed at, reason, note |
| Organization Membership | status, membershipId, requested at, approved at, request type, role, justification, review flag, decided by, decided at, decision note |
| Organization | organizationId, name, organization Status, website, description, timeZone, industry, headquarters, size |
| Job Posting | jobPostId, title, description, location, applicationDeadline, postStatus, date posted, numberOfOpenings, salaryRange, approvedBy, approvedAt, reviewComment, employmentType, jobRequirements, closingReason, closedAt |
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

### 5.4 Changes since Iteration 1

Figure 5 replaces the Iteration 1 drawing. An applicant now has at most one resume (0..1), since a
new applicant has none; one resume serves many applications, and each Application keeps its own
Resume Snapshot instead of a link to the Resume. The classes Status History Entry, Offer Letter and
Audit Entry, the Applicant — Application and Recruiter — Organization (acting organization)
associations, and the attributes the use cases need were added, and Job Posting's approvalStatus,
which repeated postStatus, was removed.

### 5.5 Known gaps

A review of the model against the whole specification found these.

| Class | Gap | Where it comes from |
| --- | --- | --- |
| Job Posting | approvedBy is an attribute, not an association to Administrator; no submission date | CO-12.1; UC-12; Close Job Posting |
| Interview | The limit of two rounds (A13) is not in the multiplicity; the service enforces it. A cancelled interview, which A13 does not count, cannot be recorded yet | FR-UC14.7; CO-14.4 |

Wording elsewhere in the specification that does not yet follow 5.1 and 5.3:

- CO-11.1 and CO-12.1 set the Job Posting's _approvalStatus_; the model has no such
  attribute, and _postStatus_ records the same thing.
- CO-14.2, CO-14.3, CO-14.4, CO-15.1 and CO-15.2 say "the Applicant who owns the Application's
  Resume"; it is the Applicant who submitted the Application.
