# CareerBridge — Architecture

> Part of the CareerBridge specification — see the [index](README.md). How to run and deploy the
> application is in [app/README.md](../app/README.md).

## 8. Implementation Overview

### Two parts

| Part | Folder | Technology | Responsibility |
| --- | --- | --- | --- |
| Backend | `app/backend/` | Java 17, Spring Boot 4, Maven, Spring Data JPA, PostgreSQL | Business rules and data. Serves JSON under `/api`; has no pages. |
| Frontend | `app/frontend/` | Next.js (TypeScript), Tailwind, daisyUI | Pages for phone, tablet and laptop. Holds no business rules; it calls the backend. |

The browser loads pages from the frontend. The frontend reads data from the backend over HTTP and
JSON. The backend lists the frontend addresses that may call it (CORS).

### Backend layers

A layer calls only the layer below it, and only a controller knows about HTTP. The test
`LayersTest` (`app/backend/src/test`) checks both on every pull request.

| Layer | Package | Responsibility |
| --- | --- | --- |
| Controller | `controller` | Maps a URL under `/api` to one service call and returns JSON |
| Service | `service` | Business rules; one method per system operation of the operation contracts |
| Repository | `repository` | Spring Data JPA interfaces |
| Model | `model` | Entities, named as in the [domain model](domain-model.md) |

Controllers and services also use the records in the `dto` package, which is not a layer. A record
there is the shape of one request or one response:

- **Request record:** when the client sends a set of fields and the server must set the others
  itself (an id, a status, a date, the owner). `CreateJobPostingRequest` is the first one: a new
  posting gets its status and its date from the service, never from the client.
- **Response record:** when a screen shows data from several classes, or the actor must not see
  every attribute of the entity (for example another user's contact details). Postings always go
  out as one: `PublicPosting` on the public board, `PostingResponse` to the recruiter and the
  administrator, so a field added to `JobPosting` stays inside until a record names it.
- **No record:** when an operation takes only an id, a token, a keyword or one value, the
  controller reads it from the path or the query; when an entity has nothing to hide, the
  controller returns it as it is.

### Data

PostgreSQL on Neon ([ADR-0009](adr/0009-postgresql-on-neon.md)); the tests use PostgreSQL in Docker,
and a backend started without `DATABASE_URL` falls back to in-memory H2. The tables come from the Flyway
migrations in `app/backend/src/main/resources/db/migration`
([ADR-0014](adr/0014-schema-from-flyway-migrations.md)). Into an empty database the
backend loads sample job postings and applications from CSV files
(`app/backend/src/main/resources/data/`).

### From specification to code

| Specification | Code |
| --- | --- |
| Conceptual class and its attributes ([domain model](domain-model.md)) | Entity in `model`, same names |
| System operation ([operation contract](ssd-and-contracts.md)) | Method of a service, same name |
| Posting lifecycle state ([use-cases.md](use-cases.md), Figure 4) | Value of the `PostStatus` enum |
| Use case | A controller, a service, a page under `app/frontend/src/app/` |

UC-04 Apply for Job is implemented end to end: `ApplyForm` → `lib/api.ts` → `ApplicationController`
(`GET` and `POST /api/postings/{postingId}/application`) → `ApplicationService` (`startApplication`,
`submitApplication`). The applicant is the logged-in Applicant (the token's subject, ADR-0010), and the
resume is the one that Applicant has on file (UC-03), so neither request carries one. The confirmation Notification of CO-04.1 comes with the
Notification Service.

UC-01 Search Job Postings is implemented end to end: page → `lib/api.ts` → `JobPostingController`
(`/api/postings`) → `JobPostingService` (`searchPostings`) → `JobPostingRepository` → PostgreSQL. The
same controller and service open one posting (`viewPosting`), the operation UC-04 starts from.

UC-15 Extend Job Offer is implemented end to end: `RecruiterOfferForm` → `lib/api.ts` → `RecruiterOfferController`
(`/api/recruiter/applications/{id}/offer`) → `RecruiterOfferService` (`startOffer`, `extendOffer`, `reviseOffer`).
`GET` returns the form (`applicationId`, `mode` EXTEND or REVISE, `jobTitle`, `openings`, `acceptedOffers`,
`outstandingOffers`, `warnings`, `defaultResponseDeadline`, `currentTerms`); `currentTerms` is null for EXTEND, else
`{startDate, compensation, compensationText, otherTerms, responseDeadline, revision}`, where `compensation`
(`{amount, currency, period}`) is null when the stored pay text is not in the form the service writes, and the
screen then asks for the pay again. `POST` extends and `PUT` revises (it carries `expectedRevision`); both answer
`{application, offer}`, the application review of UC-14 and the written `{offerId, status, dateExtended, terms}`.
A missing or invalid field is a 400 in plain text, a stage that moved is a 409, another organization's
application a 404.

### Tests

| Level | Tool | Where |
| --- | --- | --- |
| Backend unit and service tests | JUnit | `app/backend/src/test/` |
| Frontend unit and component tests | Vitest, React Testing Library | `app/frontend/src/**/*.test.ts(x)` |
| End to end, through the browser | Playwright (headless; laptop and phone sizes) | `app/frontend/e2e/` |

All three run on every pull request into `main` and before every `git push`.

### Deployment

The frontend runs on Vercel, the backend on Render (built from `app/backend/Dockerfile`). A deploy
is started by hand from GitHub Actions and runs the tests first
([ADR-0003](adr/0003-pull-requests-and-manual-deploy.md)).
