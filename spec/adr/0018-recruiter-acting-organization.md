# ADR-0018: The organization a recruiter acts for is stored on the recruiter

- **Status:** Accepted
- **Date:** 2026-11-30

## Context

A recruiter with several Active memberships acts for one organization at a time (A16, FR-UC14.11,
UC-14 extension 2a). Until now `RecruiterOrganization.activeOrganizationOf` returned the first
membership by request time, so a recruiter in two organizations could not choose. Every recruiter
service reaches the organization through that method, but gets only the recruiter's email from the
login token.

## Decision

1. **A nullable `acting_organization_id` on `recruiter`** (migration V11, `Recruiter.actingOrganization`),
   set by `RecruiterOrganization.switchTo`. The switch is stored, so it outlasts the session and a new device.
2. **`activeOrganizationOf` returns the chosen organization while the recruiter is still an Active member
   of it**, and otherwise the first Active membership, as before. A recruiter who never chose, or whose
   chosen membership ended, therefore always has a working organization, and no service changed.
3. **`PUT /api/recruiter/acting-organization`** names the organization; one the recruiter is not an Active
   member of, or that does not exist, is answered "not found" the same way (BR-15). `GET` returns the
   organization acted for and the ones to switch to, for the header switcher.
4. **No audit entry for a switch.** NFR-UC14.4 asks for stage changes, rejections and interview records;
   a switch changes no application. Every action after it records the organization it was done for.

Alternatives considered: a claim in the login token (no migration, but each service takes only an email,
so every signature changes, the choice is lost at log-out and a revoked membership still needs a
server-side check); an organization id sent with each request (no storage, but every endpoint changes and
the client carries the state).

## Consequences

- Two sessions of one recruiter share the choice: switching in one changes the other on its next request.
- A page of the other organization that is open during a switch answers "not found" (BR-15); the switcher
  returns to the recruiter home for that reason.
