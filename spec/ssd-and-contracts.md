# CareerBridge — System sequence diagrams and operation contracts

> Part of the CareerBridge specification — see the [index](README.md). Section numbers are those of the project documentation, so references such as "section 4.3" work across files.

### 4.3 System Sequence Diagrams and Operation Contracts

For each use case, the system sequence diagram (SSD) shows the main success scenario with CareerBridge as a black box, and the operation contracts define each system operation. Contract postconditions are written only as instances created or deleted, associations formed or broken and attributes modified, using the classes and attribute names of the domain model in section 5 (attribute names in italics). Messages that only return information are queries and have no contract.

#### UC-01 Search Job Postings

Figure 5 shows SSD-01, the system sequence diagram for the main success scenario of UC-01.

```mermaid
sequenceDiagram
    actor V as Visitor
    participant S as :CareerBridge System
    V->>S: searchPostings(criteria)
    S-->>V: the matching open postings, newest first, with their details
```

**Figure 5: SSD-01: UC-01 Search Job Postings**

1. Visitor to System: searchPostings(criteria); System returns the matching open postings, newest first, with their details (steps 1–2). It is the only transaction of UC-01.

#### CO-01.1: searchPostings

**Operation:** searchPostings(criteria); any criterion may be blank

**Cross-references:** UC-01 steps 1–2, extensions 2a, 2b; FR-UC01.1, FR-UC01.2

**Preconditions:** None

**Postconditions:** None. This is a query operation.

**Output:** The open Job Postings that match the criteria, newest first, with their details.

#### UC-02 Register as Applicant

Figure 6 shows SSD-02, the system sequence diagram for the main success scenario of UC-02.

```mermaid
sequenceDiagram
    actor V as Visitor
    participant S as :CareerBridge System
    V->>S: register(fullName, email, password)
    S-->>V: account created, Applicant logged in
```

**Figure 6: SSD-02: UC-02 Register as Applicant**

1. Visitor to System: register(fullName, email, password); System returns "account created, Applicant logged in" (steps 1–3). No verification email is sent (A15).

#### CO-02.1: register

**Operation:** register(fullName, email, password)

**Cross-references:** UC-02 steps 1–3, extensions 2a–2c; FR-UC02.1, FR-UC02.2, FR-UC02.3

**Preconditions:** The visitor is not logged in.

**Postconditions:**

- An Applicant instance was created with _First Name_ and _Last Name_ from fullName (the last word is the
  last name) and _email_ from email, a hash of password, and its _account Status_ became Active.

**Output:** A session for the new Applicant ([ADR-0010](adr/0010-log-in-with-jwt.md)): the Applicant is
logged in.

#### UC-03 Update Applicant Profile

Figure 7 shows SSD-03, the system sequence diagram for the main success scenario of UC-03 and its extension 5a.

```mermaid
sequenceDiagram
    actor A as Applicant
    participant S as :CareerBridge System
    A->>S: viewProfile()
    S-->>A: profile details and the resume on file, if any
    A->>S: updateProfile(details)
    S-->>A: profile saved
    A->>S: uploadResume(file)
    S-->>A: resume file name and upload date
    A->>S: downloadResume()
    S-->>A: the resume file
    opt the Applicant confirms the deletion (extension 5a)
        A->>S: deleteResume()
        S-->>A: resume deleted, none on file
    end
```

**Figure 7: SSD-03: UC-03 Update Applicant Profile**

1. Applicant to System: viewProfile(); System returns the profile details and the resume on file (steps 1–2).

2. Applicant to System: updateProfile(details); System returns "profile saved" (steps 3–4).

3. Applicant to System: uploadResume(file); System returns the resume file name and upload date (steps 5–6).

4. Applicant to System: downloadResume(); System returns the resume file on file (step 7).

5. Applicant to System: deleteResume(); System deletes the resume on file (extension 5a).

downloadResume() is a query that changes nothing, so it has no contract.

#### CO-03.1: viewProfile

**Operation:** viewProfile()

**Cross-references:** UC-03 steps 1–2; FR-UC03.1

**Preconditions:** The Applicant is logged in.

**Postconditions:** None. This is a query operation.

**Output:** The Applicant's _First Name_ , _Last Name_ , _email_ , _phone #_ , _location_ , _headline_ , _skills_ , _education_ and _work experience_ , and the _file Name_ and _upload Date_ of the Resume on file, if any.

#### CO-03.2: updateProfile

**Operation:** updateProfile(details)

**Cross-references:** UC-03 steps 3–4, extension 4a; FR-UC03.1

**Preconditions:** The Applicant is logged in.

**Postconditions:** The Applicant's _First Name_ , _Last Name_ , _phone #_ , _location_ , _headline_ , _skills_ , _education_ and _work experience_ became the valid values in details.

#### CO-03.3: uploadResume

**Operation:** uploadResume(file)

**Cross-references:** UC-03 steps 5–6, extension 6a; FR-UC03.2, FR-UC03.3

**Preconditions:** The Applicant is logged in.

**Postconditions:** A Resume was created for the accepted file, with its _file Name_ and _upload Date_ , and associated with the Applicant. Any previous Resume of the Applicant was replaced by it and deleted (BR-6); the Resume Snapshots of submitted Applications are unchanged (A6).

#### CO-03.4: deleteResume

**Operation:** deleteResume()

**Cross-references:** UC-03 extensions 5a, 5b; FR-UC03.3, FR-UC03.5

**Preconditions:** The Applicant is logged in and has a Resume on file.

**Postconditions:** The association between the Applicant and the Resume was broken, and the Resume was deleted. The Resume Snapshots of submitted Applications are unchanged (A6).

#### UC-04 Apply for Job

viewPosting(postingId) opens the one posting the Applicant applies to (step 1), by its own link as well as from the job board. It returns the posting's details, or that it no longer accepts applications (extension 1c), and changes nothing, so it has no contract. It belongs to UC-04, not UC-01: the search of UC-01 already returns every posting's details (Deliverable 3 feedback).

startApplication(postingId) only presents the application summary and changes nothing, so it has no contract. The system reads the Applicant's Resume on file itself (UC-03); the Applicant does not send one.

startApplication returns an application start: the posting, the Applicant, the Resume, the Applicant's active Applications, and an optional refusal. A refusal is returned as data, not thrown, so the screen can show it beside the summary and the active list. It makes the checks of submitApplication, in the same order, so the screen shows a refusal up front and never decides one itself: the posting is closed (extension 1c), no Resume (extension 2a), the Applicant already applied to the posting (extension 4c, shown before step 3), and the limit of 5 active Applications (extension 2b).

submitApplication checks them all again, because the posting can close or another application can be submitted while the form is open.

#### CO-04.1: submitApplication

**Operation:** submitApplication(postingId)

**Cross-references:** UC-04 steps 3–7; extensions *a, 3b, 4a–4c, 6a; FR-UC04.2 through FR-UC04.5, FRUC04.7, FR-UC04.8

**Preconditions:**

- The Applicant is logged in.

- The Applicant has chosen an open posting (UC-01).

**Postconditions:**

- An Application instance was created and associated with the Job Posting and with the Applicant.

- The Application's _applicationStatus_ became Applied and its _dateApplied_ became the current date.

- The Application's _resumeSnapshot_ became a copy of the Applicant's Resume on file as it is at submission, its file content included, so replacing the Resume later does not change it (FR-UC03.3, A6). With no Resume on file nothing is created (extension 2a).

- The Application's _statusHistory_ gained the entry Applied with the current date and time.

- A Notification instance was created with _type_ Application confirmation and _status_ Pending, and associated with the Applicant.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- The posting closed after step 1 (extension 4a): no postcondition holds.

- The Applicant already has 5 active applications (extension 4b): no postcondition holds; the active applications are listed.

- The Applicant already applied to this posting (extension 4c): no postcondition holds; the existing application's stage is shown.

- The Notification Service is unavailable (extension 6a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-14 Screen Applications

listPostings() is a query that changes nothing, so it has no contract. Extension 2a is CO-14.5. At step 3 the Recruiter takes up the application from the chosen posting's list.

#### CO-14.1: reviewApplication

**Operation:** reviewApplication(applicationId)

**Cross-references:** UC-14 steps 3–4; extension *a; FR-UC14.2, FR-UC14.9

**Preconditions:** The Recruiter is logged in and is an Active member of the organization they are acting for (BR-14, A16).

**Postconditions:** None for the data: this is a query operation. If the application belongs to another organization, or does not exist, an AuditEntry was created with the _action_ Review application and the _outcome_ Not found (FR-UC14.9, NFR-UC14.4).

**Output:** The Application's _resumeSnapshot_ , the applicant's User details and the Application's _statusHistory_ . If the application belongs to another organization, nothing is returned except "not found".

#### CO-14.2: advanceApplication

**Operation:** advanceApplication(applicationId, fromStage, note)

**Cross-references:** UC-14 steps 5–7; extensions 5b, 5d, 6a, 7a; FR-UC14.3, FR-UC14.4, FR-UC14.5, FR-UC14.8, FR-UC14.10

**Preconditions:** The Recruiter is logged in and is an Active member of the organization they are acting for (BR-14, A16).

**Postconditions:**

- The Application's _applicationStatus_ became the next stage of the pipeline: Screening if it was Applied, or Interview if it was Screening (BR-8).

- The Application's _statusHistory_ gained an entry with the new stage, the current date and time, the Recruiter and the internal note, if one was given.

- An AuditEntry was created with the _action_ Advance, the Recruiter, the organization they act for, the time, and the stages moved from and to (NFR-UC14.4).

- A Notification instance was created with _type_ Stage change and _status_ Pending, and associated with the Applicant who owns the Application's Resume.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- The request does not say which stage the Recruiter saw at step 3 (_fromStage_): no postcondition holds, so a repeated request cannot move an application twice. A move from a stage the Application has since left is extension 6a, below.

- The _note_ is longer than 1000 characters: no postcondition holds except an AuditEntry with the _outcome_ Refused and the stage the Recruiter saw (NFR-UC14.4). The note is not stored in it.

- The move would skip or reverse a stage (extension 5b), or the application is at the Interview stage, where the next step is an offer (UC-15) or a rejection (extension 5c): no postcondition holds except an AuditEntry with the _outcome_ Refused and the stage the Recruiter saw (NFR-UC14.4).

- The application was withdrawn, rejected or moved since step 3 (extension 6a): no postcondition holds except an AuditEntry with the _outcome_ Stale stage; the current stage is shown.

- Several applications are advanced together (extension 5d): the postconditions hold for each application that could be moved, and the others are reported.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### CO-14.3: rejectApplication

**Operation:** rejectApplication(applicationId, fromStage, reason, comment)

**Cross-references:** UC-14 extension 5a; extensions 6a, 7a; FR-UC14.6, FR-UC14.10

**Preconditions:** The Recruiter is logged in and is an Active member of the organization they are acting for (BR-14, A16).

**Postconditions:**

- The Application's _applicationStatus_ became Rejected and its _rejectionReason_ became reason.

- The Application's _statusHistory_ gained an entry Rejected with the current date and time, the Recruiter and the comment, if one was given; the stage at rejection is the entry before it. The comment is for the applicant, so it is also in the Notification below.

- An AuditEntry was created with the _action_ Reject, the Recruiter, the organization they act for, the time and the _reason_ (NFR-UC14.4).

- If the Application was at the Offer stage and the Offer was Pending: the Offer's _status_ became Rescinded. An Offer that had already Expired stays Expired, because rescinding it would rewrite what happened.

- A Notification instance was created with _type_ Rejection and _status_ Pending, and associated with the Applicant who owns the Application's Resume.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- The request does not say which stage the Recruiter saw (_fromStage_), the _reason_ is not one of the fixed list (A18), or the _comment_ is longer than 1000 characters: no postcondition holds (400).

- The application was withdrawn, rejected or moved since step 3 (extension 6a): no postcondition holds except an AuditEntry with the _outcome_ Stale stage; the current stage is shown.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### CO-14.4: recordInterview

**Operation:** recordInterview(applicationId, interviewDetails) for a newly arranged interview, and
recordInterview(applicationId, interviewId, outcome, notes) for an interview that has taken place

**Cross-references:** UC-14 extension 5c; extensions 6a, 7a; FR-UC14.7

**Preconditions:** The Recruiter is logged in and is an Active member of the organization they are acting for (BR-14, A16).

**Postconditions:**

- For a newly arranged interview: an Interview instance was created and associated with the Application, its _roundNumber_ became the next round (1 or 2), and its _scheduledTime_, _format_, _location_ and _interviewers_ became the values in interviewDetails.

- For an interview that has taken place: the Interview's _outcome_ became Passed, Not passed or No-show, and its _notes_ became the notes given, if any (BR-12).

- An AuditEntry was created with the _action_ Record interview (a newly arranged interview) or Record outcome (an interview that has taken place), the Recruiter, the organization they act for, the time and the round (NFR-UC14.4).

- For a newly arranged interview: a Notification instance was created with _type_ Interview details and _status_ Pending, and associated with the Applicant who owns the Application's Resume. Outcomes and notes are never sent (A12).

**Output:** For a newly arranged interview, System hands the new Notification to the Notification Service.

**Exceptions:**

- The application is not at the Interview stage (the current stage is shown and an AuditEntry with the _outcome_ Stale stage is created, extension 6a), already has two Interviews and a third is being arranged (A13), or the Interview already has an _outcome_: no postcondition holds.

- A new interview lacks its date and time, _format_ or _location_ (the _interviewers_ are optional), a text is longer than its limit (_format_ 50, _location_ and _interviewers_ 500, _notes_ 2000 characters), or the _outcome_ is not Passed, Not passed or No-show: no postcondition holds (400).

- The Interview is not one of this Application's: no postcondition holds, and the Recruiter is told it was not found.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### CO-14.5: switchOrganization

**Operation:** switchOrganization(organizationId)

**Cross-references:** UC-14 extension 2a; FR-UC14.11

**Preconditions:** The Recruiter is logged in and is an Active member of the organization named (BR-14, A16).

**Postconditions:**

- The Recruiter's _actingOrganization_ became the organization named. Every later view and action of the Recruiter is for that organization (BR-15).

**Output:** System presents the organization the Recruiter now acts for and the Active organizations they can switch to.

**Exceptions:**

- The Recruiter is not an Active member of the organization named, or no such organization exists: no postcondition holds, and the Recruiter is told it was not found, whichever it is (BR-15).

#### UC-15 Extend Job Offer

startOffer(applicationId) only presents the offer form, or the current terms of an unanswered offer, and changes nothing, so it has no contract.

#### CO-15.1: extendOffer

**Operation:** extendOffer(applicationId, offerTerms)

**Cross-references:** UC-15 steps 4–8; extensions 1a, 5a, 5b, 7a; FR-UC15.3 through FR-UC15.6, FRUC15.9

**Preconditions:** The Recruiter is logged in and is an Active member of at least one organization (BR-14).

**Postconditions:**

- An Offer instance was created and associated with the Application; its _dateExtended_ became the current date, its _startDate_, _salary_ and _terms_ became the values in offerTerms, its _expirationDate_ became the response deadline, and its _status_ became Pending (awaiting the applicant's answer).

- If offerTerms includes an offer letter, an Offer Letter instance was created with its _fileName_, _fileSize_ and _content_, and associated with the Offer.

- The Application's _applicationStatus_ became Offer, and its _statusHistory_ gained the entry Offer with the current date and time and the Recruiter.

- A Notification instance was created with _type_ Offer and _status_ Pending, and associated with the Applicant who owns the Application's Resume.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- The application is not at the Interview stage (extension 1a), or a field is missing or invalid, the offer letter not being a PDF or being over 5 MB included (extension 5a): no postcondition holds.

- Since step 1, the application was withdrawn or rejected, or the posting was filled (extension 5b): no postcondition holds; the current status is shown.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### CO-15.2: reviseOffer

**Operation:** reviseOffer(applicationId, offerTerms, expectedRevision)

**Cross-references:** UC-15 extension 1b; extensions 5a, 5b, 7a; FR-UC15.7, FR-UC15.9

**Preconditions:** The Recruiter is logged in and is an Active member of at least one organization (BR-14).

**Postconditions:**

- The Offer's _startDate_, _salary_, _terms_ and _expirationDate_ became the values in offerTerms, and its _revision_ rose by one.

- If offerTerms includes an offer letter, the Offer's Offer Letter became a new instance with that letter's _fileName_, _fileSize_ and _content_, and any earlier Offer Letter instance was deleted. If offerTerms removes the letter, the Offer's Offer Letter instance was deleted. A change to the letter alone raises _revision_ and records the revision like any other.

- The Application's _statusHistory_ gained an entry recording the revision, with the current date and time and the Recruiter.

- A Notification instance was created with _type_ Offer revised and _status_ Pending, and associated with the Applicant who owns the Application's Resume.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- A field is missing or invalid, the offer letter not being a PDF or being over 5 MB included (extension 5a): no postcondition holds.

- Since step 1, the application was withdrawn or rejected, the applicant answered the offer, the offer was revised by someone else (its _revision_ is no longer expectedRevision), or the posting was closed (extension 5b): no postcondition holds; the current status is shown.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-05 Track Application Status

1. Applicant to System: viewApplications(); System returns the Applicant's applications, current stages, and active application count.

2. Applicant to System: viewApplication(applicationId); System returns the selected application's stage history, interview details, current stage, and available actions.

#### CO-05.1: viewApplications

**Operation:** viewApplications()

**Cross-references:** UC-05 steps 1–2; FR-UC05.1, FR-UC05.7, FR-UC05.8

**Preconditions:** The Applicant is logged in.

**Postconditions:** None. This is a query operation.

**Output:** The Applicant's applications are returned with active applications shown first. Each application includes the posting title, organization, submission date, current stage, and date of the most recent stage change. The Applicant's current active-application count is also returned.

#### CO-05.2: viewApplication

**Operation:** viewApplication(applicationId)

**Cross-references:** UC-05 steps 3–5; extensions *a, 4a–4c, 5a–5b; FR-UC05.2 through FR-UC05.6

**Preconditions:** The Applicant is logged in.

**Postconditions:** None. This is a query operation.

**Output:** If the application belongs to the logged-in Applicant, the system returns the Application's _applicationStatus_ and _statusHistory_ , its Interviews' _roundNumber_, _scheduledTime_, _format_, and _location_ , its _rejectionReason_ when it is Rejected, and the actions currently available to the Applicant.

If the application does not belong to the logged-in Applicant, no application information is returned.

#### UC-06 Withdraw Application

1. Applicant to System: requestWithdrawal(applicationId); System returns the posting details, current stage, and withdrawal warning.

2. Applicant to System: withdrawApplication(applicationId, reason); System asks the Notification Service to notify the posting organization's recruiters and send the Applicant a confirmation, then System returns the withdrawal confirmation and updated active application count.

#### CO-06.1: requestWithdrawal

**Operation:** requestWithdrawal(applicationId)

**Cross-references:** UC-06 steps 1–2; FR-UC06.1, FR-UC06.2

**Preconditions:**

- The Applicant is logged in.

- The application belongs to the Applicant.

- The application is in the Applied, Screening, or Interview stage.

**Postconditions:** None. This is a query operation.

**Output:** The posting title, organization, current application stage, and a warning that withdrawal is final are returned. Under assumption A5, the system also states that the Applicant cannot reapply to the same posting after withdrawal.

#### CO-06.2: withdrawApplication

**Operation:** withdrawApplication(applicationId, reason)

**Cross-references:** UC-06 steps 3–7; extensions 3a, 4a, 4b, 6a; FR-UC06.3 through FR-UC06.9

**Preconditions:**

- The Applicant is logged in.

- The application belongs to the Applicant.

- The application is in the Applied, Screening, or Interview stage.

**Postconditions:**

- The Application's _applicationStatus_ became Withdrawn and its _withdrawnAt_ became the current date.

- The Application's _statusHistory_ gained the entry Withdrawn with the current date and time and the reason, if one was given.

- A Notification instance was created for each recruiter who is an Active member of the posting's Organization, with _type_ Withdrawal and _status_ Pending, and associated with that Recruiter.

- A Notification instance was created with _type_ Withdrawal confirmation and _status_ Pending, and associated with the Applicant.

**Output:** System hands the new Notifications to the Notification Service.

**Exceptions:**

- The application is no longer in an eligible stage (extensions 4a–4b): no postcondition holds.

- The Notification Service is unavailable (extension 6a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-07 Respond to Job Offer

1. Applicant to System (steps 1–2): viewOffer(applicationId); System returns the offer details, terms, and response deadline.

2. Applicant to System (steps 3–5, sent after the Applicant confirms that acceptance is final): acceptOffer(applicationId); System asks the Notification Service to notify the posting's recruiters and to send the Applicant a confirmation (step 7), then returns the acceptance confirmation (step 8).

3. Alternative (extension 3a): Applicant to System: declineOffer(applicationId, reason); System asks the Notification Service to notify the posting's recruiters and to send the Applicant a confirmation, then returns the decline confirmation.

#### CO-07.1: viewOffer

**Operation:** viewOffer(applicationId)

**Cross-references:** UC-07 steps 1–2; FR-UC07.1

**Preconditions:**

- The Applicant is logged in.

- The application belongs to the Applicant.

- The application is in the Offer stage.

**Postconditions:** None. This is a query operation.

**Output:** The system returns the offer details, including the organization, job title, start date, compensation, other offer terms, and response deadline, and the Offer Letter's _fileName_ and _fileSize_ with a way to download its _content_ when the Offer has one. Nobody but the Applicant who owns the application, the posting's recruiters and the Administrator can download it.

#### CO-07.2: acceptOffer

**Operation:** acceptOffer(applicationId, expectedRevision)

**Cross-references:** UC-07 steps 3–8; extensions 5a, 6a, 6b, 6c, 7a; FR-UC07.2, FR-UC07.3, FR-UC07.4, FR-UC07.6 through FR-UC07.11

**Preconditions:**

- The Applicant is logged in.

- The application belongs to the Applicant.

- The application is in the Offer stage.

**Postconditions:**

- The Application's _applicationStatus_ became Hired, and its _statusHistory_ gained the entry Hired with the current date and time.

- The Offer's _status_ became Accepted and its _responseDate_ became the current date.

- If the Job Posting now has as many Hired applications as its _numberOfOpenings_ (extension 6c, Close Job Posting): the Job Posting's _postStatus_ became Closed (Filled), and for each other active Application to it, _applicationStatus_ became Rejected, _rejectionReason_ became "Posting closed" (A3), _statusHistory_ gained the entry Rejected with the current date and time, and any pending Offer on that Application had its _status_ set to Rescinded.

- A Notification instance was created for each recruiter who is an Active member of the posting's Organization, with _type_ Offer accepted and _status_ Pending, and associated with that Recruiter.

- A Notification instance was created with _type_ Acceptance confirmation and _status_ Pending, and associated with the Applicant.

- If the posting closed: a Notification instance was created for the applicant of each Application rejected with it, with _type_ Rejection and _status_ Pending.

**Output:** System hands the new Notifications to the Notification Service.

**Exceptions:**

- The offer is no longer open (extension 6a) or was revised (extension 6b, where `expectedRevision` does not match the Offer's current _revision_): no postcondition holds.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### CO-07.3: declineOffer

**Operation:** declineOffer(applicationId, reason, expectedRevision)

**Cross-references:** UC-07 extension 3a; FR-UC07.2, FR-UC07.3, FR-UC07.5, FR-UC07.6, FR-UC07.8, FR-UC07.9, FR-UC07.11

**Preconditions:**

- The Applicant is logged in.

- The application belongs to the Applicant.

- The application is in the Offer stage.

**Postconditions:**

- The Application's _applicationStatus_ became Offer Declined, and its _statusHistory_ gained the entry Offer Declined with the current date and time and the reason, if one was given.

- The Offer's _status_ became Declined and its _responseDate_ became the current date.

- A Notification instance was created for each recruiter who is an Active member of the posting's Organization, with _type_ Offer declined and _status_ Pending, and associated with that Recruiter.

- A Notification instance was created with _type_ Decline confirmation and _status_ Pending, and associated with the Applicant.

**Output:** System hands the new Notifications to the Notification Service.

**Exceptions:**

- The offer is no longer open (extension 6a) or was revised (extension 6b, where `expectedRevision` does not match the Offer's current _revision_): no postcondition holds.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-08 Register Recruiter and Organization

selectRegisterRecruiter() only opens the registration form and changes nothing, so it has no contract.

#### CO-08.1: submitRecruiterRegistration

**Operation:** submitRecruiterRegistration(recruiterData, organizationData)

**Cross-references:** UC-08 steps 3–5; extensions 4a–4c; FR-UC08.1, FR-UC08.2, FR-UC08.3

**Preconditions:** The visitor is not logged in.

**Postconditions:**

- A Recruiter instance was created with _First Name_ , _Last Name_ , _email_ and _phone #_ from recruiterData, and its _account Status_ became Pending Approval.

- For a new organization: an Organization instance was created with _name_ , _website_ and _description_ from organizationData, and its _organization Status_ became Pending Approval.

- An Organization Membership instance was created and associated with the Recruiter and with the new Organization, or with the existing Organization when the visitor chose to join it (extension 4c); its _status_ became Awaiting Verification and its _requested at_ became the current date.

- A Notification instance was created with _type_ Email verification and _status_ Pending, and associated with the Recruiter.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- Invalid registration data (extension 4a): no postcondition holds; validation errors are returned.

- Existing email (extension 4b): no postcondition holds.

- Existing organization (extension 4c): no Organization instance is created; the Organization Membership is associated with the existing Organization.

#### CO-08.2: verifyRecruiterEmail

**Operation:** verifyRecruiterEmail(token)

**Cross-references:** UC-08 steps 6–8; extensions 6a, 7a; FR-UC08.4

**Preconditions:** The token belongs to the verification email sent to a Recruiter whose Organization Membership has _status_ Awaiting Verification.

**Postconditions:**

- The Organization Membership's _status_ became Pending, which puts the request in the Administrator's approval queue.

- A Notification instance was created with _type_ New recruiter request and _status_ Pending, and associated with the Administrator.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- The verification link has expired (extension 6a): no postcondition holds; the visitor can ask for a new link.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-09 Join Additional Organization

selectJoinOrganization(), searchOrganizations(query) and selectOrganization(organizationId) are queries that change nothing, so they have no contract.

#### CO-09.1: submitMembershipRequest

**Operation:** submitMembershipRequest(organizationId, role, justification)

**Cross-references:** UC-09 steps 5–8; extensions 6a, 6b, 7a; FR-UC09.1, FR-UC09.2

**Preconditions:**

- The recruiter is authenticated.

- The recruiter's account has been approved.

- The recruiter has at least one approved organization membership.

- The target organization exists.

**Postconditions:**

- An Organization Membership instance was created and associated with the Recruiter and the target Organization; its _status_ became Pending and its _requested at_ became the current date.

- A Notification instance was created with _type_ Membership request and _status_ Pending, and associated with the Administrator.

- A Notification instance was created with _type_ Request confirmation and _status_ Pending, and associated with the Recruiter.

**Output:** System hands the new Notifications to the Notification Service.

**Exceptions:**

- The recruiter already belongs to the organization (extension 6a): no postcondition holds; the system says so.

- A request for this organization is already pending (extension 6b): no postcondition holds; the existing request's status is shown.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-10 Approve Recruiter/Organization Request

openApprovalQueue() and selectRequest(requestId) are queries that change nothing, so they have no contract.

#### CO-10.1: approveRequest

**Operation:** approveRequest(requestId)

**Cross-references:** UC-10 steps 5–8; extensions 5c, 6a, 7a; FR-UC10.2, FR-UC10.3

**Preconditions:**

- The Administrator is authenticated.

- The authenticated user has the Administrator role.

- The Organization Membership identified by requestId exists.

- Its _status_ is Pending or Information Requested.

**Postconditions:**

- The Organization Membership's _status_ became Active and its _approved at_ became the current date.

- If the Recruiter's _account Status_ was Pending Approval (a new recruiter from UC-08, including extension 4c), it became Active.

- If the Organization's _organization Status_ was Pending Approval (a new organization), it became Active.

- A Notification instance was created with _type_ Request approved and _status_ Pending, and associated with the Recruiter.

**Output:** System hands the new Notification to the Notification Service.

**Exceptions:**

- The new organization duplicates a registered one (extension 5c): the duplicate Organization instance was deleted, and the Organization Membership was associated with the existing Organization instead.

- The request was cancelled, or already decided by another Administrator (extension 6a): no postcondition holds; the current status is shown.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-11 Create Job Posting

selectCreatePosting() only opens the posting form and changes nothing, so it has no contract.

#### CO-11.1: submitJobPosting

**Operation:** submitJobPosting(organizationId, postingData)

**Cross-references:** UC-11 steps 4–7; extensions *a, 5a, 5b; FR-UC11.2 through FR-UC11.5

A posting saved as a Draft (extension 3b) or Returned by the Administrator (extension 6a) is
submitted by its id, submitJobPosting(postingId). The stored data is validated as postingData would
be; instead of a new instance, the existing Job Posting becomes Pending Approval, and the previous
decision (_approvedBy_, _approvedAt_, _reviewComment_) is cleared.

**Preconditions:**

- The Recruiter is authenticated and approved.

- The Recruiter is an active member of at least one organization (BR-14).

**Postconditions:**

- A Job Posting instance was created and associated with the selected Organization and the creating Recruiter.

- Its _title_ , _description_ , _jobRequirements_ , _location_ , _employmentType_ , _salaryRange_ , _applicationDeadline_ and _numberOfOpenings_ became the values in postingData.

- Its _postStatus_ became Pending Approval and its _approvalStatus_ became Pending.

**Exceptions:**

- Invalid posting data (extensions 5a, 5b): no postcondition holds; validation errors are returned.

- The Recruiter no longer has an active membership in the selected organization (extension *a): no postcondition holds.

- A Draft or Returned posting submitted by its id was created by another Recruiter, or by none, as the sample postings are: no postcondition holds; the posting is unchanged. Only the Recruiter who created a posting may submit it (Recruiter 1 — * Job Posting in the domain model).

- The logged-in account is not a Recruiter: no postcondition holds (403).

#### CO-11.2: updatePosting

**Operation:** updatePosting(postingId, postingData)

**Cross-references:** UC-11 extensions 3b (a Draft reopened) and 6a (a Returned posting revised), 5a, 5b; FR-UC11.7, FR-UC11.8

openPostingForEdit(postingId), which opens the form with the posting's details and, for a Returned
posting, the Administrator's comment, changes nothing, so it has no contract.

**Preconditions:**

- The Recruiter is authenticated.

- The specified posting exists, is a Draft or Returned, and was created by this Recruiter.

**Postconditions:**

- The Job Posting's _title_, _description_, _jobRequirements_, _location_, _employmentType_, _salaryRange_, _applicationDeadline_ and _numberOfOpenings_ became the values in postingData.

- Its _postStatus_, its Organization and, for a Returned posting, its _reviewComment_ stayed as they were; submitting it (CO-11.1) clears the comment.

**Exceptions:**

- Invalid posting data (extensions 5a, 5b): no postcondition holds; the reason is returned (400).

- The posting was created by another Recruiter, or by none: no postcondition holds (403).

- The posting is not a Draft or Returned, for example already submitted: no postcondition holds; the current status is shown (409).

#### UC-12 Approve Job Posting

openPostingApprovalQueue() and selectPosting(postingId) are queries that change nothing, so they have no contract.

#### CO-12.1: approveJobPosting

**Operation:** approveJobPosting(postingId)

**Cross-references:** UC-12 steps 5–8; extensions 6a, 6b, 6c, 7a; FR-UC12.4, FR-UC12.7, FR-UC12.8

**Preconditions:**

- The Administrator is authenticated.

- The authenticated user has the Administrator role.

- The specified posting exists and is in Pending Approval.

**Postconditions:**

- The Job Posting's _postStatus_ became Published and its _date posted_ became the current date.

- Its _approvalStatus_ became Approved, _approvedBy_ became the deciding Administrator, and _approvedAt_ became the current date and time.

- A Notification instance was created for each recruiter who is an Active member of the posting's Organization, with _type_ Posting published and _status_ Pending, and associated with that Recruiter.

**Output:** System hands the new Notifications to the Notification Service.

**Exceptions:**

- The deadline has passed (extension 6a): instead of the postconditions above, the Job Posting's _postStatus_ and _approvalStatus_ became Returned, with a request for a new deadline.

- The organization or the submitting Recruiter is inactive (extension 6b): no postcondition holds; the posting stays pending.

- Another Administrator already decided the posting (extension 6c): no postcondition holds; the current status is shown.

- The Notification Service is unavailable (extension 7a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### UC-13 Expire Job Posting

#### CO-13.1: runExpirationJob

**Operation:** runExpirationJob()

**Cross-references:** UC-13 steps 1–5; extensions 1a, 2a, 2b, 3a, 3b, 4a; FR-UC13.2 through FR-UC13.7

**Preconditions:** The Scheduler is running.

**Postconditions:**

- For each Published Job Posting whose _applicationDeadline_ has passed: _postStatus_ became Closed (Expired).

- For each Pending Approval or Returned Job Posting whose _applicationDeadline_ has passed (extension 2b): _postStatus_ became Expired.

- A Notification instance was created for each recruiter who is an Active member of each affected posting's Organization, with _type_ Posting expired and _status_ Pending, and associated with that Recruiter.

**Output:** System hands the new Notifications to the Notification Service.

**Exceptions:**

- No postings are overdue (extension 2a): no postcondition holds.

- A posting was already closed, for example filled through UC-07 (extension 3a): that posting is left out of the postconditions.

- One posting fails to close (extension 3b): the other postings are still processed, and the failed posting is retried on the next run.

- The Notification Service is unavailable (extension 4a): the postconditions still hold, and each Notification keeps _status_ Pending until the service accepts it.

#### CO-13.2: closePosting

**Operation:** closePosting(postingId)

**Cross-references:** UC-13 extension \*a; Close Job Posting; FR-UC13.9

**Preconditions:**

- The Recruiter is authenticated.

- The specified posting exists.

**Postconditions:**

- The Job Posting's _postStatus_ became Closed, its _closingReason_ became "Closed by recruiter" and its _closedAt_ became the current time.

- The Applications to it kept their _applicationStatus_ (A3).

**Output:** The closed Job Posting.

**Exceptions:**

- The posting was created by another Recruiter, or by none: no postcondition holds (403).

- The posting is not Published, for example already closed or still pending: no postcondition holds; the current status is shown (409).

- The posting's deadline has passed: no postcondition holds (409); the expiration job closes it with reason Expired at its next run.

- No posting has that id: no postcondition holds (404).

#### Log In

Log In is a subfunction written in brief form, so it has no SSD figure. Its forgotten-password path has
two system operations.

#### CO-LI.1: requestPasswordReset

**Operation:** requestPasswordReset(email)

**Cross-references:** Log In (forgotten password); FR-LI.1

**Preconditions:** None. The user is not logged in.

**Postconditions:**

- If a User with that _email_ and a password exists: the User's reset link hash and its expiry, 30 minutes
  ahead, were set, replacing any earlier ones, and a Notification instance was created with _type_ Password
  reset and associated with the User. The Notification's message does not hold the link (NFR-LI.1).

- Otherwise: nothing changed.

**Output:** The same answer in both cases. In a demonstration without mail, the link itself
(`careerbridge.demo.reset-links`, off wherever real people log in, since the link hands over the account).

#### CO-LI.2: resetPassword

**Operation:** resetPassword(token, newPassword)

**Cross-references:** Log In (forgotten password); FR-LI.2, FR-LI.3

**Preconditions:** The token belongs to the latest reset link sent to a User.

**Postconditions:**

- The User's password hash became the hash of newPassword.

- The User's reset link hash and expiry were cleared, so the link works only once.

- The User's failed log-in count and lock were cleared.

**Output:** Confirmation; the user logs in with the new password. A session already open elsewhere lasts
until it ends (8 hours at most, [ADR-0010](adr/0010-log-in-with-jwt.md)).

**Exceptions:**

- The link expired, was replaced or was already used: no postcondition holds; the user can ask for a new link.

- newPassword breaks the rules (A15): no postcondition holds; the link still works.

#### Administration

viewUsers(), which lists every user with their role and account status (FR-ADM.1), is a query that
changes nothing, so it has no contract.

#### CO-ADM.1: deactivateRecruiter

**Operation:** deactivateRecruiter(userId)

**Cross-references:** Minimum scope, Administrator 3; FR-ADM.2

**Preconditions:** The Administrator is logged in. The User is a Recruiter whose _account Status_ is Active.

**Postconditions:**

- The Recruiter's _account Status_ became Inactive. Their Organization Memberships and Job Postings did not change.

**Output:** The Recruiter's row with its new status.

**Exceptions:**

- The User is not a Recruiter, or the account is not Active (pending, denied or already deactivated): nothing changes, and the reason is shown.

#### CO-ADM.2: reactivateRecruiter

**Operation:** reactivateRecruiter(userId)

**Cross-references:** Minimum scope, Administrator 3; FR-ADM.2

**Preconditions:** The Administrator is logged in. The User is a Recruiter whose _account Status_ is Inactive and who has an Active Organization Membership (deactivated, not denied).

**Postconditions:**

- The Recruiter's _account Status_ became Active.

**Output:** The Recruiter's row with its new status.

**Exceptions:**

- The User is not a deactivated Recruiter: nothing changes, and the reason is shown. A denied request is not reopened here.
