# ADR-0017: Recruiter actions and refused requests are written to an audit log table

- **Status:** Accepted
- **Date:** 2026-11-29

## Context

NFR-UC14.4 asks that 100% of stage changes, rejections and interview records are logged with the
recruiter and the date and time, and FR-UC14.9 asks that a recruiter's request for another
organization's posting or application is recorded. The code recorded neither as a log. A stage change
keeps its recruiter and a date, without the time, in the history the applicant reads
(`StatusHistoryEntry`); an interview keeps no recruiter; a refused request left nothing. The applicant
side writes one `log.warn` line for a refused attempt, which cannot be queried or tested except by
capturing the output.

## Decision

1. **One table, `audit_entries`** (entity `AuditEntry`, migration V8). A row holds the recruiter, the
   organization they were acting for (none without an Active membership), the time (`Instant`), the
   action, the outcome (`DONE`, `NOT_FOUND`, `STALE_STAGE`), the target (a posting or an application)
   and its id, and a short detail such as "Applied to Screening". The target id is not a foreign key,
   because a refused request may name an id that does not exist. The code never changes or deletes a
   row.
2. **One bean, `AuditLog`,** written to by `RecruiterApplicationsService`. `done` joins the
   transaction of the change, so the change and its row are saved together or not at all. `refused`
   runs in a transaction of its own (`REQUIRES_NEW`): a refusal is an exception that rolls back the
   caller, and a row written in the caller's transaction would go with it.
3. **What is written:** every refusal of the kinds FR-UC14.9 (another organization's data, or an id
   that does not exist, both `NOT_FOUND`) and FR-UC14.10 (an application no longer at the stage the
   recruiter saw, `STALE_STAGE`), for all seven recruiter operations; and every advance, rejection,
   recorded interview and recorded outcome. **Not written:** a successful read, which changes nothing,
   and a refusal for invalid input (a third round), which reveals nothing either. **Amended
   (SCRUM-291):** the two refusals of an advance, an application at a stage with no next one and a
   note too long, are written with the outcome `REFUSED` (migration V10) and a detail that says which,
   never the note itself; the attempt to advance is audited whole.
4. **The history stays as it is.** `StatusHistoryEntry` is what the applicant sees; the audit log is
   for the organization and the administrator, and no screen reads it yet.

Alternatives considered: log lines only (no schema, but not queryable and weak evidence for an
auditability requirement); widening `StatusHistoryEntry` (it cannot hold a refusal or an interview,
and it belongs to the applicant's view).

## Consequences

- Every recruiter operation that changes data or can be refused calls `AuditLog`: UC-15's
  `extendOffer` and `reviseOffer` (FR-UC15.10, NFR-UC15.3) and the batch advance of UC-14 (extension
  5d) do the same.
- UC-15 adds the actions START_OFFER, EXTEND_OFFER and REVISE_OFFER and the notification types OFFER and
  OFFER_REVISED; migration V9 widens the checks of `audit_entries.action` and `notifications.type` for them.
- A refusal holds two database connections at once, the caller's and its own, so the pool must allow
  more than one per request in flight.
- A test of a refusal must commit its data, because the transaction that writes the row cannot see
  rows a test has not committed (`RecruiterAuditLogTest`).
- The table grows without limit; no retention or screen exists yet.
- The time of a stage change is now on record, which SCRUM-286 asks for in the history itself.
