# ADR-0019: A stage change keeps its moment beside the date, and screens show it in the reader's zone

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

NFR-UC14.4 asks that every stage change is logged with the recruiter and the date and time. A
`StatusHistoryEntry` kept only a `LocalDate`, so the time was lost for every change: apply, advance,
reject, withdraw, an offer and its revision, accept, decline, and the rejection when a posting fills.
The date itself is not one zone's: the applicant's actions use the organization's calendar day, the
recruiter's advance and reject use the server clock's.

## Decision

1. **A nullable `changed_at` (`timestamp with time zone`, migration V13) beside `entry_date`.** The entity
   holds an `Instant`. The date keeps the meaning it had in each place, so no existing value or screen changes.
2. **Entries made before V13 keep a null time.** Their time was never recorded, and a guessed midnight would
   read as a fact. The code and the screens treat null as "date only".
3. **Every stage change passes the instant it took from the application clock**, the same one its date came
   from, so a date and its time never disagree.
4. **The responses carry the instant** (`changedAt`, an ISO UTC string, null for an old entry), and the
   timeline shows it in the reader's own zone with `Intl`. A recruiter and an applicant in different places see
   their own local time, and the date shown can differ from the stored one near midnight.

Alternatives considered: converting `entry_date` into a timestamp in place (one column, but every old entry
would claim 00:00 and the migration would rewrite stored rows); showing a fixed zone such as America/Chicago
(the same text for everyone and simple to test, but wrong for a reader elsewhere, and the zone would be a
setting to keep).

## Consequences

- The migration only adds a column, so old code ignores it and a revert of the code leaves it in place.
- The demo and sample data made before the change show a date alone until they are reloaded.
