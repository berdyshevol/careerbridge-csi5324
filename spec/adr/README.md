# Architecture decision records

One file per decision that shapes the code. An accepted record keeps its decision. A rule that only
narrows, widens or adds a check to it is written into the record itself, with
"(amended YYYY-MM-DD, SCRUM-NN)" after the changed text. A decision that is reversed or replaced
gets a new record that names the one it replaces, and the old one becomes "Superseded".

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-spring-boot-and-nextjs.md) | Backend on Spring Boot, frontend on Next.js | Accepted |
| [0002](0002-repository-layout.md) | `spec/` for the specification, `app/backend/` and `app/frontend/` for the code | Accepted |
| [0003](0003-pull-requests-and-manual-deploy.md) | Changes reach `main` through pull requests; deploys are started by hand | Accepted |
| [0004](0004-frontend.md) | One responsive frontend for phone, tablet and laptop, built with Tailwind and daisyUI | Accepted |
| [0005](0005-user-inheritance.md) | Applicant, Recruiter and Administrator are stored with joined-table inheritance | Accepted |
| [0006](0006-public-backend-is-read-only-without-login.md) | The public backend changes no data until users can log in | Replaced by [0010](0010-log-in-with-jwt.md) |
| [0007](0007-administrator-signs-in-with-http-basic.md) | The Administrator signs in with HTTP Basic until Log In exists | Replaced by [0010](0010-log-in-with-jwt.md) |
| [0008](0008-pull-requests-name-their-ticket.md) | A pull request names its ticket; Jira follows it; Claude reviews it | Accepted |
| [0009](0009-postgresql-on-neon.md) | Data lives in PostgreSQL on Neon; tests run on PostgreSQL in Docker | Accepted; its tables point replaced by [0014](0014-schema-from-flyway-migrations.md) |
| [0010](0010-log-in-with-jwt.md) | Users log in for a signed token, and each endpoint asks for a role | Accepted |
| [0011](0011-screens-are-built-from-mockups.md) | Every screen is built from its mockup in `spec/screens/` | Accepted |
| [0012](0012-role-colors.md) | Each role has its own primary colors | Accepted |
| [0013](0013-home-summary-cards.md) | A role's home shows a few counts it already has | Accepted |
| [0014](0014-schema-from-flyway-migrations.md) | The database schema comes from Flyway migrations; Hibernate only checks it | Accepted |
| [0015](0015-inter-font.md) | One typeface, Inter, for titles and text | Accepted |
| [0016](0016-applicant-ai-assistant.md) | Read-only applicant help assistant with Gemini API and built-in fallback | Accepted |
| [0017](0017-recruiter-audit-log.md) | Recruiter actions and refused requests are written to an audit log table | Accepted |
| [0018](0018-recruiter-acting-organization.md) | The organization a recruiter acts for is stored on the recruiter | Accepted |
| [0019](0019-stage-change-time.md) | A stage change keeps its moment beside the date; screens show it in the reader's zone | Accepted |
