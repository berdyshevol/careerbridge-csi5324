# ADR-0016: Read-only applicant help assistant with Gemini API and built-in fallback

**Status:** Accepted

## Context

Applicants navigating CareerBridge often ask practical questions across UC-01 through UC-07: how many of their 5 active application slots remain (`BR-4`), whether a submitted application can be edited (`BR-5`) or reapplied to after withdrawal (`A5`), when their next interview is scheduled (`BR-12`), and what terms or deadline apply to an open offer (`A14`).

At the same time, local development, automated CI runs, and deployments without an external AI key must keep working reliably without secrets or external network dependencies, and no assistant may bypass ownership checks (`BR-15`), recruiter-only privacy rules (`A12`), or final confirmation dialogs (`UC-06`, `UC-07`).

## Decision

1. **Applicant-only, read-only endpoint:** Expose `POST /api/applicant/assistant/chat` under `/api/applicant/**` (`ROLE_APPLICANT`, ADR-0010). The service runs inside `@Transactional(readOnly = true)` and stores no chat tables, so no Flyway migration is required (ADR-0014).
2. **Strict privacy boundary:** Context built for each request contains only the logged-in applicant's own non-private application, interview schedule (`roundNumber`, `scheduledTime`, `format`, `location`), and offer fields. Recruiter-only fields (`Interview.outcome`, `Interview.notes`) are never included (`A12`, `BR-15`).
3. **Hybrid Gemini API with built-in fallback:** When `GEMINI_API_KEY` is configured (`careerbridge.assistant.gemini-api-key`), the backend calls the Gemini `generateContent` REST endpoint (`careerbridge.assistant.gemini-model`, defaulting to `gemini-2.5-flash`) via `RestClient` with the API key sent in the `x-goog-api-key` header. When no key is configured or the external API fails, the service falls back automatically to a deterministic CareerBridge guidance responder using the same live applicant context.
4. **Advisory only:** The assistant never modifies applications or offers; instead it returns direct navigation links (`/applications`, `/applications/{id}`, `/profile`, `/jobs`) so applicants always complete actions through the standard confirmation dialogs.

## Consequences

- Applicants get contextual AI guidance in production when `GEMINI_API_KEY` is set on Render, and instant grounded guidance locally and in CI without needing an API key.
- When `GEMINI_API_KEY` is set, the applicant's first name, resume file name, application titles, organization names, stages, rejection reasons, interview schedules, and offer terms leave the system to Google's Gemini API; passwords, emails, resume file contents, and recruiter-only interview outcomes/notes are never sent.
- Existing business rules, confirmation dialogs, and concurrency guards remain the single source of truth for all state transitions.

