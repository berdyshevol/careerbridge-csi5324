# CareerBridge — Design

> Part of the CareerBridge specification — see the [index](README.md).

## 6. Sequence Diagrams (Design)

Design sequence diagrams of the implemented use cases, which draw their system operations (closely
related operations share a diagram). Each shows how the
objects of [architecture.md](architecture.md) realize the operations of
[ssd-and-contracts.md](ssd-and-contracts.md):

- a diagram starts at the HTTP request the actor sends to a controller and ends at its response;
  pages and other user-interface steps are left out (Deliverable 3 feedback);
- the controller hands the request to the service method named after the system operation;
- the service applies the business rules, creates and changes entities and calls repositories;
- a refusal is an exception that the controller turns into an HTTP status with a reason in plain
  text or, for refused fields, a field-to-reason map;
- names are the class and method names in the code on `main`; a step that is designed but not
  built yet is drawn anyway, and the text under its diagram says so.

The diagrams are Mermaid source, so GitHub draws them and the Deliverable PDF is rendered from the
same text.

### UC-01 Search Job Postings

One request carries the visitor's criteria, any of them blank, and one answer returns the matching
open postings with all their details (CO-01.1). The service loads the published postings whose
deadline date has not passed anywhere, keeps those still open at this moment in their
organization's time zone (`JobPosting.isOpen`, BR-10) and filters them by each criterion given,
ignoring case: a keyword is part of the title, description or requirements, an organization is part
of its name, and location and employment type match exactly. It returns them newest first
(FR-UC01.1, FR-UC01.2). The controller turns each posting into a `PublicPosting`, which leaves out
who approved it and when, the review comment and the organization's account status, and adds the
moment applications close, so the answer holds no internal data (BR-3). An empty answer is
extension 2a with no criteria, 2b with criteria. If the database fails (extension \*a), no handler
catches the exception, and the answer is Spring's 500.

```mermaid
sequenceDiagram
    actor V as Visitor
    participant JC as JobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant JR as JobPosting<br/>Repository
    participant P as :JobPosting
    participant PP as PublicPosting

    V->>JC: GET /api/postings?keyword&location&organization&employmentType<br/>(criteria left blank are left out)
    JC->>JS: searchPostings(criteria)
    JS->>JR: findWithDeadlineFrom(PUBLISHED, today in the latest zone)
    alt the database fails (ext. *a)
        JR-->>JS: exception
        JS-->>JC: exception
        JC-->>V: 500
    else rows read
        JR-->>JS: List<JobPosting>, newest first
        loop each posting
            JS->>P: isOpen(now)
            P-->>JS: boolean
            JS->>JS: if open, keep it when it matches<br/>each criterion given, ignoring case
        end
        JS-->>JC: List<JobPosting>
        loop each posting
            JC->>PP: of(posting)
            PP-->>JC: PublicPosting
        end
        JC-->>V: 200 List<PublicPosting> with their details<br/>(empty: ext. 2a, 2b)
    end
```

**Figure 6: SD-1 Search Job Postings (UC-01)**

### UC-02 Register as Applicant

The service first normalises the input, collapsing any spaces in the full name and stripping and
lower-casing the email address, the way log-in looks it up, and checks the fields of CO-02.1: a full
name with a last name, a well-formed email address, at most 255 characters each, and the password
policy of A15 (at least 10 characters, including a letter and a number; at most 72 bytes, which
BCrypt reads). Every invalid field comes back at once with its reason (extensions 2a, 2c). Only then
does the service look the address up and refuse it if an account already exists (2b). Otherwise it
creates the Applicant as Active, keeps only a hash of the password and saves it; the unique
constraint on the email turns two registrations at the same moment into the same refusal. No
verification email is sent (A15): LogInService signs a token for the new Applicant (ADR-0010), and
the answer carries it, so the Applicant is logged in. The whole registration is one transaction:
if the system fails at any point (extension \*a), the database or the token signing, no handler
catches the exception, nothing is saved, and the answer is Spring's 500.

```mermaid
sequenceDiagram
    actor V as Visitor
    participant RC as Registration<br/>Controller
    participant RS as Registration<br/>Service
    participant AR as AccountRules
    participant UR as UserRepository
    participant PE as PasswordEncoder
    participant LS as LogInService
    participant LR as LoggedInResponse

    Note over V: ext. 1a: a visitor who wants a recruiter account registers<br/>through UC-08 (POST /api/recruiters), not this request
    V->>RC: POST /api/applicants<br/>{fullName, email, password}
    RC->>RS: register(fullName, email, password)
    Note over RC,LS: ext. *a: any exception no handler catches (UserRepository, PasswordEncoder,<br/>LogInService) rolls the transaction back, nothing is saved, and Spring answers 500
    RS->>AR: name(fullName)
    AR-->>RS: name
    RS->>AR: email(email)
    AR-->>RS: address
    RS->>AR: checkFullName(name, errors)
    RS->>AR: checkEmail(address, errors)
    RS->>AR: checkPassword(password, errors)

    alt invalid fields (ext. 2a, 2c)
        RS-->>RC: RegistrationRefusedException(errors)
        RC->>RC: handleRefused(ex)
        RC-->>V: 400 {field: reason}, nothing saved
    else fields valid
        RS->>UR: findByEmailIgnoreCase(address)
        alt email already registered (ext. 2b)
            UR-->>RS: Optional<User> (present)
            RS-->>RC: AlreadyRegisteredException
            RC->>RC: handleAlreadyRegistered(ex)
            RC-->>V: 409 "An account already exists for this email address. Log in instead."
        else all checks pass
            UR-->>RS: Optional<User> (empty)
            create participant A as :Applicant
            RS->>A: new Applicant()
            RS->>AR: firstName(name)
            AR-->>RS: first name
            RS->>A: setFirstName(first name)
            RS->>AR: lastName(name)
            AR-->>RS: last name
            RS->>A: setLastName(last name)
            RS->>A: setEmail(address), setAccountStatus(ACTIVE)
            RS->>PE: encode(password)
            PE-->>RS: hash
            RS->>A: setPasswordHash(hash)
            RS->>UR: saveAndFlush(applicant)
            alt same email registered at the same moment (ext. 2b)
                UR-->>RS: DataIntegrityViolationException
                RS-->>RC: AlreadyRegisteredException
                RC->>RC: handleAlreadyRegistered(ex)
                RC-->>V: 409 "An account already exists for this email address. Log in instead."
            else saved
                UR-->>RS: Applicant
                RS->>LS: startSession(applicant)
                alt the system fails (ext. *a)
                    LS-->>RS: exception
                    RS-->>RC: exception, the transaction rolls back: nothing saved
                    RC-->>V: 500
                else session started
                    Note over LS: JwtEncoder signs the token (HS256):<br/>subject email, claim role=APPLICANT,<br/>issued now, expires in 8 h
                    LS-->>RS: LoggedIn(token, applicant)
                    RS-->>RC: LoggedIn
                    RC->>LR: from(loggedIn)
                    LR-->>RC: LoggedInResponse
                    RC-->>V: 201 LoggedInResponse {token, user}
                end
            end
        end
    end
```

**Figure 7: SD-8 Register as an applicant (UC-02)**

### UC-03 Update Applicant Profile

Viewing and saving the profile and downloading the resume on file (SD-9, CO-03.1, CO-03.2 and the
query downloadResume) and uploading and deleting a resume (SD-10, CO-03.3 and CO-03.4) are built. The logged-in Applicant is the subject of the session token (ADR-0010); the
controller passes that email to the service, so an applicant can only ever read and change their own
profile (BR-15). CO-03.2 changes First Name and Last Name, which every User has, and phone #,
location, headline, skills, education and work experience, the profile details of step 2.

**SD-9.** The service reads the Applicant with the resume on file, if any (CO-03.1). On save it
checks the fields (a first and a last name, a well-formed phone number or none, as registration
does not ask for one, and no field longer than its column: 255 characters for the names, location
and headline, 2,000 for skills, 4,000 for education, 10,000 for work experience) and returns every
invalid one with its reason (extension 4a); otherwise it changes the Applicant (CO-03.2). A
download (step 7) reads the same Applicant and answers its Resume's content as an attachment under
the file's name; with no resume on file, or a row saved before uploads kept the file, the answer is
404 (extension 7a). No other role reaches this address, not even the Administrator (BR-15); a recruiter downloads
only the Resume Snapshot of an application (UC-14).
Each
request is one transaction, so a failure at any point (extension \*a) changes nothing and Spring
answers 500. An account deleted while its token is still valid gets 401 (AccountGoneException).

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant PC as ApplicantProfile<br/>Controller
    participant PS as ApplicantProfile<br/>Service
    participant AR as Applicant<br/>Repository
    participant A as :Applicant
    participant R as :Resume
    participant PR as ProfileResponse
    participant RS as ResumeResponse

    AP->>PC: GET /api/applicant/profile (bearer token)
    PC->>PS: viewProfile(email)
    PS->>AR: findByEmailIgnoreCase(email)
    AR-->>PS: Optional<Applicant> (present)
    PS-->>PC: Applicant, with its Resume if any
    PC->>PR: from(applicant)
    PR->>RS: from(resume)
    RS-->>PR: ResumeResponse, or null without a resume
    PR-->>PC: ProfileResponse
    PC-->>AP: 200 ProfileResponse {firstName, lastName, email,<br/>phone, location, headline, skills, education,<br/>workExperience, resume {fileName, uploadDate}}

    AP->>PC: PUT /api/applicant/profile<br/>{firstName, lastName, phone, location,<br/>headline, skills, education, workExperience}
    PC->>PS: updateProfile(email, details)
    Note over PC,AR: ext. *a: any exception no handler catches rolls the transaction back,<br/>the details stay as they were, and Spring answers 500
    PS->>PS: stripped(value) of every field,<br/>firstName and lastName not empty,<br/>wellFormedPhone(phone) unless empty,<br/>checkLength(errors, field, value, maxLength)
    alt invalid fields (ext. 4a)
        PS-->>PC: ProfileRefusedException(fieldErrors)
        PC->>PC: handleRefused(ex)
        PC-->>AP: 400 {field: reason}, nothing saved
    else fields valid
        PS->>PS: viewProfile(email)
        PS->>AR: findByEmailIgnoreCase(email)
        AR-->>PS: Optional<Applicant> (present)
        PS->>A: setFirstName(firstName), setLastName(lastName),<br/>setPhone(nullIfEmpty(phone)), setLocation(nullIfEmpty(location)),<br/>setHeadline(nullIfEmpty(headline)), setSkills(nullIfEmpty(skills)),<br/>setEducation(nullIfEmpty(education)),<br/>setWorkExperience(nullIfEmpty(workExperience))
        PS->>AR: save(applicant)
        AR-->>PS: Applicant
        alt the database fails at the commit (ext. *a)
            PS-->>PC: exception, the transaction rolls back: nothing saved
            PC-->>AP: 500
        else committed
            PS-->>PC: Applicant
            PC->>PR: from(applicant)
            PR->>RS: from(resume)
            RS-->>PR: ResumeResponse, or null without a resume
            PR-->>PC: ProfileResponse
            PC-->>AP: 200 ProfileResponse
        end
    end

    AP->>PC: GET /api/applicant/resume (bearer token)
    PC->>PS: downloadResume(email)
    PS->>PS: viewProfile(email)
    PS->>AR: findByEmailIgnoreCase(email)
    AR-->>PS: Optional<Applicant> (present)
    PS->>A: getResume()
    A-->>PS: Resume, or none
    opt resume on file
        PS->>R: getContent()
        R-->>PS: content, or none
    end
    alt no resume on file, or no file content (ext. 7a)
        PS-->>PC: ResumeNotFoundException
        PC->>PC: handleNotFound(ex)
        PC-->>AP: 404 reason
    else resume on file with its content
        PS-->>PC: Resume
        PC->>R: getFileType(), getFileName(), getContent()
        R-->>PC: fileType, fileName, content
        PC-->>AP: 200 the file content as fileType,<br/>an attachment named fileName
    end
```

**Figure 8: SD-9 Update applicant profile (UC-03)**

**SD-10.** The file comes as a multipart upload. The service accepts only a PDF or DOCX of at most
5 MB: the file name's extension, the type the browser declares (or none, or
`application/octet-stream`) and the file's first bytes (`%PDF`, or the `PK` of the zip a DOCX is)
must agree. An empty file and a file name longer than 255 characters (without its path, which some browsers
send and the service drops) are refused as well. Each
refusal (extension 6a) is a reason in plain text, and the current resume stays. A file over the
multipart limit never reaches the service: `handleTooLarge` answers it with the same reason as a
file over 5 MB. An accepted file becomes a new Resume with its name, type, size, content and upload
date (UTC), stored in the database, and replaces the Applicant's previous one: an applicant has at
most one resume (BR-6). The previous Resume is deleted, as nothing else refers to it: applications
already submitted keep their own Resume Snapshot, an embedded copy with the file's content that
submitApplication (CO-04.1) makes from the resume on file, so replacing the resume changes none of
them (FR-UC03.3, A6). The upload and the deletion are each one transaction, so a failure at
any point (extension \*a) leaves the resume that was on file there and Spring answers 500. No external malware scanner is used
(Iteration 1 feedback). The applicant can also delete the resume on file (extension 5a): the link is
broken first, as the Applicant's row refers to the Resume, and a row saved without its file can be
deleted too; with none on file the answer is 404 (extension 5b). Submitted applications keep their
Resume Snapshot, and an application still being filled in is refused on submit (UC-04 extension 2a).

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant PC as ApplicantProfile<br/>Controller
    participant F as file:<br/>MultipartFile
    participant PS as ApplicantProfile<br/>Service
    participant DF as DocumentFormat
    participant AR as Applicant<br/>Repository
    participant A as :Applicant
    participant RR as Resume<br/>Repository
    participant RS as ResumeResponse

    AP->>PC: POST /api/applicant/resume<br/>(multipart file, bearer token)
    alt the request is over the multipart limit (ext. 6a)
        PC->>PC: handleTooLarge()
        PC-->>AP: 400 "The file is larger than 5 MB. Choose a PDF or DOCX<br/>file of at most 5 MB.", current resume kept
    else within the limit
        PC->>F: getOriginalFilename(), getContentType(), getBytes()
        F-->>PC: originalFileName, contentType, content
        PC->>PS: uploadResume(email, originalFileName, contentType, content)
        Note over PC,RR: ext. *a: any exception no handler catches rolls the transaction back,<br/>the previous resume stays on file, and Spring answers 500
        PS->>PS: check that content is not empty and at most MAX_FILE_SIZE,<br/>fileName = stripped(originalFileName) without its path, at most<br/>MAX_LINE_LENGTH
        loop each DocumentFormat value until one matches
            PS->>DF: matches(fileName, contentType, content)
            DF-->>PS: boolean
        end
        alt any check fails, or no DocumentFormat matches (ext. 6a)
            PS-->>PC: ResumeRefusedException(reason)
            PC->>PC: handleRefused(ex)
            PC-->>AP: 400 reason, current resume kept
        else file accepted
            PS->>PS: viewProfile(email)
            PS->>AR: findByEmailIgnoreCase(email)
            AR-->>PS: Optional<Applicant> (present)
            PS->>A: getResume()
            A-->>PS: previous Resume, if any
            create participant R as :Resume
            PS->>R: new Resume(fileName, format.contentType, content.length,<br/>content, now in UTC)
            PS->>RR: save(resume)
            RR-->>PS: Resume
            PS->>A: setResume(resume)
            PS->>AR: save(applicant)
            AR-->>PS: Applicant
            opt there was a previous resume
                PS->>RR: delete(previous)
                Note over RR: the previous Resume is gone (BR-6),<br/>application snapshots are copies, unchanged (A6)
            end
            alt the database fails at the commit (ext. *a)
                PS-->>PC: exception, the transaction rolls back:<br/>the previous resume stays on file
                PC-->>AP: 500
            else committed
                PS-->>PC: Resume
                PC->>RS: from(resume)
                RS-->>PC: ResumeResponse
                PC-->>AP: 201 ResumeResponse {fileName, uploadDate}
            end
        end
    end

    AP->>PC: DELETE /api/applicant/resume (bearer token)
    PC->>PS: deleteResume(email)
    Note over PC,RR: ext. *a: any exception no handler catches rolls the transaction back,<br/>the resume stays on file, and Spring answers 500
    PS->>PS: viewProfile(email)
    PS->>AR: findByEmailIgnoreCase(email)
    AR-->>PS: Optional<Applicant> (present)
    PS->>A: getResume()
    A-->>PS: Resume, or none
    alt no resume on file (ext. 5b)
        PS-->>PC: ResumeNotFoundException
        PC->>PC: handleNotFound(ex)
        PC-->>AP: 404 "No resume file is on file."
    else resume on file (ext. 5a)
        PS->>A: setResume(null)
        PS->>AR: save(applicant)
        AR-->>PS: Applicant
        PS->>RR: delete(resume)
        alt the database fails at the commit (ext. *a)
            PS-->>PC: exception, the transaction rolls back:<br/>the resume stays on file
            PC-->>AP: 500
        else committed
            PS-->>PC: deleted
            PC-->>AP: 204
        end
    end
```

**Figure 9: SD-10 Upload and delete a resume (UC-03)**

### UC-04 Apply for Job

SD-3 keeps the number it had in Deliverable 3. It shows startApplication, which presents the
application summary, and submitApplication (CO-04.1). The logged-in Applicant is the subject of the
session token (ADR-0010). Only the Applicant role reaches `/api/postings/{postingId}/application`:
a visitor who is not logged in is answered 401 and a Recruiter or Administrator 403 (extensions 1a,
1b). A posting that does not exist is 404.

startApplication only reads. It makes the checks of submitApplication below, in the same order,
and returns the first that fails as a refusal inside the answer, not as an error, so the screen shows
it beside the summary and never decides one itself.

submitApplication checks, in this order: the posting is Published and its deadline day is not over
in the organization's time zone (4a, BR-10); a resume is on file (2a, BR-6); the applicant has never
applied to this posting, in any stage, withdrawn included (4c, A5); and the applicant has fewer than
5 active applications (4b, BR-4). Each refusal is an ApplicationRefusedException with a reason
written for the applicant, which the controller answers with 409. Only then does the service create
the Application. It gets the date applied in the organization's time zone, a Resume Snapshot that
copies the file's content, so a later resume changes nothing (A6), and the first status history
entry, Applied. The unique constraint on applicant and posting turns a double click into the 4c
refusal. The answer carries the new count of active applications for step 7.

Not built yet: the confirmation of step 6 (no Notification is created) and the limit of 5 under
submissions at the same moment to different postings, which the count alone does not hold.

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant AC as Application<br/>Controller
    participant AS as Application<br/>Service
    participant JR as JobPosting<br/>Repository
    participant UR as Applicant<br/>Repository
    participant AR as Application<br/>Repository

    AP->>AC: GET /api/postings/{postingId}/application<br/>(bearer token)
    AC->>AS: startApplication(postingId, email)
    AS->>JR: findById(postingId)
    JR-->>AS: JobPosting
    AS->>UR: findByEmailIgnoreCase(email)
    UR-->>AS: Applicant, with its Resume if any
    AS->>AR: findByApplicantAndApplicationStatusIn(applicant, ACTIVE)
    AR-->>AS: active Applications
    AS->>AR: existsByApplicantAndJobPosting(applicant, posting)
    AR-->>AS: applied before or not
    AS->>AS: refusal = POSTING_CLOSED if not open (ext. 1c),<br/>NO_RESUME if no resume (ext. 2a),<br/>ALREADY_APPLIED if applied before (ext. 4c),<br/>LIMIT_REACHED if 5 active (ext. 2b), else none
    AS-->>AC: ApplicationStart
    AC-->>AP: 200 ApplicationStartResponse {posting, applicant,<br/>resume, activeApplications, activeApplicationCount,<br/>applicationLimit, refusal}

    AP->>AC: POST /api/postings/{postingId}/application<br/>(bearer token)
    AC->>AS: submitApplication(postingId, email)
    AS->>JR: findById(postingId)
    JR-->>AS: JobPosting
    AS->>UR: findByEmailIgnoreCase(email)
    UR-->>AS: Applicant, with its Resume if any
    AS->>AR: countActiveByApplicant(applicant)
    AR-->>AS: active
    Note over AS: refusal(...): the same checks as startApplication, in this order
    AS->>AS: posting.isOpen(now): Published, before 23:59<br/>of the deadline in the organization's zone
    break posting closed (ext. 4a)
        AS-->>AC: ApplicationRefusedException(POSTING_CLOSED)
        AC-->>AP: 409 {reason, message}, nothing saved
    end
    break no resume on file (ext. 2a)
        AS-->>AC: ApplicationRefusedException(NO_RESUME)
        AC-->>AP: 409 {reason, message}, nothing saved
    end
    AS->>AR: existsByApplicantAndJobPosting(applicant, posting)
    AR-->>AS: applied before?
    break applied before, withdrawn included (ext. 4c, A5)
        AS-->>AC: ApplicationRefusedException(ALREADY_APPLIED)
        AC-->>AP: 409 {reason, message}, nothing saved
    end
    break 5 active applications (ext. 4b, BR-4)
        AS-->>AC: ApplicationRefusedException(LIMIT_REACHED)
        AC-->>AP: 409 {reason, message}, nothing saved
    end
    create participant A as :Application
    AS->>A: new Application(applicant, posting,<br/>ResumeSnapshot.of(resume), dateApplied)
    Note over A: applicationStatus Applied, statusHistory gains<br/>Applied with dateApplied, the snapshot copies<br/>the file's content (A6)
    AS->>AR: saveAndFlush(application)
    alt same posting submitted at the same moment (ext. 4c)
        AR-->>AS: DataIntegrityViolationException
        AS-->>AC: ApplicationRefusedException(ALREADY_APPLIED)
        AC-->>AP: 409 {reason, message}, nothing saved
    else saved
        AR-->>AS: Application
        AS-->>AC: SubmittedApplication(application, active + 1)
        AC-->>AP: 201 ApplicationResponse {applicationId,<br/>applicationStatus, activeApplicationCount}
    end
```

**Figure 10: SD-3 Apply for a job (UC-04)**

### UC-05 Track Application Status

Both system operations of UC-05 are read-only and belong to `ApplicantApplicationsController` under
`/api/applicant/applications` (`ROLE_APPLICANT`, ADR-0010); the logged-in Applicant comes from the
session token (`Principal.getName()`). `viewApplications` (CO-05.1) loads every application of that
Applicant, sorts active applications ahead of closed ones by most recent stage change (newest first),
and counts how many of the 5 active slots are in use (FR-UC05.1, FR-UC05.8). Filtering to active or
closed applications (extension 2b, FR-UC05.7) happens on the returned list in the frontend.
`viewApplication` (CO-05.2) loads one application with its posting, stage history, offer and
interviews (`ApplicationRepository.withInterviews`), checks ownership, and turns the entity into an
`ApplicationDetailResponse` that omits recruiter-only fields (`Interview.outcome`, `Interview.notes`,
`Interview.interviewers`, and `StatusHistoryEntry.recruiter` / `note`; BR-12, A12, NFR-UC05.4) while
computing the allowed actions for the current stage (`Application.availableActions`; FR-UC05.5).
Asking for another applicant's application logs a warning and throws `ApplicationNotFoundException`
(`404`, extension \*a, FR-UC05.6, NFR-UC05.2), revealing nothing.

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant AAC as ApplicantApplications<br/>Controller
    participant AS as Application<br/>Service
    participant APR as Applicant<br/>Repository
    participant AR as Application<br/>Repository

    Note over AP,AR: CO-05.1 viewApplications (steps 1–2)
    AP->>AAC: GET /api/applicant/applications<br/>(Bearer token)
    AAC->>AS: viewApplications(applicantEmail)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    APR-->>AS: Applicant
    AS->>AR: findByApplicant(applicant)
    AR-->>AS: List<Application>
    AS->>AS: sort active first by lastStageChangeDate desc,<br/>count active applications
    AS-->>AAC: ApplicantApplications(sorted, activeCount)
    AAC-->>AP: 200 ApplicantApplicationsResponse<br/>{applications, activeApplicationCount, applicationLimit}

    Note over AP,AR: CO-05.2 viewApplication (steps 3–5, ext. *a, 4a–4c, 5a–5b)
    AP->>AAC: GET /api/applicant/applications/{applicationId}<br/>(Bearer token)
    AAC->>AS: viewApplication(applicationId, applicantEmail)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    APR-->>AS: Applicant
    AS->>AR: findWithDetailsByApplicationId(applicationId)
    alt not found or belongs to another applicant (ext. *a, BR-15)
        AR-->>AS: empty or different applicant
        Note over AS: logs warning when non-owner<br/>requests application
        AS-->>AAC: ApplicationNotFoundException
        AAC-->>AP: 404 Not Found (no details revealed)
    else owned by applicant
        AR-->>AS: Application
        AS->>AR: withInterviews(application)
        AR-->>AS: Application (interviews initialized)
        AS-->>AAC: Application
        AAC->>AAC: ApplicationDetailResponse.from(app, now)<br/>(omits outcome, notes, interviewers and recruiter note)
        AAC-->>AP: 200 ApplicationDetailResponse
    end
```

**Figure 11: SD-24 Track application status (UC-05)**

### UC-06 Withdraw Application

Withdrawal uses two operations on `ApplicantApplicationsController`: `requestWithdrawal` (CO-06.1,
read-only) returns the posting title, organization, current stage, the final-withdrawal / no-reapply
warning (A5), and the standard reason list (FR-UC06.2); `withdrawApplication` (CO-06.2) locks the
application row (`ApplicationRepository.findByIdForUpdate`), re-verifies ownership and that the stage
is still `APPLIED`, `SCREENING` or `INTERVIEW` (`Application.isWithdrawable`, FR-UC06.1, FR-UC06.4),
moves the application to `WITHDRAWN`, stamps `withdrawnAt`, appends a `StatusHistoryEntry` with the
optional normalized reason (FR-UC06.5), flushes the change, and recounts active applications so the
freed slot is returned in the confirmation (FR-UC06.6, NFR-UC06.1). The application row stays in the
database for audit and continues to block reapplying to the same posting (FR-UC06.9, A5). Recruiter
and applicant notifications (step 6, extension 6a, FR-UC06.7, FR-UC06.8) are shown as designed and
are not wired into `ApplicationService.withdrawApplication` yet.

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant AAC as ApplicantApplications<br/>Controller
    participant AS as Application<br/>Service
    participant APR as Applicant<br/>Repository
    participant AR as Application<br/>Repository
    participant NS as NotificationService<br/>(designed)

    Note over AP,AR: CO-06.1 requestWithdrawal (steps 1–2)
    AP->>AAC: GET /api/applicant/applications/{applicationId}/withdrawal
    AAC->>AS: requestWithdrawal(applicationId, applicantEmail)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    APR-->>AS: Applicant
    AS->>AR: findWithDetailsByApplicationId(applicationId)
    AR-->>AS: Application (ownership checked)
    AS->>AS: requireWithdrawable(application)
    alt Offer or terminal stage (ext. 4a, 4b)
        AS-->>AAC: ApplicationActionRefusedException(stage, message)
        AAC-->>AP: 409 ActionRefusalResponse {currentStage, message}
    else Applied, Screening or Interview
        AS-->>AAC: WithdrawalPrompt(application, WARNING, REASONS)
        AAC-->>AP: 200 WithdrawalPromptResponse
    end

    Note over AP,NS: CO-06.2 withdrawApplication (steps 3–7, ext. 3a cancels before request)
    AP->>AAC: POST /api/applicant/applications/{applicationId}/withdraw<br/>{reason}
    AAC->>AS: withdrawApplication(applicationId, applicantEmail, reason)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    APR-->>AS: Applicant
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Application (locked, ownership checked)
    AS->>AS: requireWithdrawable(application)
    alt Offer or terminal stage (ext. 4a, 4b)
        AS-->>AAC: ApplicationActionRefusedException(stage, message)
        AAC-->>AP: 409 ActionRefusalResponse, nothing changed
    else eligible active stage
        AS->>AS: setStatus(WITHDRAWN), setWithdrawnAt(now),<br/>append StatusHistoryEntry(WITHDRAWN, date, reason, now)
        AS->>AR: saveAndFlush(application)
        AS->>AR: withInterviews(application)
        AS->>AR: countActiveByApplicant(applicant)
        AR-->>AS: activeCount
        Note over AS,NS: Step 6 / ext. 6a (designed, not built yet): notify recruiters and applicant
        AS-->>AAC: WithdrawnApplication(application, activeCount)
        AAC-->>AP: 200 WithdrawalResponse {application, activeApplicationCount}
    end
```

**Figure 12: SD-25 Withdraw an application (UC-06)**

### UC-07 Respond to Job Offer

Offer responses use four operations on `ApplicantApplicationsController`: `viewOffer` (CO-07.1,
read-only), `downloadOfferLetter` (FR-UC07.12, through `OfferLetterService.forApplicant`),
`acceptOffer` (CO-07.2), and `declineOffer` (CO-07.3). Both response endpoints require
`expectedRevision` in the request body (`400` if omitted) so stale clicks after a recruiter revises
an offer are caught and answered with `409 OFFER_REVISED` carrying the updated terms (extension 6b,
FR-UC07.11). To guarantee a posting never exceeds its `numberOfOpenings` under concurrent
acceptances (FR-UC07.10, NFR-UC07.1, A2), `acceptOffer` looks up the posting ID first and acquires a
pessimistic write lock on the `JobPosting` (`JobPostingRepository.findByIdForUpdate`) before locking
the `Application` (`ApplicationRepository.findByIdForUpdate`), preventing lock-order deadlocks. After
checking that the offer is still `PENDING`, the posting is not `CLOSED`, the response deadline has
not passed in the organization's time zone (`Offer.isExpired`, extension 6a, FR-UC07.6), and hires are
still below `numberOfOpenings`, `acceptOffer` moves the application to `HIRED` and marks the offer
`ACCEPTED`. When `alreadyHired + 1 >= numberOfOpenings` (extension 6c, FR-UC07.7),
`closeFilledPosting` locks the remaining active applications by ascending ID
(`findByJobPostingAndApplicationStatusInForUpdate`), closes the posting with reason `"Filled"`,
rejects every remaining active application with reason `"Posting closed"` (A3), and sets any other
pending offers on that posting to `RESCINDED`. `declineOffer` (extension 3a, FR-UC07.5) moves the
application to `OFFER_DECLINED` with the optional reason, marks the offer `DECLINED`, leaves the
posting open, and returns the updated active slot count. Recruiter/applicant offer-response
notifications and rejection notices on posting closure (step 7, ext. 6c notices, ext. 7a,
FR-UC07.8, FR-UC07.9) are shown as designed and are not wired into `ApplicationService` yet.

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant AAC as ApplicantApplications<br/>Controller
    participant AS as Application<br/>Service
    participant OLS as OfferLetter<br/>Service
    participant APR as Applicant<br/>Repository
    participant JR as JobPosting<br/>Repository
    participant AR as Application<br/>Repository
    participant OLR as OfferLetter<br/>Repository
    participant NS as NotificationService<br/>(designed)

    Note over AP,AR: CO-07.1 viewOffer (steps 1–2)
    AP->>AAC: GET /api/applicant/applications/{applicationId}/offer
    AAC->>AS: viewOffer(applicationId, applicantEmail)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    AS->>AR: findWithDetailsByApplicationId(applicationId)
    alt not at Offer stage or no offer
        AR-->>AS: Application (ownership checked)
        AS-->>AAC: ApplicationActionRefusedException(stage, message)
        AAC-->>AP: 409 ActionRefusalResponse {currentStage, message}
    else at Offer stage
        AR-->>AS: Application (ownership checked)
        AS-->>AAC: Application
        AAC-->>AP: 200 OfferDetailResponse
    end

    Note over AP,OLR: FR-UC07.12 downloadOfferLetter (step 2, variation 2a)
    AP->>AAC: GET /api/applicant/applications/{applicationId}/offer/letter
    AAC->>OLS: forApplicant(applicantEmail, applicationId)
    OLS->>AR: findById(applicationId)
    OLS->>OLR: findByOfferOfferId(offerId)
    OLR-->>OLS: OfferLetter
    OLS-->>AAC: OfferLetter
    AAC-->>AP: 200 application/pdf (attachment) or 404 Not Found

    Note over AP,NS: CO-07.2 acceptOffer (steps 3–8, ext. 6a, 6b, 6c, FR-UC07.10, 400 if revision missing)
    AP->>AAC: POST /api/applicant/applications/{applicationId}/offer/accept<br/>{expectedRevision}
    AAC->>AS: acceptOffer(applicationId, applicantEmail, expectedRevision)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    AS->>AR: findJobPostIdByApplicationId(applicationId)
    AR-->>AS: jobPostId (or 404 if missing)
    AS->>JR: findByIdForUpdate(jobPostId)
    JR-->>AS: JobPosting (locked)
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Application (locked, ownership checked, 404 if foreign)
    AS->>AS: requireRespondableOffer(app, now, expectedRevision)
    alt offer revised (ext. 6b)
        AS-->>AAC: OfferRevisedException(offer)
        AAC-->>AP: 409 OfferRevisedResponse {code: OFFER_REVISED, offer}
    else expired, closed or rescinded (ext. 6a)
        AS-->>AAC: ApplicationActionRefusedException(stage, message)
        AAC-->>AP: 409 ActionRefusalResponse, nothing changed
    else respondable offer
        AS->>AR: countByJobPostingAndApplicationStatus(posting, HIRED)
        AR-->>AS: alreadyHired
        alt alreadyHired >= posting.numberOfOpenings (ext. 6a, FR-UC07.10)
            AS-->>AAC: ApplicationActionRefusedException(stage, message)
            AAC-->>AP: 409 ActionRefusalResponse, nothing changed
        else opening available
            AS->>AS: setStatus(HIRED), offer.setStatus(ACCEPTED),<br/>append StatusHistoryEntry(HIRED, date, now)
            AS->>AR: saveAndFlush(application)
            opt alreadyHired + 1 >= posting.numberOfOpenings (ext. 6c)
                AS->>AR: findByJobPostingAndApplicationStatusInForUpdate(posting, ACTIVE)
                AR-->>AS: remainingActive (locked by ascending id)
                AS->>JR: save(posting: CLOSED, "Filled", closedAt)
                AS->>AR: reject each ("Posting closed"), rescind pending offers, flush()
            end
            AS->>AR: withInterviews(application)
            AS->>AR: countActiveByApplicant(applicant)
            AR-->>AS: activeCount
            Note over AS,NS: Step 7 / ext. 6c, 7a (designed, not built yet): notify recruiters and applicants
            AS-->>AAC: OfferResponseResult(application, activeCount, now)
            AAC-->>AP: 200 OfferResponsePayload {application, activeApplicationCount}
        end
    end

    Note over AP,NS: CO-07.3 declineOffer (ext. 3a, same 400/6a/6b guards, posting stays open)
    AP->>AAC: POST /api/applicant/applications/{applicationId}/offer/decline<br/>{reason, expectedRevision}
    AAC->>AS: declineOffer(applicationId, applicantEmail, reason, expectedRevision)
    AS->>APR: findByEmailIgnoreCase(applicantEmail)
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Application (locked, ownership checked, 404 if foreign)
    AS->>AS: requireRespondableOffer(app, now, expectedRevision),<br/>setStatus(OFFER_DECLINED), offer.setStatus(DECLINED)
    AS->>AR: saveAndFlush(application), withInterviews(application),<br/>countActiveByApplicant(applicant)
    AS-->>AAC: OfferResponseResult(application, activeCount, now)
    AAC-->>AP: 200 OfferResponsePayload {application, activeApplicationCount}
```

**Figure 13: SD-26 Respond to a job offer (UC-07)**

### Applicant Help Assistant (ADR-0016)

The read-only applicant help assistant is exposed at `POST /api/applicant/assistant/chat`
(`ROLE_APPLICANT`, ADR-0010) and executes inside `@Transactional(readOnly = true)` so it never writes
database state. `ApplicantAssistantService.chat` rejects blank messages (`400`,
`AssistantRefusedException`), loads the logged-in Applicant, calls
`ApplicationService.viewApplications`, and initializes interviews through
`ApplicationRepository.withInterviews` without ever reading recruiter-only fields (`Interview.outcome`,
`Interview.notes`; A12, BR-15). When `GeminiChatClient` is configured (`GEMINI_API_KEY`), it builds a
grounded system instruction from those allowed fields and calls Gemini (`mode="gemini"`); when no key
is configured or Gemini returns empty, it falls back automatically to deterministic CareerBridge
guidance (`mode="guided"`) and returns direct navigation links so applicants always perform state
changes through the standard confirmation dialogs of UC-06 and UC-07.

```mermaid
sequenceDiagram
    actor AP as Applicant
    participant ASC as ApplicantAssistant<br/>Controller
    participant AAS as ApplicantAssistant<br/>Service
    participant APR as Applicant<br/>Repository
    participant AS as Application<br/>Service
    participant AR as Application<br/>Repository
    participant GC as GeminiChatClient

    AP->>ASC: POST /api/applicant/assistant/chat<br/>{message, history}
    ASC->>AAS: chat(applicantEmail, message, history)
    alt blank message
        AAS-->>ASC: AssistantRefusedException
        ASC-->>AP: 400 "Enter a question for the assistant."
    else non-empty message
        AAS->>APR: findByEmailIgnoreCase(applicantEmail)
        APR-->>AAS: Applicant
        AAS->>AS: viewApplications(applicantEmail)
        AS-->>AAS: ApplicantApplications
        loop each application
            AAS->>AR: withInterviews(application)
        end
        AAS->>AAS: sanitizeHistory(history),<br/>suggestedLinks(applicant, applications, now)
        AAS->>GC: isConfigured()
        alt Gemini configured and answers
            GC-->>AAS: true
            AAS->>AAS: buildSystemInstruction (omits outcome and notes, A12)
            AAS->>GC: generateReply(systemInstruction, history, message)
            GC-->>AAS: Optional<String> (present)
            AAS-->>ASC: AssistantReply(reply, "gemini", links)
        else not configured or Gemini unavailable
            AAS->>AAS: builtInReply(applicant, applications, message, now)
            AAS-->>ASC: AssistantReply(reply, "guided", links)
        end
        ASC-->>AP: 200 AssistantChatResponse {reply, mode, links}
    end
```

**Figure 14: SD-27 Applicant help assistant (ADR-0016)**

### UC-08 Register Recruiter and Organization

Registration creates the Recruiter as Pending Approval, the Organization as Pending Approval unless
the name already belongs to a registered one (extension 4c), and an Organization Membership as
Awaiting Verification, then asks for email verification. Only a verified request reaches the
Administrator's queue.

The service checks every field first, with the same rules as UC-02 for the name, email and password
plus a job title, and either the new organization's legal name and website (`OrganizationRules.newOrganization`)
or, once the visitor accepted to join, that `joinOrganizationId` names a registered organization (4a).
An email already registered is refused (4b); for an approved recruiter the reason points to UC-09.
The same refusal answers two registrations for one address sent at the same moment, which the unique
email column catches on `saveAndFlush`. A registered organization is one whose normalized legal name
(lower case, punctuation and suffixes such as "Inc." and "Co." dropped) or website domain matches the
new one (FR-UC08.3); the visitor is offered membership in it and, on accepting, sends the registration
again with its `joinOrganizationId` (4c). A name held by an organization still awaiting approval is
refused as a field error, because the column is unique. A work email outside the organization's
website domain is accepted but flagged for the Administrator (4d, A17). The emailed link holds a
random token; only its SHA-256 hash is stored, it expires after 24 hours, and it is cleared once used
(6a). From an expired link the visitor asks for a new one without typing anything: the old token
identifies the recruiter. NotificationService stands in for the Notification Service: it saves each
Notification as Pending and logs it (7a). Without a mail service, a demonstration or the test database
(`careerbridge.demo.verification-links`, or an in-memory database) hands the link back in the answer.

```mermaid
sequenceDiagram
    actor V as Visitor
    participant RC as RecruiterRegistration<br/>Controller
    participant RS as RecruiterRegistration<br/>Service
    participant RU as OrganizationRules
    participant UR as UserRepository
    participant RR as RecruiterRepository
    participant OR as OrganizationRepository
    participant MR as OrganizationMembership<br/>Repository
    participant NS as NotificationService
    participant R as :Recruiter
    participant M as :OrganizationMembership

    V->>RC: POST /api/recruiters<br/>{fullName, jobTitle, email, phone, password,<br/>organization | joinOrganizationId}
    RC->>RS: submitRecruiterRegistration(recruiterData,<br/>organizationData, joinOrganizationId)
    RS->>RS: check name, job title, email, phone, password (AccountRules)
    alt new organization
        RS->>RU: newOrganization(organizationData, errors)
        RU-->>RS: organization, PENDING_APPROVAL, not saved
    else joins a registered organization (ext. 4c accepted)
        RS->>OR: findById(joinOrganizationId)
        Note over RS,OR: missing or not registered: error on organization.name
    end
    alt invalid fields (ext. 4a)
        RS-->>RC: RegistrationRefusedException(fieldErrors)
        RC-->>V: 400 {field: reason}, nothing saved
    else fields valid
        RS->>UR: findByEmailIgnoreCase(email)
        alt email already registered (ext. 4b)
            RS-->>RC: AlreadyRegisteredException(message)
            RC-->>V: 409 {reason: EMAIL_REGISTERED, message}
        else new email
            opt new organization
                RS->>RU: rejectDuplicate(organization, organizationRepository)
                RU->>OR: findAll()
                alt duplicates a registered organization (ext. 4c)
                    RU-->>RC: OrganizationAlreadyRegisteredException(organization)
                    RC-->>V: 409 {reason: ORGANIZATION_REGISTERED, organization}
                end
                RU->>OR: findByName(name)
                alt name held by an organization awaiting approval
                    RU-->>RC: RegistrationRefusedException(organization.name)
                    RC-->>V: 400 {organization.name: reason}
                end
            end
            RS->>R: new Recruiter(), accountStatus PENDING_APPROVAL,<br/>emailVerified false, passwordHash from PasswordEncoder.encode
            RS->>R: startVerification(sha256(token), now + 24 h)
            RS->>RR: saveAndFlush(recruiter)
            alt same email saved by a concurrent registration
                RS-->>RC: AlreadyRegisteredException
                RC-->>V: 409 {reason: EMAIL_REGISTERED, message}
            end
            opt new organization
                RS->>OR: save(organization)
            end
            RS->>RU: reviewFlag(email, organization)
            RU-->>RS: domain mismatch flag or null (ext. 4d)
            RS->>M: new(recruiter, organization, AWAITING_VERIFICATION,<br/>NEW_RECRUITER_NEW_ORGANIZATION or<br/>NEW_RECRUITER_EXISTING_ORGANIZATION, now)
            RS->>M: setReviewFlag(flag)
            RS->>MR: save(membership)
            RS->>NS: notify(recruiter, EMAIL_VERIFICATION, message with link)
            RS-->>RC: RecruiterRegistration(membership, link?)
            RC-->>V: 201 {email, organizationName,<br/>joinsExistingOrganization, verificationLink?}
        end
    end
```

**Figure 11: SD-12 Register a recruiter and organization (UC-08)**

```mermaid
sequenceDiagram
    actor V as Visitor
    participant RC as RecruiterRegistration<br/>Controller
    participant RS as RecruiterRegistration<br/>Service
    participant RR as RecruiterRepository
    participant MR as OrganizationMembership<br/>Repository
    participant NS as NotificationService
    participant R as :Recruiter
    participant M as :OrganizationMembership

    V->>RC: POST /api/recruiters/verification {token}
    RC->>RS: verifyRecruiterEmail(token)
    RS->>RR: findByVerificationTokenHash(sha256(token))
    Note over RS,RR: a blank token is refused before this lookup
    alt no such token: never sent or already used
        RS-->>RC: VerificationLinkException(expired=false)
        RC-->>V: 404 {expired: false, message}
    else link expired (ext. 6a)
        RS-->>RC: VerificationLinkException(expired=true)
        RC-->>V: 410 {expired: true, message}
    else valid
        RS->>R: markEmailVerified()
        Note right of R: emailVerified true,<br/>token hash and expiry cleared
        RS->>MR: findByRecruiterAndStatus(recruiter, AWAITING_VERIFICATION)
        loop each membership
            RS->>M: setStatus(PENDING)
            RS->>NS: notifyAdministrators(NEW_RECRUITER_REQUEST, message)
        end
        RS-->>RC: recruiter
        RC-->>V: 200 {email}
    end

    Note over V,M: ext. 6a: from the expired link the visitor asks for a new one
    V->>RC: POST /api/recruiters/verification/new {token}
    RC->>RS: requestNewVerificationLink(expiredToken)
    RS->>RR: findByVerificationTokenHash(sha256(token))
    alt blank token or no such token
        RS-->>RC: VerificationLinkException(expired=false)
        RC-->>V: 404 {expired: false, message}
    else found
        RS->>R: startVerification(sha256(newToken), now + 24 h)
        RS->>NS: notify(recruiter, EMAIL_VERIFICATION, message with new link)
        RS-->>RC: link, or empty without demo links
        RC-->>V: 202 {verificationLink?}
    end
```

**Figure 12: SD-13 Verify a recruiter's email, or ask for a new link (UC-08)**


### UC-09 Join Additional Organization

Searching organizations is a read of OrganizationRepository and changes nothing
(`GET /api/organizations?query=`, no role; only registered organizations, matched on name and
website). The request is refused if the recruiter is already a member (extension 6a) or has a
request pending (6b); both are MembershipConflictException (409) with the existing status. A
denied or cancelled request does not block a new one. The recruiter's row is locked while the
request is checked, so two requests sent at once are checked one after the other. CO-09.1's
preconditions are checked too: the account is Active and has at least one Active membership.
Extension 3a sends the new organization's details instead of an id; it is created Pending Approval
after the same duplicate check as UC-08. A pending request can be cancelled (\*a).

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant MC as RecruiterMembership<br/>Controller
    participant MS as MembershipService
    participant RR as RecruiterRepository
    participant MR as OrganizationMembership<br/>Repository
    participant OR as OrganizationRepository
    participant RU as OrganizationRules
    participant M as :OrganizationMembership
    participant NS as NotificationService

    R->>MC: POST /api/recruiter/memberships<br/>{organizationId | organization, role, justification}
    alt organizationId given
        MC->>MS: submitMembershipRequest(email, organizationId, role, justification)
        MS->>RR: lockByEmail(email)
        MS->>MR: findByRecruiterAndStatus(recruiter, ACTIVE)
        break no recruiter, not Active, or no Active membership
            MS-->>MC: RecruiterNotApprovedException
            MC-->>R: 403 reason
        end
        MS->>OR: findById(organizationId), registered only
        break organization, role or justification missing or invalid
            MS-->>MC: MembershipRequestRefusedException(fieldErrors)
            MC-->>R: 400 {field: reason}
        end
        MS->>M: new(recruiter, organization, PENDING,<br/>ADDITIONAL_ORGANIZATION, now)
        MS->>M: setRole(role), setJustification(justification)
        MS->>MR: findByRecruiterOrderByRequestedAtAscMembershipIdAsc(recruiter)
        break already a member (ext. 6a)
            MS-->>MC: MembershipConflictException(ACTIVE)
            MC-->>R: 409 {status: ACTIVE, statusLabel, message}
        end
        break request open: AWAITING_VERIFICATION, PENDING<br/>or INFORMATION_REQUESTED (ext. 6b)
            MS-->>MC: MembershipConflictException(status)
            MC-->>R: 409 {status, statusLabel, message}
        end
    else organization details given (ext. 3a)
        MC->>MS: submitMembershipRequest(email, organizationData, role, justification)
        MS->>RR: lockByEmail(email)
        MS->>MR: findByRecruiterAndStatus(recruiter, ACTIVE)
        break not approved
            MS-->>MC: RecruiterNotApprovedException
            MC-->>R: 403 reason
        end
        MS->>RU: newOrganization(organizationData, errors)<br/>PENDING_APPROVAL
        break organization fields, role or justification missing or invalid
            MS-->>MC: MembershipRequestRefusedException(fieldErrors)
            MC-->>R: 400 {field: reason}
        end
        MS->>M: new(recruiter, organization, PENDING,<br/>ADDITIONAL_NEW_ORGANIZATION, now)
        MS->>M: setRole(role), setJustification(justification)
        MS->>RU: rejectDuplicate(organization, organizationRepository)
        RU->>OR: findAll(), findByName(name)
        break registered duplicate (as UC-08 4c)
            RU-->>MC: OrganizationAlreadyRegisteredException
            MC-->>R: 409 {reason: ORGANIZATION_REGISTERED, message, organization}
        end
        break name already waiting for approval
            RU-->>MC: RegistrationRefusedException
            MC-->>R: 400 {organization.name: reason}
        end
        MS->>OR: save(organization)
        MS->>M: setOrganization(organization)
    end
    MS->>MR: save(membership)
    MS->>NS: notifyAdministrators(MEMBERSHIP_REQUEST, ..)
    MS->>NS: notify(recruiter, REQUEST_CONFIRMATION, ..)
    MS-->>MC: membership
    MC-->>R: 201 MembershipResponse {status: PENDING}
```

**Figure 13: SD-14 Ask to join another organization (UC-09)**

### UC-10 Approve Recruiter/Organization Request

Only the Administrator role reaches `/api/admin/**`. The Administrator opens the queue of open
requests, oldest first (`GET /api/admin/requests`, `openApprovalQueue()`: status Pending or
Information Requested; a request whose email is not verified is not in it yet). Opening one
(`GET /api/admin/requests/{requestId}`, `selectRequest(requestId)`) also shows the recruiter's other
Active or open memberships and, for a new organization, the registered organization it duplicates.
Both are reads that change nothing, so they have no contract and no diagram.

The Administrator then approves the request (CO-10.1), denies it (extension 5a) or asks for
information (5b). Denying and asking need a note of at most 2000 characters, which is checked before
anything else and which the requester receives. The request's row is locked, so a second
Administrator waits and then finds it decided; a request no longer Pending or Information Requested
is MembershipConflictException (409, extension 6a), reported as "Approved" when the membership is
Active.

Approval activates the membership and, for a first request, the recruiter's account and the new
organization. If the new organization duplicates a registered one (5c, by name or website domain in
`OrganizationRules`), every request for it is moved to the registered organization and the duplicate
is deleted. A denial makes a Pending Approval organization Inactive when no Active or open request
for it is left, and a Pending Approval account Inactive when the recruiter has no open request left.
Asking for information keeps the request in the queue, marked Information Requested. Every decision
records who decided, when, and the note (NFR-UC10.1).

```mermaid
sequenceDiagram
    actor A as Administrator
    participant AC as AdminMembershipRequest<br/>Controller
    participant AS as MembershipApproval<br/>Service
    participant MR as OrganizationMembership<br/>Repository
    participant OR as OrganizationRepository
    participant RU as OrganizationRules
    participant NS as NotificationService
    participant M as :OrganizationMembership
    participant O as :Organization
    participant RC as :Recruiter

    A->>AC: POST /api/admin/requests/{requestId}/approve<br/>| deny | request-information (NoteRequest {note})
    AC->>AS: approveRequest(requestId, administrator)<br/>| denyRequest | requestInformation(requestId, administrator, note)
    opt deny or request-information
        alt note missing or longer than 2000 characters
            AS-->>AC: MembershipRequestRefusedException(fieldErrors)
            AC-->>A: 400 {reason | question: message}
        end
    end
    AS->>MR: lockById(requestId)
    MR-->>AS: Optional<OrganizationMembership>
    alt not found
        AS-->>AC: MembershipNotFoundException
        AC-->>A: 404 reason
    else not Pending or Information Requested (ext. 6a)
        AS-->>AC: MembershipConflictException(status)
        AC-->>A: 409 {status, statusLabel, "This request is now …. Nothing was changed."}
    end
    alt approve (CO-10.1)
        opt organization is Pending Approval
            AS->>OR: findAll()
            OR-->>AS: List<Organization>
            AS->>RU: registeredDuplicate(organization, organizations)
            RU-->>AS: Optional<Organization>
            alt duplicates a registered organization (ext. 5c)
                AS->>MR: findByOrganization(duplicate)
                MR-->>AS: List<OrganizationMembership>
                AS->>M: setOrganization(registered), for each
                AS->>OR: delete(duplicate)
            else new organization
                AS->>O: setOrganizationStatus(ACTIVE)
            end
        end
        opt recruiter is Pending Approval (first request)
            AS->>RC: setAccountStatus(ACTIVE)
        end
        AS->>M: approve(administrator, now)
        AS->>NS: notify(recruiter, REQUEST_APPROVED, message)
    else deny (ext. 5a)
        AS->>M: recordDecision(DENIED, administrator, now, reason)
        opt organization is Pending Approval
            AS->>MR: findByOrganization(organization)
            MR-->>AS: List<OrganizationMembership>
            opt no Active or open request left
                AS->>O: setOrganizationStatus(INACTIVE)
            end
        end
        opt recruiter is Pending Approval
            AS->>MR: findByRecruiterOrderByRequestedAtAscMembershipIdAsc(recruiter)
            MR-->>AS: List<OrganizationMembership>
            opt no open request left
                AS->>RC: setAccountStatus(INACTIVE)
            end
        end
        AS->>NS: notify(recruiter, REQUEST_DENIED, message with reason)
    else request information (ext. 5b)
        AS->>M: recordDecision(INFORMATION_REQUESTED, administrator, now, question)
        AS->>NS: notify(recruiter, INFORMATION_REQUESTED, message with question)
    end
    AS-->>AC: OrganizationMembership
    AC-->>A: 200 MembershipResponse {status, statusLabel, decisionNote}
```

**Figure 14: SD-15 Approve, deny or ask about a recruiter or organization request (UC-10)**


### UC-11 Create Job Posting

Creating a posting saves it as a Draft (SD-4). Submitting it to the Administrator is a second
request (SD-5, CO-11.1). Only a logged-in Recruiter can make either request.

Both requests check that the Recruiter is an Active member of the posting's organization
(extension \*a, BR-14), and refuse with 403 if not. The posting is linked to the Recruiter who
created it, and only that Recruiter can submit it. The memberships are the Organization Membership
entity of UC-08 to UC-10, read through `RecruiterOrganization`.

Invalid fields are refused with 400 and a reason for the recruiter (extensions 5a, 5b).

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant JC as JobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant OR as Organization<br/>Repository
    participant RR as Recruiter<br/>Repository
    participant MR as OrganizationMembership<br/>Repository
    participant JR as JobPosting<br/>Repository

    R->>JC: POST /api/postings (CreateJobPostingRequest)<br/>with the session token
    JC->>JS: createPosting(request, recruiterEmail)
    JS->>OR: findById(request.organizationId())
    OR-->>JS: Optional<Organization>
    JS->>RR: findByEmailIgnoreCase(recruiterEmail)
    RR-->>JS: Recruiter
    JS->>MR: findByRecruiterAndStatus(recruiter, ACTIVE)
    MR-->>JS: List<OrganizationMembership>
    alt organization not among the Active memberships (ext. *a, BR-14)
        JS-->>JC: throw PostingNotAllowedException(reason)
        JC-->>R: 403 and the reason, nothing saved
    else member of the organization
        JS->>JS: check title, text lengths, deadline not before today,<br/>numberOfOpenings at least 1 (ext. 5a)
        alt organization not found, or a check fails
            JS-->>JC: throw InvalidPostingException(reason)
            JC-->>R: handleInvalidPosting(): 400 and the reason
        else valid
            create participant P as :JobPosting
            JS->>P: new JobPosting(), setOrganization(organization),<br/>setRecruiter(recruiter), setTitle(...), ...
            JS->>P: setPostStatus(DRAFT), setDatePosted(today)
            JS->>JR: save(posting)
            JR-->>JS: JobPosting (Draft)
            JS-->>JC: JobPosting
            JC-->>R: 201 Created, PostingResponse
        end
    end
```

**Figure 19: SD-4 Create a job posting (UC-11)**

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant JC as JobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant JR as JobPosting<br/>Repository
    participant RR as Recruiter<br/>Repository
    participant MR as OrganizationMembership<br/>Repository
    participant P as :JobPosting

    R->>JC: POST /api/postings/{postingId}/submit<br/>with the session token
    JC->>JS: submitJobPosting(postingId, recruiterEmail)
    JS->>JR: findById(postingId)
    JR-->>JS: Optional<JobPosting>
    alt no such posting
        JS-->>JC: throw PostingNotFoundException
        JC-->>R: 404
    end
    JS->>P: wasCreatedBy(recruiterEmail)
    P-->>JS: boolean
    JS->>RR: findByEmailIgnoreCase(recruiterEmail)
    RR-->>JS: Recruiter
    JS->>MR: findByRecruiterAndStatus(recruiter, ACTIVE)
    MR-->>JS: List<OrganizationMembership>
    alt posting created by another recruiter, or by none (CO-11.1)
        JS-->>JC: throw PostingNotAllowedException(reason)
        JC-->>R: handleNotAllowed(): 403 and the reason, nothing changed
    else posting's organization not among the Active memberships (ext. *a, BR-14)
        JS-->>JC: throw PostingNotAllowedException(reason)
        JC-->>R: 403 and the reason, nothing changed
    else postStatus is not DRAFT or RETURNED
        JS-->>JC: throw PostingStateConflictException(current status)
        JC-->>R: handleStatusConflict(): 409 and the status
    else deadline not 1 to 90 days away (ext. 5b)
        JS-->>JC: throw InvalidPostingException(reason)
        JC-->>R: 400 and the allowed range
    else ready to submit
        JS->>P: setPostStatus(PENDING_APPROVAL), setApprovedBy(null),<br/>setApprovedAt(null), setReviewComment(null)
        JS->>JR: save(posting)
        JR-->>JS: JobPosting (Pending Approval)
        JS-->>JC: JobPosting
        JC-->>R: 200, PostingResponse in the approval queue (UC-12)
    end
```

**Figure 20: SD-5 Submit a posting for approval (UC-11)**

A Draft or a Returned posting can be opened and changed before it is submitted (SD-5b, CO-11.2,
extensions 3b and 6a). Only the Recruiter who created it can do this, and only while it is a Draft
or Returned. The same field checks apply as when creating. The organization does not change, and a
Returned posting keeps the Administrator's comment until it is submitted again.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant JC as JobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant JR as JobPosting<br/>Repository
    participant P as :JobPosting

    R->>JC: GET /api/postings/{postingId}/edit<br/>with the session token
    JC->>JS: openPostingForEdit(postingId, recruiterEmail)
    JS->>JS: findOwnDraftOrReturned(postingId, recruiterEmail)
    JS->>JR: findById(postingId)
    JR-->>JS: Optional<JobPosting>
    alt no such posting
        JS-->>JC: throw PostingNotFoundException
        JC-->>R: 404
    else created by another recruiter, or by none
        JS-->>JC: throw PostingNotAllowedException(reason)
        JC-->>R: 403 and the reason
    else not a Draft or Returned
        JS-->>JC: throw PostingStateConflictException(current status)
        JC-->>R: 409 and the status
    else the recruiter's own Draft or Returned posting
        JS-->>JC: JobPosting
        JC-->>R: 200, PostingResponse with its reviewComment
    end

    R->>JC: PUT /api/postings/{postingId} (CreateJobPostingRequest)
    JC->>JS: updatePosting(postingId, request, recruiterEmail)
    JS->>JS: findOwnDraftOrReturned(postingId, recruiterEmail)<br/>(the same refusals as above)
    JS->>JS: validateDetails(request) (ext. 5a, 5b)
    alt a field is missing or invalid
        JS-->>JC: throw InvalidPostingException(reason)
        JC-->>R: 400 and the reason, nothing changed
    else valid
        JS->>P: applyDetails(posting, request)<br/>(organization, status and comment stay)
        JS->>JR: save(posting)
        JR-->>JS: JobPosting
        JS-->>JC: JobPosting
        JC-->>R: 200, the saved posting
    end
```

**Figure 21: SD-5b Reopen and change a posting (UC-11 extensions 3b, 6a)**

### UC-12 Approve Job Posting

The Administrator opens the queue of pending postings, oldest first (SD-6), and approves, returns
or rejects one (SD-7). Only an Administrator can do this. Each decision records who made it and
when. A posting that another Administrator already decided is refused with 409 (extension 6c).

Approval returns the posting to the recruiter if its deadline has passed (6a). It is blocked if the
organization or the submitting Recruiter is no longer active (6b): the Recruiter's account must be
active and their membership of the organization Active, as in UC-11. Returning and rejecting need a comment. Notifications
(step 7) are not built yet.

```mermaid
sequenceDiagram
    actor A as Administrator
    participant AC as AdminJobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant JR as JobPosting<br/>Repository

    A->>AC: GET /api/admin/postings/pending
    AC->>JS: openPostingApprovalQueue()
    JS->>JR: findByPostStatusOrderByDatePostedAscJobPostIdAsc(PENDING_APPROVAL)
    JR-->>JS: List<JobPosting>, oldest first
    JS-->>AC: List<JobPosting>
    AC-->>A: 200 List<PostingResponse> (empty: ext. 2a)
```

**Figure 22: SD-6 Open the posting approval queue (UC-12)**

```mermaid
sequenceDiagram
    actor A as Administrator
    participant AC as AdminJobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant JR as JobPosting<br/>Repository
    participant MR as OrganizationMembership<br/>Repository
    participant P as :JobPosting

    A->>AC: POST /api/admin/postings/{postingId}/approve | return | reject<br/>(DecisionRequest {comment})
    AC->>JS: approveJobPosting | returnJobPosting | rejectJobPosting<br/>(postingId, administrator, comment)
    JS->>JR: findById(postingId)
    JR-->>JS: Optional<JobPosting>
    alt no such posting
        JS-->>AC: throw PostingNotFoundException
        AC-->>A: 404
    else postStatus is not PENDING_APPROVAL (ext. 6c)
        JS-->>AC: throw PostingStateConflictException(current status)
        AC-->>A: handleAlreadyDecided(): 409 and the status
    end
    alt approve
        JS->>P: isPastDeadline(now)
        P-->>JS: boolean
        alt deadline passed (ext. 6a)
            JS->>P: recordDecision(RETURNED, administrator,<br/>"a new deadline is needed")
        else organization inactive, or submitting Recruiter<br/>has no Active membership in it (ext. 6b)
            JS->>MR: findByRecruiterAndStatus(posting.recruiter, ACTIVE)
            MR-->>JS: List<OrganizationMembership>
            JS-->>AC: throw PostingStateConflictException(reason)
            AC-->>A: 409 and the reason, the posting stays pending
        else publish
            JS->>P: recordDecision(PUBLISHED, administrator, comment),<br/>setDatePosted(today)
        end
    else return (ext. 5a) or reject (ext. 5b)
        alt no comment, or comment too long
            JS-->>AC: throw InvalidPostingException(reason)
            AC-->>A: handleInvalidDecision(): 400 and the reason
        else comment given
            JS->>P: recordDecision(RETURNED | REJECTED, administrator, comment)
        end
    end
    JS->>JR: save(posting)
    JR-->>JS: JobPosting
    JS-->>AC: JobPosting
    AC-->>A: 200, PostingResponse with its new status
```

**Figure 23: SD-7 Approve, return or reject a posting (UC-12)**

### UC-13 Expire Job Posting

The Scheduler starts a run every 15 minutes (SD-11). The service finds the postings whose deadline
has passed in their organization's time zone and expires each one in its own transaction, so one
failure does not stop the run; the failed posting is tried again next time (3b). A Published
posting becomes Closed with the reason Expired. A Pending Approval or Returned posting becomes
Expired (2b). A posting that is already closed is skipped (3a). Each run is logged. Notifications
(step 4) are not built yet.

```mermaid
sequenceDiagram
    actor S as Scheduler
    participant SC as JobPostingExpiration<br/>Scheduler
    participant ES as JobPostingExpiration<br/>Service
    participant PR as JobPostingExpiration<br/>Processor
    participant JR as JobPosting<br/>Repository
    participant P as :JobPosting

    S->>SC: runScheduledExpiration()<br/>(at start, then every 15 minutes)
    SC->>ES: runExpirationJob()
    ES->>JR: findByPostStatusInAndApplicationDeadlineLessThanEqual<br/>([PUBLISHED, PENDING_APPROVAL, RETURNED], today in UTC+14)
    JR-->>ES: List<JobPosting>
    ES->>ES: log run started (time, number of postings)
    loop each posting
        ES->>P: isPastDeadline(now)
        P-->>ES: boolean
        opt past 23:59 of its deadline in the organization's time zone
            ES->>PR: expirePosting(postingId, now)<br/>(new transaction)
            PR->>JR: findById(postingId)
            JR-->>PR: Optional<JobPosting>
            alt PUBLISHED
                PR->>P: close("Expired", now)
                PR->>JR: saveAndFlush(posting)
                PR-->>ES: true (closed)
            else PENDING_APPROVAL or RETURNED (ext. 2b)
                PR->>P: setPostStatus(EXPIRED)
                PR->>JR: saveAndFlush(posting)
                PR-->>ES: false
            else already closed, or gone (ext. 3a)
                PR-->>ES: false, nothing changed
            end
            break the posting fails (ext. 3b)
                PR-->>ES: exception
                ES->>ES: log the error, the next run tries it again
            end
        end
    end
    ES->>ES: log run finished (closed, errors)
    ES-->>SC: number of postings closed
```

**Figure 24: SD-11 Expire job postings (UC-13)**

The Recruiter who created a Published posting can also close it before its deadline (SD-11b,
extension \*a, CO-13.2). The posting is closed with the reason Closed by recruiter, and existing
applications keep their stages (A3). The request is refused if another Recruiter created the
posting (403), if it is not Published (409), or if its deadline has already passed (409); in that
case the expiration job closes it as Expired.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant JC as JobPosting<br/>Controller
    participant JS as JobPosting<br/>Service
    participant JR as JobPosting<br/>Repository
    participant P as :JobPosting

    R->>JC: POST /api/postings/{postingId}/close<br/>with the session token
    JC->>JS: closePosting(postingId, recruiterEmail)
    JS->>JR: findById(postingId)
    JR-->>JS: Optional<JobPosting>
    alt no such posting
        JS-->>JC: throw PostingNotFoundException
        JC-->>R: 404
    end
    JS->>P: wasCreatedBy(recruiterEmail)
    P-->>JS: boolean
    alt created by another recruiter, or by none
        JS-->>JC: throw PostingNotAllowedException(reason)
        JC-->>R: handleNotAllowed(): 403 and the reason, nothing changed
    else postStatus is not PUBLISHED
        JS-->>JC: throw PostingStateConflictException(current status)
        JC-->>R: handleStatusConflict(): 409 and the status
    else past its deadline (left to the expiration job)
        JS->>P: isPastDeadline(now)
        P-->>JS: true
        JS-->>JC: throw PostingStateConflictException(reason)
        JC-->>R: 409 and the reason, nothing changed
    else Published and open
        JS->>P: close("Closed by recruiter", now)
        JS->>JR: save(posting)
        JR-->>JS: JobPosting (Closed)
        JS-->>JC: JobPosting
        JC-->>R: 200, PostingResponse Closed, out of public listings
    end
```

**Figure 25: SD-11b Recruiter closes a posting (UC-13 extension \*a)**

### UC-14 Screen Applications

The Recruiter opens their organization's postings, a posting's applicants and one application
(SD-16, CO-14.1), then advances it (SD-17, CO-14.2, with several at once in extension 5d), rejects it
(SD-18, CO-14.3) or records an interview (SD-19, CO-14.4). A recruiter in several organizations
switches the one they act for (SD-20, CO-14.5). Every address is under `/api/recruiter`, which only a
logged-in Recruiter reaches (ADR-0010). A posting or application of an organization the Recruiter is
not acting for is answered 404, the same as one that does not exist, and the attempt is written to
the audit log (extension \*a, BR-15, FR-UC14.9). A change, and a refusal because the application
moved (6a), is written there too (FR-UC14.10, NFR-UC14.4). Each action locks the application's row
before reading its stage, so two recruiters, or a recruiter and the applicant, are decided one after
the other.

**SD-16.** `RecruiterOrganization.activeOrganizationOf` gives the organization the Recruiter acts for:
the one chosen in the header, or else the Active membership joined first (A16). listPostings and
viewPosting are queries without a contract. The list counts each posting's active applications by
stage. A recruiter with no Active membership gets an empty list. A posting with no applications has
an empty applicant list, and the screen says there are none (3a).

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant PC as RecruiterPostings<br/>Controller
    participant PS as RecruiterPostings<br/>Service
    participant AC as RecruiterApplicants<br/>Controller
    participant AS as RecruiterApplications<br/>Service
    participant RO as Recruiter<br/>Organization
    participant JR as JobPosting<br/>Repository
    participant AR as Application<br/>Repository

    R->>PC: GET /api/recruiter/postings
    PC->>PS: listPostings(recruiterEmail)
    PS->>RO: activeOrganizationOf(recruiterEmail)
    RO-->>PS: Optional<Organization>
    alt no Active membership
        PS-->>PC: RecruiterPostings(null, [])
    else acting for an organization
        PS->>AR: countByPostingAndStage(organization, ACTIVE)
        AR-->>PS: List<StageCount>
        PS->>JR: findByOrganizationOrderByDatePostedDescJobPostIdDesc(organization)
        JR-->>PS: List<JobPosting>
        PS-->>PC: RecruiterPostings(organization, postings with counts<br/>and wasCreatedBy(recruiterEmail))
    end
    PC-->>R: 200 RecruiterPostingsResponse

    R->>AC: GET /api/recruiter/postings/{postingId}
    AC->>AS: viewPosting(recruiterEmail, postingId)
    AS->>JR: findById(postingId)
    JR-->>AS: Optional<JobPosting>
    AS->>RO: activeOrganizationOf(recruiterEmail)
    RO-->>AS: Optional<Organization>
    break none, or of another organization (ext. *a)
        AS->>AS: auditLog.refused(VIEW_POSTING, NOT_FOUND)
        AS-->>AC: throw PostingNotFoundException
        AC-->>R: handleNotFound(): 404
    end
    AS->>AR: findByJobPostingAndApplicationStatusIn(posting, ACTIVE)
    AR-->>AS: List<Application>, sorted by stage,<br/>date applied and id
    AS-->>AC: PostingApplicants(posting, applicants)
    AC-->>R: 200 PostingApplicantsResponse (empty list: ext. 3a)

    R->>AC: GET /api/recruiter/applications/{applicationId}
    AC->>AS: reviewApplication(recruiterEmail, applicationId)
    AS->>AR: findWithDetailsByApplicationId(applicationId)
    AR-->>AS: Optional<Application>
    break none, or of another organization (ext. *a)
        AS->>AS: auditLog.refused(REVIEW_APPLICATION, NOT_FOUND)
        AS-->>AC: throw ApplicationNotFoundException
        AC-->>R: 404
    end
    AS->>AR: withHistoryRecruiters(application), withInterviews(application)
    AS-->>AC: ApplicationReview(stage, applicant, resume snapshot,<br/>status history, interviews)
    AC-->>R: 200 ApplicationReviewResponse
```

**Figure 26: SD-16 Open the postings, a posting's applicants and an application (UC-14 steps 1–4, CO-14.1)**

**SD-17.** The request names the stage the recruiter saw (fromStage); without it the controller
answers 400, so a replayed request cannot move an application twice. The pipeline is fixed: Applied
goes to Screening and Screening to Interview; from Interview the next step is an offer (UC-15) or a
rejection, so advancing is refused (5b). The note is for the team and stays out of the applicant's
notice (NFR-UC14.3). Extension 5d sends up to 50 applications in one request. `BatchAdvance` calls
advanceApplication for each one in its own transaction, so a refusal leaves the others alone, and
answers 200 with the result of each.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant AC as RecruiterApplicants<br/>Controller
    participant BA as BatchAdvance
    participant AS as RecruiterApplications<br/>Service
    participant AR as Application<br/>Repository
    participant A as :Application
    participant NS as Notification<br/>Service

    R->>AC: POST /api/recruiter/applications/{applicationId}/advance<br/>{fromStage, note}
    break no fromStage
        AC-->>R: 400 "Say which stage the application is at."
    end
    AC->>AS: advanceApplication(recruiterEmail, applicationId, fromStage, note)
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Optional<Application> (row locked)
    break none, or of another organization (ext. *a)
        AS-->>AC: throw ApplicationNotFoundException
        AC-->>R: 404, attempt audited
    end
    break stage is no longer fromStage (ext. 6a)
        AS->>AS: auditLog.refused(ADVANCE, STALE_STAGE)
        AS-->>AC: throw ApplicationActionRefusedException(current)
        AC-->>R: 409 ActionRefusalResponse {currentStage, message}
    end
    AS->>AS: nextStage(current), cleanNote(note)
    break no next stage (ext. 5b), or the note is too long
        AS->>AS: auditLog.refused(ADVANCE, REFUSED)
        AS-->>AC: ApplicationActionRefusedException: 409,<br/>or StageNoteTooLongException: 400
        AC-->>R: 409 or 400 and the reason
    end
    AS->>A: setApplicationStatus(next)
    AS->>A: statusHistory.add(StatusHistoryEntry.advancedBy(next, today, now, recruiter, note))
    AS->>AS: auditLog.done(ADVANCE, "Applied to Screening")
    AS->>NS: notify(applicant, STAGE_CHANGE, title and new stage)
    AS-->>AC: ApplicationReview
    AC-->>R: 200 ApplicationReviewResponse

    R->>AC: POST /api/recruiter/applications/advance<br/>{items: [{applicationId, fromStage}]} (ext. 5d)
    break empty, over 50, an item without fromStage, or an id twice
        AC-->>R: 400 and the reason
    end
    AC->>BA: advance(recruiterEmail, items)
    loop each item, in its own transaction
        BA->>AS: advanceApplication(recruiterEmail, applicationId, fromStage, null)
        alt moved
            AS-->>BA: ApplicationReview
        else refused (ext. 5b, 6a)
            AS-->>BA: ApplicationActionRefusedException(current)
        else not found (ext. *a)
            AS-->>BA: ApplicationNotFoundException
        end
    end
    BA-->>AC: List<Result(applicationId, moved, stage, reason)>
    AC-->>R: 200 AdvanceApplicationsResponse
```

**Figure 27: SD-17 Advance an application, or several together (UC-14 steps 5–7, extension 5d, CO-14.2)**

**SD-18.** A rejection is final (A8) and frees the applicant's slot (BR-4). It is refused for an
application that is no longer active, or not at the stage the recruiter saw (6a). The reason must be
one of the list (A18); the comment is optional and goes to the applicant. At the Offer stage a
pending offer becomes Rescinded.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant AC as RecruiterApplicants<br/>Controller
    participant AS as RecruiterApplications<br/>Service
    participant AR as Application<br/>Repository
    participant A as :Application
    participant NS as Notification<br/>Service

    R->>AC: POST /api/recruiter/applications/{applicationId}/reject<br/>{fromStage, reason, comment}
    break no fromStage
        AC-->>R: 400
    end
    AC->>AS: rejectApplication(recruiterEmail, applicationId,<br/>fromStage, reason, comment)
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Optional<Application> (row locked)
    break none, or of another organization (ext. *a)
        AS-->>AC: throw ApplicationNotFoundException
        AC-->>R: 404, attempt audited
    end
    break no longer active, or not at fromStage (ext. 6a)
        AS->>AS: auditLog.refused(REJECT, STALE_STAGE)
        AS-->>AC: throw ApplicationActionRefusedException(current)
        AC-->>R: 409 ActionRefusalResponse
    end
    break reason not in RejectionReasons.ALL, or comment too long
        AS-->>AC: RejectionReasonInvalidException or StageNoteTooLongException
        AC-->>R: 400 and the reason
    end
    AS->>A: setApplicationStatus(REJECTED), setRejectionReason(reason)
    opt the application holds a Pending offer (ext. 5a at the Offer stage)
        AS->>A: getOffer().setStatus(RESCINDED)
    end
    AS->>A: statusHistory.add(advancedBy(REJECTED, today, now, recruiter, comment))
    AS->>AS: auditLog.done(REJECT, reason)
    AS->>NS: notify(applicant, REJECTION, title, reason and comment)
    AS-->>AC: ApplicationReview
    AC-->>R: 200 ApplicationReviewResponse (Rejected)
```

**Figure 28: SD-18 Reject an application (UC-14 extension 5a, CO-14.3)**

**SD-19.** At the Interview stage the recruiter records a round already arranged with the applicant,
two at most (A13), and later its outcome (5c). The applicant is told when and where a new round is,
but never the interviewers, the outcome or the notes (A12). An outcome, once recorded, cannot be
changed.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant AC as RecruiterApplicants<br/>Controller
    participant AS as RecruiterApplications<br/>Service
    participant AR as Application<br/>Repository
    participant A as :Application
    participant NS as Notification<br/>Service

    R->>AC: POST /api/recruiter/applications/{applicationId}/interviews<br/>{scheduledTime, format, location, interviewers}
    AC->>AS: recordInterview(recruiterEmail, applicationId, InterviewDetails)
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Optional<Application> (row locked)
    break none, or of another organization (ext. *a)
        AS->>AS: auditLog.refused(RECORD_INTERVIEW, NOT_FOUND)
        AS-->>AC: throw ApplicationNotFoundException
        AC-->>R: 404
    end
    break not at Interview (ext. 6a)
        AS->>AS: auditLog.refused(RECORD_INTERVIEW, STALE_STAGE)
        AS-->>AC: throw ApplicationActionRefusedException(current)
        AC-->>R: 409 ActionRefusalResponse
    end
    break already 2 rounds (A13), not audited
        AS-->>AC: throw ApplicationActionRefusedException(current)
        AC-->>R: 409 ActionRefusalResponse
    end
    AS->>AS: cleanInterview(details)
    break no time, format or location, or a field too long
        AS-->>AC: throw InterviewDetailsInvalidException
        AC-->>R: handleInterviewInvalid(): 400 and the reason, not audited
    end
    create participant I as :Interview
    AS->>I: new Interview(application, round, scheduledTime,<br/>format, location, interviewers)
    AS->>A: interviews.add(interview)
    AS->>AS: auditLog.done(RECORD_INTERVIEW, "Round n")
    AS->>NS: notify(applicant, INTERVIEW_DETAILS,<br/>round, time, format, location)
    AS-->>AC: ApplicationReview
    AC-->>R: 200 ApplicationReviewResponse

    R->>AC: PUT /api/recruiter/applications/{applicationId}/interviews/{interviewId}/outcome<br/>{outcome, notes}
    AC->>AS: recordInterview(recruiterEmail, applicationId,<br/>interviewId, outcome, notes)
    AS->>AR: findByIdForUpdate(applicationId)
    AR-->>AS: Optional<Application> (row locked)
    break none, or of another organization (ext. *a)
        AS->>AS: auditLog.refused(RECORD_OUTCOME, NOT_FOUND)
        AS-->>AC: throw ApplicationNotFoundException
        AC-->>R: 404
    end
    break not at Interview (ext. 6a)
        AS->>AS: auditLog.refused(RECORD_OUTCOME, STALE_STAGE)
        AS-->>AC: throw ApplicationActionRefusedException(current)
        AC-->>R: 409 ActionRefusalResponse
    end
    break no such round of this application, not audited
        AS-->>AC: throw InterviewNotFoundException
        AC-->>R: 404
    end
    break the outcome of the round is already recorded, not audited
        AS-->>AC: throw ApplicationActionRefusedException(current)
        AC-->>R: 409
    end
    break no outcome, or the notes are too long, not audited
        AS-->>AC: throw InterviewDetailsInvalidException
        AC-->>R: 400 and the reason
    end
    AS->>I: setOutcome(outcome), setNotes(notes)
    AS->>AS: auditLog.done(RECORD_OUTCOME, "Round n: Passed")
    AS-->>AC: ApplicationReview
    AC-->>R: 200 ApplicationReviewResponse
```

**Figure 29: SD-19 Record an interview and its outcome (UC-14 extension 5c, CO-14.4)**

**SD-20.** CO-14.5 switchOrganization is realized by `RecruiterOrganization.switchTo`. The organization
named must be one of the Recruiter's Active memberships; otherwise it is answered 404, whether it
exists or not (BR-15). Every later view and action is for the organization chosen.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant OC as RecruiterActingOrganization<br/>Controller
    participant RO as Recruiter<br/>Organization
    participant RR as Recruiter<br/>Repository
    participant MR as OrganizationMembership<br/>Repository
    participant RC as :Recruiter

    R->>OC: PUT /api/recruiter/acting-organization<br/>{organizationId}
    OC->>RO: switchTo(recruiterEmail, organizationId)
    RO->>RR: findByEmailIgnoreCase(recruiterEmail)
    RR-->>RO: Recruiter (Active account)
    RO->>MR: findByRecruiterOrderByRequestedAtAscMembershipIdAsc(recruiter)
    MR-->>RO: memberships, kept if Active
    break not an Active membership of the Recruiter (BR-15)
        RO-->>OC: throw OrganizationNotFoundForRecruiterException
        OC-->>R: handleOrganizationNotFound(): 404
    end
    RO->>RC: setActingOrganization(organization)
    RO->>RR: save(recruiter)
    RO-->>OC: Organization
    OC->>RO: activeOrganizationOf(recruiterEmail),<br/>activeOrganizationsOf(recruiterEmail)
    RO-->>OC: the acting organization and the Active ones
    OC-->>R: 200 ActingOrganizationResponse
```

**Figure 30: SD-20 Switch the organization the recruiter acts for (UC-14 extension 2a, CO-14.5)**

There is no mail service yet, so each Notification stays Pending and the log shows what would be
sent (extension 7a).

### UC-15 Extend Job Offer

The Recruiter opens the offer form (SD-21), then extends the offer (SD-22, CO-15.1) or revises an
unanswered one (SD-23, CO-15.2). All three go to `/api/recruiter/applications/{applicationId}/offer`,
which only a logged-in Recruiter reaches (ADR-0010). As in UC-14, an application of an organization
the Recruiter is not acting for is answered 404 and looks the same as one that does not exist
(extension \*a, BR-15), and every refusal and change is written to the audit log (FR-UC14.9,
FR-UC14.10).

**SD-21.** startOffer changes nothing, so it has no contract. It finds the application with its
posting and interviews and decides the mode: Revise if the application holds an unanswered offer,
Extend if it is at the Interview stage, otherwise a 409 with the current stage (extension 1a). It
counts the posting's accepted (Hired) and outstanding (Offer) applications for step 2 and, when
extending, adds the warnings of extensions 2a and 2b. When revising, the answer carries the current
terms, their revision and the current letter, if any (1b). The default response deadline is 7 days
from today in the organization's time zone (A14).

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant OC as RecruiterOffer<br/>Controller
    participant OS as RecruiterOffer<br/>Service
    participant RO as Recruiter<br/>Organization
    participant AR as Application<br/>Repository
    participant A as :Application

    R->>OC: GET /api/recruiter/applications/{applicationId}/offer<br/>(bearer token)
    OC->>OS: startOffer(recruiterEmail, applicationId)
    OS->>AR: findWithDetailsByApplicationId(applicationId)
    AR-->>OS: Optional<Application>
    OS->>RO: activeOrganizationOf(recruiterEmail)
    RO-->>OS: Optional<Organization>
    break no such application, or of another organization (ext. *a)
        OS->>OS: auditLog.refused(START_OFFER, NOT_FOUND)
        OS-->>OC: throw ApplicationNotFoundException
        OC-->>R: handleNotFound(): 404
    end
    OS->>AR: withInterviews(application)
    OS->>A: getApplicationStatus(), getOffer()
    A-->>OS: stage, Offer or null
    break neither at Interview nor holding an unanswered offer (ext. 1a)
        OS->>OS: auditLog.refused(START_OFFER, STALE_STAGE)
        OS-->>OC: throw ApplicationActionRefusedException(stage)
        OC-->>R: 409 ActionRefusalResponse {currentStage, message}
    end
    OS->>AR: countByJobPostingAndApplicationStatus(posting, HIRED)
    AR-->>OS: accepted
    OS->>AR: countByJobPostingAndApplicationStatus(posting, OFFER)
    AR-->>OS: outstanding
    alt at Interview: mode EXTEND
        OS->>OS: NO_PASSED_INTERVIEW if no round Passed (ext. 2a),<br/>POSTING_WOULD_FILL if accepted + outstanding + 1<br/>reaches the openings (ext. 2b)
    else unanswered offer: mode REVISE (ext. 1b)
        OS->>OS: CurrentTerms from the Offer: startDate, salary,<br/>terms, expirationDate, revision, letter
    end
    OS-->>OC: OfferStart(mode, title, organization, openings,<br/>accepted, outstanding, warnings, current,<br/>defaultDeadline = today + 7 days)
    OC-->>R: 200 OfferStartResponse
```

**Figure 31: SD-21 Open the offer form (UC-15 steps 1–2)**

**SD-22.** The request carries the terms as JSON, or as a multipart form with the terms as one part
and the PDF letter as another (FR-UC15.7). The service locks the posting before the application, in
the order `ApplicationService.acceptOffer` uses, so an extension and an acceptance or a withdrawal
at the same moment are decided one after the other (5b). It then checks, in this order: the
application is at Interview (1a, 5b); the posting is not Closed and has fewer Hired applications
than openings (5b); the terms (5a: start date, an amount above zero, the currency and period, a
response deadline in the future, a start date after it, other terms of at most the length allowed);
and the letter (5a: not empty, at most 5 MB, a file name of at most 255 characters, a PDF). A
refused stage or posting is a 409 with the current stage; refused terms or letter are a 400 with the
reason in plain text. Nothing is saved before every check has passed.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant OC as RecruiterOffer<br/>Controller
    participant OS as RecruiterOffer<br/>Service
    participant AR as Application<br/>Repository
    participant JR as JobPosting<br/>Repository
    participant LR as OfferLetter<br/>Repository
    participant A as :Application
    participant NS as Notification<br/>Service

    R->>OC: POST /api/recruiter/applications/{applicationId}/offer<br/>OfferTermsRequest, or multipart "terms" + "letter"
    alt JSON
        OC->>OS: extendOffer(recruiterEmail, applicationId, terms)
    else multipart
        break removeLetter=true
            OC-->>R: 400 "There is no letter to remove from an offer that is being extended."
        end
        OC->>OC: letterChange(letter): attach, or keep if none
        OC->>OS: extendOffer(recruiterEmail, applicationId, terms, letter)
    end
    Note over OS,JR: lockOwnApplication: the posting is locked before the application,<br/>then activeOrganizationOf(recruiterEmail) must own it
    OS->>AR: findJobPostIdByApplicationId(applicationId)
    AR-->>OS: postingId
    OS->>JR: findByIdForUpdate(postingId)
    OS->>AR: findByIdForUpdate(applicationId)
    AR-->>OS: Optional<Application>
    break none, or of another organization (ext. *a)
        OS->>OS: auditLog.refused(EXTEND_OFFER, NOT_FOUND)
        OS-->>OC: throw ApplicationNotFoundException
        OC-->>R: handleNotFound(): 404
    end
    break not at Interview (ext. 1a, 5b)
        OS->>OS: auditLog.refused(EXTEND_OFFER, STALE_STAGE)
        OS-->>OC: throw ApplicationActionRefusedException(stage)
        OC-->>R: 409 ActionRefusalResponse, nothing changed
    end
    OS->>AR: countByJobPostingAndApplicationStatus(posting, HIRED)
    AR-->>OS: accepted
    break posting Closed, or accepted reaches the openings (ext. 5b)
        OS->>OS: auditLog.refused(EXTEND_OFFER, STALE_STAGE)
        OS-->>OC: throw ApplicationActionRefusedException(stage)
        OC-->>R: 409 "This posting is closed/filled", nothing changed
    end
    OS->>OS: clean(terms, today), cleanLetter(letter)
    break a field or the letter is invalid (ext. 5a), not audited
        OS-->>OC: throw OfferTermsInvalidException(reason)
        OC-->>R: handleOfferTermsInvalid(): 400 and the reason, nothing changed
    end
    create participant O as :Offer
    OS->>O: new Offer(application, today, startDate,<br/>salary, otherTerms, deadline)
    OS->>A: setOffer(offer)
    opt a letter is attached
        OS->>AR: flush()
        OS->>LR: save(new OfferLetter(offer, fileName, content))
    end
    OS->>A: setApplicationStatus(OFFER)
    OS->>A: statusHistory.add(StatusHistoryEntry.advancedBy(OFFER, today, now, recruiter, null))
    OS->>OS: auditLog.done(EXTEND_OFFER, salary and deadline)
    OS->>NS: notify(applicant, OFFER, title, organization,<br/>pay, start date, respond-by date)
    OS->>AR: withHistoryRecruiters(application), withInterviews(application)
    OS-->>OC: OfferedApplication(review, offer)
    OC-->>R: 200 OfferedApplicationResponse (stage Offer, the terms, the letter)
```

**Figure 32: SD-22 Extend an offer (UC-15, CO-15.1)**

**SD-23.** A revision is a PUT to the same address with the terms, the expectedRevision the form was
opened at and, as a multipart form, a new letter or `removeLetter=true`. Asking for both is a 400
before the service is called. The posting and the application are locked as in SD-22. The offer
must be unanswered (Pending, at the Offer stage), the posting not Closed, and its revision still
the expected one, so one recruiter's revision never silently replaces a colleague's (5b); each
refusal is a 409. The terms and letter are checked as in SD-22. The old letter is deleted, not kept,
when the letter is replaced or removed (1b). The revision rises by one, the history gains an Offer
entry with the note "Offer revised", and the applicant is told what changed, the letter included.

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant OC as RecruiterOffer<br/>Controller
    participant OS as RecruiterOffer<br/>Service
    participant AR as Application<br/>Repository
    participant LR as OfferLetter<br/>Repository
    participant O as :Offer
    participant NS as Notification<br/>Service

    R->>OC: PUT /api/recruiter/applications/{applicationId}/offer<br/>terms + expectedRevision [+ letter | removeLetter]
    break multipart with a letter and removeLetter
        OC-->>R: 400 "Attach a new letter or remove the current one, not both."
    end
    OC->>OS: reviseOffer(recruiterEmail, applicationId, terms,<br/>expectedRevision, letter: keep, attach or remove)
    Note over OS,LR: lockOwnApplication as in SD-22, auditLog.refused(REVISE_OFFER, NOT_FOUND)<br/>and 404 for none or another organization (ext. *a)
    break no unanswered offer, posting Closed, or revision is not expectedRevision (ext. 5b)
        OS->>OS: auditLog.refused(REVISE_OFFER, STALE_STAGE)
        OS-->>OC: throw ApplicationActionRefusedException(stage)
        OC-->>R: 409 ActionRefusalResponse, nothing changed
    end
    OS->>OS: clean(terms, today), cleanLetter(letter)
    break a field or the letter is invalid (ext. 5a), not audited
        OS-->>OC: throw OfferTermsInvalidException(reason)
        OC-->>R: 400 and the reason, nothing changed
    end
    opt letter attached or removed: changeLetter
        OS->>LR: findByOfferOfferId(offerId)
        LR-->>OS: Optional<OfferLetter>
        OS->>LR: delete(old letter), if any
        opt a new letter is attached
            OS->>LR: flush(), save(new OfferLetter(offer, fileName, content))
        end
    end
    OS->>O: setStartDate, setSalary, setTerms,<br/>setExpirationDate, setRevision(revision + 1)
    OS->>OS: statusHistory gains advancedBy(OFFER, ..., "Offer revised")
    OS->>OS: auditLog.done(REVISE_OFFER, revision, pay, deadline, letter added/replaced/removed)
    OS->>NS: notify(applicant, OFFER_REVISED, the new terms<br/>and what happened to the letter)
    OS->>AR: withHistoryRecruiters(application), withInterviews(application)
    OS-->>OC: OfferedApplication(review, offer)
    OC-->>R: 200 OfferedApplicationResponse (new revision)
```

**Figure 33: SD-23 Revise an unanswered offer (UC-15 extension 1b, CO-15.2)**

The recruiter downloads the current letter with `GET .../offer/letter`
(`RecruiterOfferLetterController.downloadOfferLetter`, `OfferLetterService.forRecruiter`): a query
that changes nothing, answered 404 for an application of another organization or an offer without a
letter (NFR-UC15.2). There is no mail service yet, so each Notification stays Pending and the log shows
what would be sent (extension 7a).

## 7. Design Class Diagram (DCD)

The design class diagram, drawn from the code and consistent with the [domain model](domain-model.md);
section 7.1 relates it to the sequence diagrams above. Sections 7.2 to 7.6 each hold the view of one
group of use cases; a view too large for one page is drawn as several figures. In every figure:

- Solid lines are associations between entities, with the role name at the middle of the line and the
  multiplicities of the [domain model](domain-model.md) (section 5.3). An entity refers to the other by
  the attribute of that name; only Application with its interviews and its offer refer to each other.
  A filled diamond means the part is saved and deleted with the whole. A hollow triangle is
  inheritance (dashed: an interface's implementation).
- A solid arrow from an entity to an enumeration is the type of one of its attributes.
- Dashed arrows are dependencies and have no multiplicity: a class calls another, most often through
  an object that Spring passes to its constructor.
- An entity has the same attributes wherever it is drawn. An enumeration is drawn once, in the view
  that sets its values. Other classes show only the operations the view uses; underlined ones are
  static.
- Operations show parameter and return types, without exceptions and without the type arguments of
  `Map`, `Collection` and `ResponseEntity`. Repository methods are shown by name, `(..)` standing for
  their parameters; `findById`, `findAll`, `save`, `saveAndFlush`, `flush` and `delete` are inherited
  from Spring Data's `JpaRepository`.
- Left out: getters and setters, constructors, constants, request and response objects (DTOs),
  exceptions and their handlers, the clock and token classes, `Role`, the version, configuration and
  demo-data classes, and the arrows from a service to the entities it creates and changes.

### 7.1 Consistency with the sequence diagrams

Every system operation in a sequence diagram above, and the classes and methods that realize it in
the code. The DCD contains each of them, except what the list above leaves out and the package-private
enum `DocumentFormat` that `ApplicantProfileService` and `RecruiterOfferService` use.

| Diagram | Controller method | Service method | Repository calls |
| --- | --- | --- | --- |
| SD-1 | `JobPostingController.searchPostings`; `PublicPosting.of` | `JobPostingService.searchPostings`; `JobPosting.isOpen` | `JobPostingRepository.findWithDeadlineFrom` |
| SD-3 | `ApplicationController.startApplication`, `submitApplication` | `ApplicationService.startApplication`, `submitApplication`; `JobPosting.isOpen`; `ResumeSnapshot.of` | `JobPostingRepository.findById`; `ApplicantRepository.findByEmailIgnoreCase`; `ApplicationRepository.findByApplicantAndApplicationStatusIn`, `existsByApplicantAndJobPosting`, `countActiveByApplicant`, `saveAndFlush` |
| SD-8 | `RegistrationController.register`, `handleRefused`, `handleAlreadyRegistered`; `LoggedInResponse.from` | `RegistrationService.register`; `AccountRules.name`, `email`, `checkFullName`, `checkEmail`, `checkPassword`, `firstName`, `lastName`; `PasswordEncoder.encode`; `LogInService.startSession` | `UserRepository.findByEmailIgnoreCase`, `saveAndFlush` |
| SD-9 | `ApplicantProfileController.viewProfile`, `updateProfile`, `downloadResume`, `handleRefused`, `handleNotFound`; `ProfileResponse.from`, `ResumeResponse.from` | `ApplicantProfileService.viewProfile`, `updateProfile`, `downloadResume`; `Applicant.getResume`; `Resume.getFileType`, `getFileName`, `getContent` | `ApplicantRepository.findByEmailIgnoreCase`, `save` |
| SD-10 | `ApplicantProfileController.uploadResume`, `deleteResume`, `handleRefused`, `handleTooLarge`, `handleNotFound`; `ResumeResponse.from` | `ApplicantProfileService.uploadResume`, `deleteResume`, `viewProfile`; `DocumentFormat.matches`; `Applicant.getResume`, `setResume` | `ApplicantRepository.findByEmailIgnoreCase`, `save`; `ResumeRepository.save`, `delete` |
| SD-4 | `JobPostingController.createPosting` | `JobPostingService.createPosting`; `RecruiterOrganization.isActiveMember` | `OrganizationRepository.findById`; `RecruiterRepository.findByEmailIgnoreCase`; `OrganizationMembershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc`; `JobPostingRepository.save` |
| SD-5 | `JobPostingController.submitJobPosting` | `JobPostingService.submitJobPosting`; `JobPosting.wasCreatedBy`; `RecruiterOrganization.isActiveMember` | `JobPostingRepository.findById`, `save`; `RecruiterRepository.findByEmailIgnoreCase`; `OrganizationMembershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc` |
| SD-5b | `JobPostingController.openPostingForEdit`, `updatePosting` | `JobPostingService.openPostingForEdit`, `updatePosting`; `JobPosting.wasCreatedBy`; `RecruiterOrganization.isActiveMember` | `JobPostingRepository.findById`, `save`; `RecruiterRepository.findByEmailIgnoreCase`; `OrganizationMembershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc` |
| SD-6 | `AdminJobPostingController.openPostingApprovalQueue` | `JobPostingService.openPostingApprovalQueue` | `JobPostingRepository.findByPostStatusOrderByDatePostedAscJobPostIdAsc` |
| SD-7 | `AdminJobPostingController.approveJobPosting`, `returnJobPosting`, `rejectJobPosting` | `JobPostingService.approveJobPosting`, `returnJobPosting`, `rejectJobPosting`; `JobPosting.isPastDeadline`; `Organization.isRegistered`; `RecruiterOrganization.isActiveMember` | `JobPostingRepository.findById`, `save`; `RecruiterRepository.findByEmailIgnoreCase`; `OrganizationMembershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc` |
| SD-11 | none: `JobPostingExpirationScheduler.runScheduledExpiration` | `JobPostingExpirationService.runExpirationJob`; `JobPostingExpirationProcessor.expirePosting`; `JobPosting.isPastDeadline`, `close` | `JobPostingRepository.findByPostStatusInAndApplicationDeadlineLessThanEqual`, `findById`, `saveAndFlush` |
| SD-11b | `JobPostingController.closePosting` | `JobPostingService.closePosting`; `JobPosting.wasCreatedBy`, `isPastDeadline`, `close`; `RecruiterOrganization.isActiveMember` | `JobPostingRepository.findById`, `save`; `RecruiterRepository.findByEmailIgnoreCase`; `OrganizationMembershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc` |
| SD-12 | `RecruiterRegistrationController.submitRecruiterRegistration` | `RecruiterRegistrationService.submitRecruiterRegistration`; `AccountRules`; `OrganizationRules.newOrganization`, `rejectDuplicate`, `reviewFlag`; `PasswordEncoder.encode`; `Recruiter.startVerification`; `NotificationService.notify` | `UserRepository.findByEmailIgnoreCase`; `RecruiterRepository.saveAndFlush`; `OrganizationRepository.findAll`, `findById`, `findByName`, `save`; `OrganizationMembershipRepository.save` |
| SD-13 | `RecruiterRegistrationController.verifyRecruiterEmail` | `RecruiterRegistrationService.verifyRecruiterEmail`; `Recruiter.markEmailVerified`; `NotificationService.notifyAdministrators` | `RecruiterRepository.findByVerificationTokenHash`; `OrganizationMembershipRepository.findByRecruiterAndStatus` |
| SD-14 | `RecruiterMembershipController.submitMembershipRequest` | `MembershipService.submitMembershipRequest`; `AccountRules.required`; `NotificationService.notify`, `notifyAdministrators` | `RecruiterRepository.lockByEmail`; `OrganizationRepository.findById`; `OrganizationMembershipRepository.findByRecruiterAndStatus`, `findByRecruiterOrderByRequestedAtAscMembershipIdAsc`, `save` |
| SD-15 | `AdminMembershipRequestController.approveRequest` | `MembershipApprovalService.approveRequest`; `OrganizationRules.registeredDuplicate`; `OrganizationMembership.approve`; `NotificationService.notify` | `OrganizationMembershipRepository.lockById`, `findByOrganization`; `OrganizationRepository.findAll`, `delete` |
| SD-16 | `RecruiterPostingsController.listPostings`; `RecruiterApplicantsController.viewPosting`, `reviewApplication`; `RecruiterPostingsResponse.from`, `PostingApplicantsResponse.from`, `ApplicationReviewResponse.from` | `RecruiterPostingsService.listPostings`; `RecruiterApplicationsService.viewPosting`, `reviewApplication`; `RecruiterOrganization.activeOrganizationOf`; `JobPosting.wasCreatedBy`; `AuditLog.refused` | `ApplicationRepository.countByPostingAndStage`, `findByJobPostingAndApplicationStatusIn`, `findWithDetailsByApplicationId`, `withHistoryRecruiters`, `withInterviews`; `JobPostingRepository.findByOrganizationOrderByDatePostedDescJobPostIdDesc`, `findById` |
| SD-17 | `RecruiterApplicantsController.advanceApplication`, `advanceApplications`; `AdvanceApplicationsResponse.from` | `RecruiterApplicationsService.advanceApplication`; `BatchAdvance.advance`; `StatusHistoryEntry.advancedBy`; `AuditLog.done`, `refused`; `NotificationService.notify` | `ApplicationRepository.findByIdForUpdate`; `RecruiterRepository.findByEmailIgnoreCase` |
| SD-18 | `RecruiterApplicantsController.rejectApplication` | `RecruiterApplicationsService.rejectApplication`; `StatusHistoryEntry.advancedBy`; `AuditLog.done`, `refused`; `NotificationService.notify` | `ApplicationRepository.findByIdForUpdate`; `RecruiterRepository.findByEmailIgnoreCase` |
| SD-19 | `RecruiterApplicantsController.recordInterview`, `recordInterviewOutcome` | `RecruiterApplicationsService.recordInterview` (a new round, and an outcome); `AuditLog.done`, `refused`; `NotificationService.notify` | `ApplicationRepository.findByIdForUpdate` |
| SD-20 | `RecruiterActingOrganizationController.switchOrganization` | `RecruiterOrganization.switchTo`, `activeOrganizationOf`, `activeOrganizationsOf` | `RecruiterRepository.findByEmailIgnoreCase`, `save`; `OrganizationMembershipRepository.findByRecruiterOrderByRequestedAtAscMembershipIdAsc` |
| SD-21 | `RecruiterOfferController.startOffer`; `OfferStartResponse.from`, `ActionRefusalResponse.from` | `RecruiterOfferService.startOffer`; `RecruiterOrganization.activeOrganizationOf`; `AuditLog.refused` | `ApplicationRepository.findWithDetailsByApplicationId`, `withInterviews`, `countByJobPostingAndApplicationStatus` |
| SD-22 | `RecruiterOfferController.extendOffer`, `extendOfferWithLetter`; `OfferedApplicationResponse.from` | `RecruiterOfferService.extendOffer`; `RecruiterOrganization.activeOrganizationOf`; `StatusHistoryEntry.advancedBy`; `AuditLog.done`, `refused`; `NotificationService.notify` | `ApplicationRepository.findJobPostIdByApplicationId`, `findByIdForUpdate`, `countByJobPostingAndApplicationStatus`, `flush`, `withHistoryRecruiters`, `withInterviews`; `JobPostingRepository.findByIdForUpdate`; `RecruiterRepository.findByEmailIgnoreCase`; `OfferLetterRepository.save` |
| SD-23 | `RecruiterOfferController.reviseOffer`, `reviseOfferWithLetter`; `OfferedApplicationResponse.from` | `RecruiterOfferService.reviseOffer`; `RecruiterOrganization.activeOrganizationOf`; `StatusHistoryEntry.advancedBy`; `AuditLog.done`, `refused`; `NotificationService.notify` | `ApplicationRepository.findJobPostIdByApplicationId`, `findByIdForUpdate`, `withHistoryRecruiters`, `withInterviews`; `JobPostingRepository.findByIdForUpdate`; `RecruiterRepository.findByEmailIgnoreCase`; `OfferLetterRepository.findByOfferOfferId`, `delete`, `flush`, `save` |
| SD-24 | `ApplicantApplicationsController.viewApplications`, `viewApplication`; `ApplicantApplicationsResponse.from`, `ApplicationDetailResponse.from` | `ApplicationService.viewApplications`, `viewApplication`; `Application.availableActions` | `ApplicantRepository.findByEmailIgnoreCase`; `ApplicationRepository.findByApplicant`, `findWithDetailsByApplicationId`, `withInterviews` |
| SD-25 | `ApplicantApplicationsController.requestWithdrawal`, `withdrawApplication`; `WithdrawalPromptResponse.from`, `WithdrawalResponse.from`, `ActionRefusalResponse.from` | `ApplicationService.requestWithdrawal`, `withdrawApplication`; `Application.isWithdrawable` | `ApplicantRepository.findByEmailIgnoreCase`; `ApplicationRepository.findWithDetailsByApplicationId`, `findByIdForUpdate`, `saveAndFlush`, `withInterviews`, `countActiveByApplicant` |
| SD-26 | `ApplicantApplicationsController.viewOffer`, `downloadOfferLetter`, `acceptOffer`, `declineOffer`; `OfferDetailResponse.from`, `OfferResponsePayload.from`, `OfferRevisedResponse.from`, `ActionRefusalResponse.from` | `ApplicationService.viewOffer`, `acceptOffer`, `declineOffer`; `OfferLetterService.forApplicant`; `Offer.isExpired` | `ApplicantRepository.findByEmailIgnoreCase`; `JobPostingRepository.findByIdForUpdate`, `save`; `ApplicationRepository.findById`, `findWithDetailsByApplicationId`, `findJobPostIdByApplicationId`, `findByIdForUpdate`, `countByJobPostingAndApplicationStatus`, `findByJobPostingAndApplicationStatusInForUpdate`, `save`, `saveAndFlush`, `flush`, `withInterviews`, `countActiveByApplicant`; `OfferLetterRepository.findByOfferOfferId` |
| SD-27 | `ApplicantAssistantController.chat`; `AssistantChatResponse.from` | `ApplicantAssistantService.chat`; `ApplicationService.viewApplications`; `GeminiChatClient.isConfigured`, `generateReply` | `ApplicantRepository.findByEmailIgnoreCase`; `ApplicationRepository.withInterviews` |

### 7.2 Job-posting side: UC-11, UC-12 and UC-13

Figure 34 shows creating, changing and submitting a posting, and the Administrator's decisions
(SD-4 to SD-7, SD-5b). `RecruiterOrganization` checks that the recruiter is an active member of the
posting's organization.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class RecruiterRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class JobPostingService {
        +createPosting(CreateJobPostingRequest, String) JobPosting
        +submitJobPosting(Long, String) JobPosting
        +openPostingForEdit(Long, String) JobPosting
        +updatePosting(Long, CreateJobPostingRequest, String) JobPosting
        +openPostingApprovalQueue() List~JobPosting~
        +approveJobPosting(Long, String, String) JobPosting
        +returnJobPosting(Long, String, String) JobPosting
        +rejectJobPosting(Long, String, String) JobPosting
    }
    class JobPostingRepository {
        <<interface>>
        +findById(..)
        +save(..)
        +findByPostStatusOrderByDatePostedAscJobPostIdAsc(..)
    }
    class JobPostingController {
        +createPosting(CreateJobPostingRequest, Principal) PostingResponse
        +submitJobPosting(Long, Principal) PostingResponse
        +openPostingForEdit(Long, Principal) PostingResponse
        +updatePosting(Long, CreateJobPostingRequest, Principal) PostingResponse
    }
    class AdminJobPostingController {
        +openPostingApprovalQueue() List~PostingResponse~
        +approveJobPosting(Long, DecisionRequest, Authentication) PostingResponse
        +returnJobPosting(Long, DecisionRequest, Authentication) PostingResponse
        +rejectJobPosting(Long, DecisionRequest, Authentication) PostingResponse
    }
    class RecruiterOrganization {
        +isActiveMember(String, Organization) boolean
    }
    class OrganizationRepository {
        <<interface>>
        +findById(..)
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findByRecruiterOrderByRequestedAtAscMembershipIdAsc(..)
    }
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }

    OrganizationMembershipRepository ..> OrganizationMembership
    JobPostingService ..> RecruiterOrganization
    AdminJobPostingController ..> JobPostingService
    JobPostingService ..> JobPostingRepository
    JobPostingRepository ..> JobPosting
    JobPostingService ..> OrganizationRepository
    OrganizationRepository ..> Organization
    RecruiterOrganization ..> RecruiterRepository
    RecruiterOrganization ..> OrganizationMembershipRepository
    JobPostingService ..> RecruiterRepository
    RecruiterRepository ..> Recruiter
    JobPostingController ..> JobPostingService

    Recruiter "1" -- "*" OrganizationMembership : recruiter
    OrganizationMembership "*" -- "1" Organization : organization
    Recruiter "1" -- "*" JobPosting : recruiter
    Organization "1" -- "*" JobPosting : organization
```

**Figure 34: DCD, create and approve a job posting (UC-11, UC-12)**

Figure 35 shows how a posting closes: the expiry job (SD-11), whose three classes keep one failing
posting from undoing the others, and the recruiter closing it early (SD-11b).

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 60}}}%%
classDiagram
    direction TB

    class JobPostingExpirationScheduler {
        +runScheduledExpiration() void
    }
    class RecruiterOrganization {
        +isActiveMember(String, Organization) boolean
    }
    class JobPostingRepository {
        <<interface>>
        +findById(..)
        +save(..)
        +saveAndFlush(..)
        +findByPostStatusInAndApplicationDeadlineLessThanEqual(..)
    }
    class JobPostingController {
        +closePosting(Long, Principal) PostingResponse
    }
    class JobPostingService {
        +closePosting(Long, String) JobPosting
    }
    class JobPostingExpirationService {
        +runExpirationJob() int
    }
    class JobPostingExpirationProcessor {
        +expirePosting(Long, Instant) boolean
    }
    class PostStatus {
        <<enumeration>>
        DRAFT
        PENDING_APPROVAL
        RETURNED
        PUBLISHED
        CLOSED
        REJECTED
        EXPIRED
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }

    JobPostingService ..> RecruiterOrganization
    JobPostingExpirationProcessor ..> JobPostingRepository
    JobPostingRepository ..> JobPosting
    JobPostingController ..> JobPostingService
    JobPostingExpirationScheduler ..> JobPostingExpirationService
    JobPostingService ..> JobPostingRepository
    JobPostingExpirationService ..> JobPostingRepository
    JobPostingExpirationService ..> JobPostingExpirationProcessor

    Organization "1" -- "*" JobPosting : organization
    JobPosting --> PostStatus
```

**Figure 35: DCD, expire and close a job posting (UC-13)**

### 7.3 Search, registration, profile and log-in: UC-01, UC-02, UC-03, Log In

Figure 36 shows the search of open postings (SD-1) and the applicant's profile and resume (SD-9,
SD-10).

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class JobPostingController {
        +searchPostings(PostingSearchCriteria) List~PublicPosting~
        +viewPosting(Long) PublicPosting
    }
    class JobPostingService {
        +searchPostings(PostingSearchCriteria) List~JobPosting~
        +viewPosting(Long) JobPosting
    }
    class JobPostingRepository {
        <<interface>>
        +findWithDeadlineFrom(..)
        +findById(..)
    }
    class ApplicantProfileController {
        +viewProfile(Principal) ProfileResponse
        +updateProfile(Principal, ProfileDetails) ProfileResponse
        +uploadResume(Principal, MultipartFile) ResumeResponse
        +downloadResume(Principal) ResponseEntity~byte[]~
        +deleteResume(Principal) void
    }
    class ApplicantProfileService {
        +viewProfile(String) Applicant
        +updateProfile(String, ProfileDetails) Applicant
        +uploadResume(String, String, String, byte[]) Resume
        +downloadResume(String) Resume
        +deleteResume(String) void
    }
    class ApplicantRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
        +save(..)
    }
    class ResumeRepository {
        <<interface>>
        +save(..)
        +delete(..)
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }
    class Applicant {
        -String location
        -String headline
        -String skills
        -String education
        -String workExperience
    }
    class Resume {
        -Long resumeId
        -String fileName
        -String fileType
        -Long fileSize
        -LocalDateTime uploadDate
        -byte[] content
    }

    JobPostingController ..> JobPostingService
    JobPostingService ..> JobPostingRepository
    ApplicantProfileController ..> ApplicantProfileService
    ApplicantProfileService ..> ApplicantRepository
    ApplicantProfileService ..> ResumeRepository
    JobPostingRepository ..> JobPosting
    ApplicantRepository ..> Applicant
    ResumeRepository ..> Resume

    Organization "1" -- "*" JobPosting : organization
    Applicant "1" -- "0..1" Resume : resume
```

**Figure 36: DCD, search job postings and update the applicant profile (UC-01, UC-03)**

Figure 37 shows registration as an applicant (SD-8) and Log In, with the three kinds of User.
`PasswordEncoder` is Spring Security's interface. Log In reads a recruiter's memberships to say why
they cannot act yet.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class RegistrationService {
        +register(String, String, String) LoggedIn
    }
    class RegistrationController {
        +register(RegisterRequest) LoggedInResponse
    }
    class UserRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
        +lockByEmail(..)
        +saveAndFlush(..)
    }
    class AccountRules {
        ~name(String)$ String
        ~email(String)$ String
        ~firstName(String)$ String
        ~lastName(String)$ String
        ~checkFullName(String, Map)$ void
        ~checkEmail(String, Map)$ void
        ~checkPassword(String, Map)$ void
        ~required(String, String, String, int, Map)$ String
        ~limited(String, String, String, int, Map)$ String
    }
    class LogInService {
        +logIn(String, String) LoggedIn
        +startSession(User) LoggedIn
        +currentUser(String) User
    }
    class LogInController {
        +logIn(LogInRequest) LoggedInResponse
        +currentUser(Authentication) UserResponse
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findByRecruiterOrderByRequestedAtAscMembershipIdAsc(..)
    }
    class PasswordEncoder {
        <<interface>>
        +encode(CharSequence) String
        +matches(CharSequence, String) boolean
    }
    class Administrator
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class Applicant {
        -String location
        -String headline
        -String skills
        -String education
        -String workExperience
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }
    class User {
        -Long userId
        -String firstName
        -String lastName
        -String email
        -String phone
        -AccountStatus accountStatus
        -String passwordHash
        -Integer failedLogIns
        -Instant firstFailedLogInAt
        -Instant lockedUntil
        -String passwordResetTokenHash
        -Instant passwordResetExpiresAt
        +isLockedAt(Instant) boolean
        +recordFailedLogIn(Instant) void
        +recordLogIn() void
        +startPasswordReset(String, Instant) void
        +resetPassword(String) void
    }
    class AccountStatus {
        <<enumeration>>
        PENDING_VERIFICATION
        PENDING_APPROVAL
        ACTIVE
        INACTIVE
    }

    LogInController ..> LogInService
    RegistrationService ..> LogInService
    RegistrationController ..> RegistrationService
    RegistrationService ..> PasswordEncoder
    UserRepository ..> User
    RegistrationService ..> AccountRules
    RegistrationService ..> UserRepository
    LogInService ..> PasswordEncoder
    OrganizationMembershipRepository ..> OrganizationMembership
    LogInService ..> OrganizationMembershipRepository
    LogInService ..> UserRepository
    User <|-- Applicant
    User <|-- Recruiter
    User <|-- Administrator

    Recruiter "1" -- "*" OrganizationMembership : recruiter
    User --> AccountStatus
```

**Figure 37: DCD, register as applicant and log in (UC-02, Log In)**

Figure 38 shows the password reset and the Administrator's list of users, where a recruiter's account
can be deactivated and reactivated.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class AdminUserController {
        +viewUsers() UsersResponse
        +deactivateRecruiter(Long) UserRow
        +reactivateRecruiter(Long) UserRow
    }
    class NotificationRepository {
        <<interface>>
        +save(..)
    }
    class PasswordEncoder {
        <<interface>>
        +encode(CharSequence) String
    }
    class UserRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
        +findByPasswordResetTokenHash(..)
        +findAll()
        +findById(..)
    }
    class NotificationService {
        +notify(User, NotificationType, String) Notification
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findByRecruiterOrderByRequestedAtAscMembershipIdAsc(..)
    }
    class UserDirectoryService {
        +viewUsers() UserDirectory
        +deactivateRecruiter(Long) User
        +reactivateRecruiter(Long) User
        +isDeactivated(Recruiter) boolean
    }
    class PasswordResetController {
        +requestPasswordReset(EmailRequest) Map~String, String~
        +resetPassword(NewPasswordRequest) void
    }
    class PasswordResetService {
        +requestPasswordReset(String) Optional~String~
        +resetPassword(String, String) void
    }
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class User {
        -Long userId
        -String firstName
        -String lastName
        -String email
        -String phone
        -AccountStatus accountStatus
        -String passwordHash
        -Integer failedLogIns
        -Instant firstFailedLogInAt
        -Instant lockedUntil
        -String passwordResetTokenHash
        -Instant passwordResetExpiresAt
        +isLockedAt(Instant) boolean
        +recordFailedLogIn(Instant) void
        +recordLogIn() void
        +startPasswordReset(String, Instant) void
        +resetPassword(String) void
    }
    class Notification {
        -Long notificationId
        -NotificationType type
        -String message
        -Instant sentAt
        -NotificationStatus status
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }

    UserDirectoryService ..> OrganizationMembershipRepository
    PasswordResetService ..> UserRepository
    PasswordResetService ..> PasswordEncoder
    NotificationRepository ..> Notification
    NotificationService ..> NotificationRepository
    UserRepository ..> User
    UserDirectoryService ..> UserRepository
    AdminUserController ..> UserDirectoryService
    OrganizationMembershipRepository ..> OrganizationMembership
    PasswordResetService ..> NotificationService
    PasswordResetController ..> PasswordResetService
    User <|-- Recruiter

    Recruiter "1" -- "*" OrganizationMembership : recruiter
    Notification "*" -- "1" User : recipient
```

**Figure 38: DCD, password reset and the Administrator’s users**

### 7.4 Applications: UC-04 to UC-07

Figure 39 shows applying (SD-3), tracking (SD-24), withdrawing (SD-25) and answering an offer
(SD-26). `Interview` and `Offer` are created in 7.6.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class ApplicationController {
        +startApplication(Long, Principal) ApplicationStartResponse
        +submitApplication(Long, Principal) ResponseEntity
    }
    class ApplicantApplicationsController {
        +viewApplications(Principal) ApplicantApplicationsResponse
        +viewApplication(Long, Principal) ApplicationDetailResponse
        +requestWithdrawal(Long, Principal) ResponseEntity
        +withdrawApplication(Long, WithdrawApplicationRequest, Principal) ResponseEntity
        +viewOffer(Long, Principal) ResponseEntity
        +acceptOffer(Long, AcceptOfferRequest, Principal) ResponseEntity
        +declineOffer(Long, DeclineOfferRequest, Principal) ResponseEntity
        +downloadOfferLetter(Long, Principal) ResponseEntity~byte[]~
    }
    class OfferLetterService {
        +forApplicant(String, Long) OfferLetter
    }
    class ApplicationService {
        +startApplication(Long, String) ApplicationStart
        +submitApplication(Long, String) SubmittedApplication
        +viewApplications(String) ApplicantApplications
        +viewApplication(Long, String) Application
        +requestWithdrawal(Long, String) WithdrawalPrompt
        +withdrawApplication(Long, String, String) WithdrawnApplication
        +viewOffer(Long, String) Application
        +acceptOffer(Long, String, Integer) OfferResponseResult
        +declineOffer(Long, String, String, Integer) OfferResponseResult
    }
    class JobPostingRepository {
        <<interface>>
        +findById(..)
        +findByIdForUpdate(..)
        +save(..)
    }
    class ApplicantRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class ApplicationRepository {
        <<interface>>
        +findByApplicant(..)
        +findByApplicantAndApplicationStatusIn(..)
        +countActiveByApplicant(..)
        +countByJobPostingAndApplicationStatus(..)
        +existsByApplicantAndJobPosting(..)
        +findWithDetailsByApplicationId(..)
        +withInterviews(..)
        +findJobPostIdByApplicationId(..)
        +findByIdForUpdate(..)
        +findByJobPostingAndApplicationStatusInForUpdate(..)
        +save(..)
        +saveAndFlush(..)
        +flush()
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }
    class Applicant {
        -String location
        -String headline
        -String skills
        -String education
        -String workExperience
    }
    class Application {
        -Long applicationId
        -LocalDate dateApplied
        -ApplicationStatus applicationStatus
        -String rejectionReason
        -Instant withdrawnAt
        +isActive() boolean
        +isWithdrawable() boolean
        +availableActions(Instant) List~String~
    }
    class ResumeSnapshot {
        -String fileName
        -String fileType
        -long fileSize
        -byte[] content
        +of(Resume)$ ResumeSnapshot
    }
    class StatusHistoryEntry {
        -ApplicationStatus status
        -LocalDate date
        -Instant changedAt
        -String reason
        -String note
        +advancedBy(ApplicationStatus, LocalDate, Recruiter, String)$ StatusHistoryEntry
        +advancedBy(ApplicationStatus, LocalDate, Instant, Recruiter, String)$ StatusHistoryEntry
    }
    class Interview {
        -Long interviewId
        -int roundNumber
        -LocalDateTime scheduledTime
        -String format
        -String location
        -String interviewers
        -InterviewOutcome outcome
        -String notes
    }
    class Offer {
        -Long offerId
        -LocalDate dateExtended
        -LocalDate startDate
        -String salary
        -String terms
        -LocalDate expirationDate
        -String offerLetterFileName
        -OfferStatus status
        -LocalDate responseDate
        -int revision
        +isExpired(Instant, ZoneId) boolean
        +canRespond(Instant, ZoneId) boolean
    }
    class ApplicationStatus {
        <<enumeration>>
        APPLIED
        SCREENING
        INTERVIEW
        OFFER
        HIRED
        REJECTED
        WITHDRAWN
        OFFER_DECLINED
    }
    class OfferStatus {
        <<enumeration>>
        PENDING
        ACCEPTED
        DECLINED
        EXPIRED
        RESCINDED
    }

    ApplicationController ..> ApplicationService
    ApplicantApplicationsController ..> ApplicationService
    ApplicantApplicationsController ..> OfferLetterService
    ApplicationService ..> JobPostingRepository
    ApplicationService ..> ApplicantRepository
    ApplicationService ..> ApplicationRepository
    JobPostingRepository ..> JobPosting
    ApplicantRepository ..> Applicant
    ApplicationRepository ..> Application

    Applicant "1" -- "*" Application : applicant
    JobPosting "1" -- "*" Application : jobPosting
    Application "1" *-- "1" ResumeSnapshot : resumeSnapshot
    Application "1" *-- "1..*" StatusHistoryEntry : statusHistory
    Application "1" *-- "*" Interview : interviews
    Application "1" *-- "0..1" Offer : offer
    Application --> ApplicationStatus
    StatusHistoryEntry --> ApplicationStatus
    Offer --> OfferStatus
```

**Figure 39: DCD, applications (UC-04 to UC-07)**

Figure 40 shows the applicant's help assistant (SD-27), which answers from the applicant's own
applications, through the Gemini service when it is configured.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 75}}}%%
classDiagram
    direction TB

    class ApplicantAssistantController {
        +chat(AssistantChatRequest, Principal) ResponseEntity
    }
    class ApplicationRepository {
        <<interface>>
        +findByApplicant(..)
        +withInterviews(..)
    }
    class ApplicantRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class ApplicantAssistantService {
        +chat(String, String, List~Turn~) AssistantReply
    }
    class ApplicationService {
        +viewApplications(String) ApplicantApplications
    }
    class RestGeminiChatClient
    class GeminiChatClient {
        <<interface>>
        +isConfigured() boolean
        +generateReply(String, List~Turn~, String) Optional~String~
    }
    class Applicant {
        -String location
        -String headline
        -String skills
        -String education
        -String workExperience
    }
    class Application {
        -Long applicationId
        -LocalDate dateApplied
        -ApplicationStatus applicationStatus
        -String rejectionReason
        -Instant withdrawnAt
        +isActive() boolean
        +isWithdrawable() boolean
        +availableActions(Instant) List~String~
    }

    ApplicantAssistantService ..> ApplicantRepository
    ApplicantAssistantService ..> ApplicationRepository
    ApplicantAssistantService ..> ApplicationService
    ApplicationRepository ..> Application
    ApplicantAssistantService ..> GeminiChatClient
    ApplicantAssistantController ..> GeminiChatClient
    ApplicationService ..> ApplicantRepository
    ApplicantAssistantController ..> ApplicantAssistantService
    ApplicationService ..> ApplicationRepository
    GeminiChatClient <|.. RestGeminiChatClient
    ApplicantRepository ..> Applicant

    Applicant "1" -- "*" Application : applicant
```

**Figure 40: DCD, the applicant’s help assistant**

### 7.5 Recruiters and organizations: UC-08 to UC-10

Figure 41 shows recruiter registration and email verification (SD-12, SD-13). `AccountRules` of
Figure 37 checks the fields here and in Figures 38, 42 and 43, and `PasswordEncoder` of Figure 37
hashes the password.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 40, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class RecruiterRegistrationController {
        +submitRecruiterRegistration(RecruiterRegistrationRequest) RecruiterRegistrationResponse
        +verifyRecruiterEmail(TokenRequest) Map~String, String~
        +requestNewVerificationLink(TokenRequest) Map~String, String~
    }
    class RecruiterRepository {
        <<interface>>
        +findByVerificationTokenHash(..)
        +saveAndFlush(..)
    }
    class OrganizationRepository {
        <<interface>>
        +findAll()
        +findById(..)
        +findByName(..)
        +save(..)
    }
    class NotificationService {
        +notify(User, NotificationType, String) Notification
        +notifyAdministrators(NotificationType, String) void
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findByRecruiterAndStatus(..)
        +save(..)
    }
    class RecruiterRegistrationService {
        +submitRecruiterRegistration(RecruiterData, OrganizationData, Long) RecruiterRegistration
        +verifyRecruiterEmail(String) Recruiter
        +requestNewVerificationLink(String) Optional~String~
    }
    class UserRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class OrganizationRules {
        ~newOrganization(OrganizationData, Map)$ Organization
        ~rejectDuplicate(Organization, OrganizationRepository)$ void
        ~reviewFlag(String, Organization)$ String
    }
    class AdministratorRepository {
        <<interface>>
        +findAll()
    }
    class NotificationRepository {
        <<interface>>
        +save(..)
    }
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class OrganizationStatus {
        <<enumeration>>
        PENDING_APPROVAL
        ACTIVE
        INACTIVE
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }
    class MembershipStatus {
        <<enumeration>>
        AWAITING_VERIFICATION
        PENDING
        INFORMATION_REQUESTED
        ACTIVE
        DENIED
        CANCELLED
    }
    class MembershipRequestType {
        <<enumeration>>
        NEW_RECRUITER_NEW_ORGANIZATION
        NEW_RECRUITER_EXISTING_ORGANIZATION
        ADDITIONAL_ORGANIZATION
        ADDITIONAL_NEW_ORGANIZATION
    }

    RecruiterRepository ..> Recruiter
    RecruiterRegistrationService ..> OrganizationRules
    RecruiterRegistrationService ..> OrganizationMembershipRepository
    NotificationService ..> AdministratorRepository
    OrganizationRepository ..> Organization
    RecruiterRegistrationService ..> UserRepository
    OrganizationRules ..> OrganizationRepository
    NotificationService ..> NotificationRepository
    RecruiterRegistrationService ..> RecruiterRepository
    RecruiterRegistrationController ..> RecruiterRegistrationService
    RecruiterRegistrationService ..> NotificationService
    RecruiterRegistrationService ..> OrganizationRepository
    OrganizationMembershipRepository ..> OrganizationMembership

    Recruiter "1" -- "*" OrganizationMembership : recruiter
    OrganizationMembership "*" -- "1" Organization : organization
    OrganizationMembership --> MembershipRequestType
    OrganizationMembership --> MembershipStatus
    Organization --> OrganizationStatus
```

**Figure 41: DCD, register recruiter and organization (UC-08)**

Figure 42 shows asking to join another organization (SD-14).

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 75}}}%%
classDiagram
    direction TB

    class RecruiterMembershipController {
        +viewMemberships(Authentication) List~MembershipResponse~
        +submitMembershipRequest(MembershipRequestBody, Authentication) MembershipResponse
        +cancelMembershipRequest(Long, Authentication) MembershipResponse
    }
    class MembershipService {
        +searchOrganizations(String) List~Organization~
        +viewMemberships(String) List~OrganizationMembership~
        +submitMembershipRequest(String, Long, String, String) OrganizationMembership
        +submitMembershipRequest(String, OrganizationData, String, String) OrganizationMembership
        +cancelMembershipRequest(String, Long) OrganizationMembership
    }
    class RecruiterRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
        +lockByEmail(..)
    }
    class OrganizationRules {
        ~newOrganization(OrganizationData, Map)$ Organization
        ~rejectDuplicate(Organization, OrganizationRepository)$ void
    }
    class NotificationService {
        +notify(User, NotificationType, String) Notification
        +notifyAdministrators(NotificationType, String) void
    }
    class OrganizationRepository {
        <<interface>>
        +findAll()
        +findById(..)
        +findByName(..)
        +save(..)
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findByRecruiterAndStatus(..)
        +findByRecruiterOrderByRequestedAtAscMembershipIdAsc(..)
        +lockById(..)
        +save(..)
    }
    class OrganizationController {
        +searchOrganizations(String) List~OrganizationResponse~
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }

    OrganizationRules ..> OrganizationRepository
    MembershipService ..> NotificationService
    RecruiterMembershipController ..> MembershipService
    MembershipService ..> OrganizationRules
    MembershipService ..> OrganizationMembershipRepository
    MembershipService ..> RecruiterRepository
    MembershipService ..> OrganizationRepository
    OrganizationRepository ..> Organization
    OrganizationController ..> MembershipService
    RecruiterRepository ..> Recruiter
    OrganizationMembershipRepository ..> OrganizationMembership

    Recruiter "1" -- "*" OrganizationMembership : recruiter
    OrganizationMembership "*" -- "1" Organization : organization
```

**Figure 42: DCD, join additional organization (UC-09)**

Figure 43 shows the Administrator's decision on a request (SD-15) and the notification it sends.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class AdminMembershipRequestController {
        +openApprovalQueue() List~ApprovalQueueEntry~
        +selectRequest(Long) RequestDetailsResponse
        +approveRequest(Long, Authentication) MembershipResponse
        +denyRequest(Long, NoteRequest, Authentication) MembershipResponse
        +requestInformation(Long, NoteRequest, Authentication) MembershipResponse
    }
    class MembershipApprovalService {
        +openApprovalQueue() List~OrganizationMembership~
        +selectRequest(Long) MembershipRequestDetails
        +approveRequest(Long, String) OrganizationMembership
        +denyRequest(Long, String, String) OrganizationMembership
        +requestInformation(Long, String, String) OrganizationMembership
    }
    class OrganizationRules {
        ~registeredDuplicate(Organization, Collection)$ Optional~Organization~
    }
    class NotificationService {
        +notify(User, NotificationType, String) Notification
    }
    class OrganizationRepository {
        <<interface>>
        +findAll()
        +delete(..)
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findById(..)
        +findByRecruiterOrderByRequestedAtAscMembershipIdAsc(..)
        +findByOrganization(..)
        +findByStatusInOrderByRequestedAtAscMembershipIdAsc(..)
        +lockById(..)
    }
    class NotificationRepository {
        <<interface>>
        +save(..)
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }
    class User {
        -Long userId
        -String firstName
        -String lastName
        -String email
        -String phone
        -AccountStatus accountStatus
        -String passwordHash
        -Integer failedLogIns
        -Instant firstFailedLogInAt
        -Instant lockedUntil
        -String passwordResetTokenHash
        -Instant passwordResetExpiresAt
        +isLockedAt(Instant) boolean
        +recordFailedLogIn(Instant) void
        +recordLogIn() void
        +startPasswordReset(String, Instant) void
        +resetPassword(String) void
    }
    class Notification {
        -Long notificationId
        -NotificationType type
        -String message
        -Instant sentAt
        -NotificationStatus status
    }
    class NotificationStatus {
        <<enumeration>>
        PENDING
        SENT
    }
    class NotificationType {
        <<enumeration>>
        EMAIL_VERIFICATION
        PASSWORD_RESET
        NEW_RECRUITER_REQUEST
        MEMBERSHIP_REQUEST
        REQUEST_CONFIRMATION
        REQUEST_APPROVED
        REQUEST_DENIED
        INFORMATION_REQUESTED
        STAGE_CHANGE
        REJECTION
        INTERVIEW_DETAILS
        OFFER
        OFFER_REVISED
    }

    NotificationService ..> NotificationRepository
    AdminMembershipRequestController ..> MembershipApprovalService
    MembershipApprovalService ..> OrganizationRules
    MembershipApprovalService ..> NotificationService
    MembershipApprovalService ..> OrganizationRepository
    MembershipApprovalService ..> OrganizationMembershipRepository
    OrganizationRules ..> Organization
    OrganizationRepository ..> Organization
    OrganizationMembershipRepository ..> OrganizationMembership
    NotificationRepository ..> Notification
    User <|-- Recruiter

    Recruiter "1" -- "*" OrganizationMembership : recruiter
    OrganizationMembership "*" -- "1" Organization : organization
    Notification "*" -- "1" User : recipient
    Notification --> NotificationStatus
    Notification --> NotificationType
```

**Figure 43: DCD, approve recruiter or organization request (UC-10)**

### 7.6 Screening and offers: UC-14 and UC-15

Figure 44 shows the recruiter's list of their organization's postings and the switch to another
organization the recruiter acts for (UC-14 extension 2a).

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 40, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class RecruiterPostingsService {
        +listPostings(String) RecruiterPostings
    }
    class RecruiterRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class RecruiterOrganization {
        +activeOrganizationOf(String) Optional~Organization~
        +activeOrganizationsOf(String) List~Organization~
        +switchTo(String, Long) Organization
    }
    class ApplicationRepository {
        <<interface>>
        +countByPostingAndStage(..)
    }
    class JobPostingRepository {
        <<interface>>
        +findByOrganizationOrderByDatePostedDescJobPostIdDesc(..)
    }
    class OrganizationMembershipRepository {
        <<interface>>
        +findByRecruiterOrderByRequestedAtAscMembershipIdAsc(..)
    }
    class RecruiterPostingsController {
        +listPostings(Principal) RecruiterPostingsResponse
    }
    class RecruiterActingOrganizationController {
        +viewActingOrganization(Principal) ActingOrganizationResponse
        +switchOrganization(ActingOrganizationRequest, Principal) ActingOrganizationResponse
    }
    class OrganizationMembership {
        -Long membershipId
        -MembershipStatus status
        -MembershipRequestType requestType
        -Instant requestedAt
        -Instant approvedAt
        -String role
        -String justification
        -String reviewFlag
        -String decidedBy
        -Instant decidedAt
        -String decisionNote
        +approve(String, Instant) void
        +recordDecision(MembershipStatus, String, Instant, String) void
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }

    RecruiterPostingsService ..> RecruiterOrganization
    RecruiterOrganization ..> RecruiterRepository
    RecruiterOrganization ..> OrganizationMembershipRepository
    OrganizationMembershipRepository ..> OrganizationMembership
    RecruiterPostingsController ..> RecruiterPostingsService
    RecruiterActingOrganizationController ..> RecruiterOrganization
    RecruiterRepository ..> Recruiter
    RecruiterPostingsService ..> JobPostingRepository
    JobPostingRepository ..> JobPosting
    RecruiterPostingsService ..> ApplicationRepository

    Recruiter "1" -- "*" JobPosting : recruiter
    Recruiter "1" -- "*" OrganizationMembership : recruiter
    Organization "1" -- "*" JobPosting : organization
    OrganizationMembership "*" -- "1" Organization : organization
    Recruiter "*" -- "0..1" Organization : actingOrganization
```

**Figure 44: DCD, open the organization’s postings (UC-14)**

Figure 45 shows reviewing, advancing and rejecting an application and recording interviews.
`BatchAdvance` advances several applications, each in its own transaction.
`NotificationService` is drawn with its repository in Figure 43.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 40, "rankSpacing": 50}}}%%
classDiagram
    direction TB

    class JobPostingRepository {
        <<interface>>
        +findById(..)
    }
    class AuditLog {
        +done(String, AuditAction, AuditTarget, Long, String) void
        +refused(String, AuditAction, AuditOutcome, AuditTarget, Long, String) void
    }
    class NotificationService {
        +notify(User, NotificationType, String) Notification
    }
    class RecruiterApplicantsController {
        +viewPosting(Principal, Long) PostingApplicantsResponse
        +reviewApplication(Principal, Long) ApplicationReviewResponse
        +advanceApplication(Principal, Long, AdvanceApplicationRequest) ResponseEntity
        +advanceApplications(Principal, AdvanceApplicationsRequest) ResponseEntity
        +rejectApplication(Principal, Long, RejectApplicationRequest) ResponseEntity
        +recordInterview(Principal, Long, RecordInterviewRequest) ResponseEntity
        +recordInterviewOutcome(Principal, Long, Long, RecordInterviewOutcomeRequest) ResponseEntity
        +downloadResume(Principal, Long) ResponseEntity~byte[]~
    }
    class BatchAdvance {
        +advance(String, List~Item~) List~Result~
    }
    class RecruiterApplicationsService {
        +viewPosting(String, Long) PostingApplicants
        +reviewApplication(String, Long) ApplicationReview
        +advanceApplication(String, Long, ApplicationStatus, String) ApplicationReview
        +rejectApplication(String, Long, ApplicationStatus, String, String) ApplicationReview
        +recordInterview(String, Long, InterviewDetails) ApplicationReview
        +recordInterview(String, Long, Long, InterviewOutcome, String) ApplicationReview
        +resumeOf(String, Long) ResumeSnapshot
    }
    class RecruiterOrganization {
        +activeOrganizationOf(String) Optional~Organization~
    }
    class ApplicationRepository {
        <<interface>>
        +findByJobPostingAndApplicationStatusIn(..)
        +findWithDetailsByApplicationId(..)
        +findByIdForUpdate(..)
        +withInterviews(..)
        +withHistoryRecruiters(..)
    }
    class RecruiterRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }
    class StatusHistoryEntry {
        -ApplicationStatus status
        -LocalDate date
        -Instant changedAt
        -String reason
        -String note
        +advancedBy(ApplicationStatus, LocalDate, Recruiter, String)$ StatusHistoryEntry
        +advancedBy(ApplicationStatus, LocalDate, Instant, Recruiter, String)$ StatusHistoryEntry
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }
    class InterviewOutcome {
        <<enumeration>>
        PASSED
        NOT_PASSED
        NO_SHOW
    }
    class Interview {
        -Long interviewId
        -int roundNumber
        -LocalDateTime scheduledTime
        -String format
        -String location
        -String interviewers
        -InterviewOutcome outcome
        -String notes
    }
    class Application {
        -Long applicationId
        -LocalDate dateApplied
        -ApplicationStatus applicationStatus
        -String rejectionReason
        -Instant withdrawnAt
        +isActive() boolean
        +isWithdrawable() boolean
        +availableActions(Instant) List~String~
    }
    class ResumeSnapshot {
        -String fileName
        -String fileType
        -long fileSize
        -byte[] content
        +of(Resume)$ ResumeSnapshot
    }

    RecruiterOrganization ..> RecruiterRepository
    ApplicationRepository ..> Application
    RecruiterApplicationsService ..> ApplicationRepository
    JobPostingRepository ..> JobPosting
    AuditLog ..> RecruiterRepository
    RecruiterApplicationsService ..> NotificationService
    RecruiterApplicationsService ..> RecruiterOrganization
    RecruiterApplicationsService ..> JobPostingRepository
    RecruiterRepository ..> Recruiter
    RecruiterApplicationsService ..> RecruiterRepository
    RecruiterApplicationsService ..> AuditLog
    AuditLog ..> RecruiterOrganization
    RecruiterApplicantsController ..> RecruiterApplicationsService
    RecruiterApplicantsController ..> BatchAdvance
    BatchAdvance ..> RecruiterApplicationsService

    Application "1" *-- "*" Interview : interviews
    Application "1" *-- "1..*" StatusHistoryEntry : statusHistory
    Application "1" *-- "1" ResumeSnapshot : resumeSnapshot
    Recruiter "1" -- "*" JobPosting : recruiter
    JobPosting "1" -- "*" Application : jobPosting
    StatusHistoryEntry "*" -- "0..1" Recruiter : recruiter
    Interview --> InterviewOutcome
```

**Figure 45: DCD, screen applications (UC-14)**

Figure 46 shows extending and revising an offer.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 75}}}%%
classDiagram
    direction TB

    class RecruiterOfferService {
        +startOffer(String, Long) OfferStart
        +extendOffer(String, Long, OfferTerms) OfferedApplication
        +extendOffer(String, Long, OfferTerms, LetterChange) OfferedApplication
        +reviseOffer(String, Long, OfferTerms, Integer) OfferedApplication
        +reviseOffer(String, Long, OfferTerms, Integer, LetterChange) OfferedApplication
    }
    class OfferLetterRepository {
        <<interface>>
        +findByOfferOfferId(..)
    }
    class OfferLetter {
        -Long offerLetterId
        -String fileName
        -long fileSize
        -byte[] content
    }
    class RecruiterOrganization {
        +activeOrganizationOf(String) Optional~Organization~
    }
    class JobPostingRepository {
        <<interface>>
        +findByIdForUpdate(..)
    }
    class AuditLog {
        +done(String, AuditAction, AuditTarget, Long, String) void
        +refused(String, AuditAction, AuditOutcome, AuditTarget, Long, String) void
    }
    class NotificationService {
        +notify(User, NotificationType, String) Notification
    }
    class ApplicationRepository {
        <<interface>>
        +countByJobPostingAndApplicationStatus(..)
        +findWithDetailsByApplicationId(..)
        +findJobPostIdByApplicationId(..)
        +findByIdForUpdate(..)
        +withInterviews(..)
        +withHistoryRecruiters(..)
    }
    class RecruiterRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class RecruiterOfferController {
        +startOffer(Principal, Long) ResponseEntity
        +extendOffer(Principal, Long, OfferTermsRequest) ResponseEntity
        +extendOfferWithLetter(Principal, Long, OfferTermsRequest, MultipartFile, boolean) ResponseEntity
        +reviseOffer(Principal, Long, OfferTermsRequest) ResponseEntity
        +reviseOfferWithLetter(Principal, Long, OfferTermsRequest, MultipartFile, boolean) ResponseEntity
    }
    class Application {
        -Long applicationId
        -LocalDate dateApplied
        -ApplicationStatus applicationStatus
        -String rejectionReason
        -Instant withdrawnAt
        +isActive() boolean
        +isWithdrawable() boolean
        +availableActions(Instant) List~String~
    }
    class JobPosting {
        -Long jobPostId
        -String title
        -String description
        -String jobRequirements
        -String location
        -String employmentType
        -String salaryRange
        -int numberOfOpenings
        -LocalDate datePosted
        -LocalDate applicationDeadline
        -PostStatus postStatus
        -String approvedBy
        -LocalDateTime approvedAt
        -String reviewComment
        -String closingReason
        -Instant closedAt
        +closesAt() Instant
        +isPastDeadline(Instant) boolean
        +isOpen(Instant) boolean
        +wasPublished() boolean
        +wasCreatedBy(String) boolean
        +close(String, Instant) void
    }
    class Offer {
        -Long offerId
        -LocalDate dateExtended
        -LocalDate startDate
        -String salary
        -String terms
        -LocalDate expirationDate
        -String offerLetterFileName
        -OfferStatus status
        -LocalDate responseDate
        -int revision
        +isExpired(Instant, ZoneId) boolean
        +canRespond(Instant, ZoneId) boolean
    }
    class StatusHistoryEntry {
        -ApplicationStatus status
        -LocalDate date
        -Instant changedAt
        -String reason
        -String note
        +advancedBy(ApplicationStatus, LocalDate, Recruiter, String)$ StatusHistoryEntry
        +advancedBy(ApplicationStatus, LocalDate, Instant, Recruiter, String)$ StatusHistoryEntry
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }

    RecruiterOfferService ..> NotificationService
    ApplicationRepository ..> Application
    RecruiterOfferController ..> RecruiterOfferService
    JobPostingRepository ..> JobPosting
    RecruiterOfferService ..> JobPostingRepository
    RecruiterOfferService ..> RecruiterOrganization
    RecruiterOfferService ..> AuditLog
    RecruiterOfferService ..> RecruiterRepository
    RecruiterOfferService ..> ApplicationRepository
    RecruiterOfferService ..> OfferLetterRepository
    OfferLetterRepository ..> OfferLetter
    AuditLog ..> RecruiterOrganization
    RecruiterOrganization ..> RecruiterRepository
    RecruiterRepository ..> Recruiter
    AuditLog ..> RecruiterRepository

    JobPosting "1" -- "*" Application : jobPosting
    Application "1" *-- "0..1" Offer : offer
    Offer "1" -- "0..1" OfferLetter : offer
    Application "1" *-- "1..*" StatusHistoryEntry : statusHistory
    Recruiter "1" -- "*" JobPosting : recruiter
    StatusHistoryEntry "*" -- "0..1" Recruiter : recruiter
```

**Figure 46: DCD, extend an offer (UC-15)**

Figure 47 shows the audit log both use cases write to.

```mermaid
%%{init: {"fontSize": 18, "class": {"padding": 8}, "state": {"nodeSpacing": 30, "rankSpacing": 60}}}%%
classDiagram
    direction TB

    class RecruiterOrganization {
        +activeOrganizationOf(String) Optional~Organization~
    }
    class RecruiterRepository {
        <<interface>>
        +findByEmailIgnoreCase(..)
    }
    class AuditLog {
        +done(String, AuditAction, AuditTarget, Long, String) void
        +refused(String, AuditAction, AuditOutcome, AuditTarget, Long, String) void
    }
    class AuditEntryRepository {
        <<interface>>
        +save(..)
    }
    class AuditTarget {
        <<enumeration>>
        POSTING
        APPLICATION
    }
    class AuditOutcome {
        <<enumeration>>
        DONE
        NOT_FOUND
        STALE_STAGE
        REFUSED
    }
    class AuditEntry {
        -Long auditEntryId
        -Instant occurredAt
        -AuditAction action
        -AuditOutcome outcome
        -AuditTarget targetType
        -Long targetId
        -String detail
    }
    class AuditAction {
        <<enumeration>>
        VIEW_POSTING
        REVIEW_APPLICATION
        DOWNLOAD_RESUME
        ADVANCE
        REJECT
        RECORD_INTERVIEW
        RECORD_OUTCOME
        START_OFFER
        EXTEND_OFFER
        REVISE_OFFER
        DOWNLOAD_OFFER_LETTER
    }
    class Organization {
        -Long organizationId
        -String name
        -OrganizationStatus organizationStatus
        -String website
        -String description
        -String industry
        -String headquarters
        -String size
        -String timeZone
        +isRegistered() boolean
        +getZoneId() ZoneId
    }
    class Recruiter {
        -String jobTitle
        -Boolean emailVerified
        -String verificationTokenHash
        -Instant verificationExpiresAt
        +startVerification(String, Instant) void
        +markEmailVerified() void
    }

    AuditLog ..> AuditEntryRepository
    AuditLog ..> RecruiterRepository
    RecruiterRepository ..> Recruiter
    RecruiterOrganization ..> RecruiterRepository
    AuditLog ..> RecruiterOrganization
    AuditEntryRepository ..> AuditEntry

    AuditEntry "*" -- "0..1" Organization : organization
    AuditEntry "*" -- "1" Recruiter : recruiter
    AuditEntry --> AuditTarget
    AuditEntry --> AuditAction
    AuditEntry --> AuditOutcome
```

**Figure 47: DCD, the audit log (UC-14, UC-15)**
