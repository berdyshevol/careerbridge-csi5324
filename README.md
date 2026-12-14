# CareerBridge

A recruiting and application management system: a job board where many organizations publish
postings and applicants apply across them. Recruiters register with their organization, create
postings and screen applications; an administrator approves organizations and postings. Semester
project of team CareerBridge for CSI 5324 Software Engineering (Baylor University, Fall 2026).

- **Live application:** <https://careerbridge-csi5324.vercel.app> (the backend sleeps after 15 minutes
  without requests; the first page then takes about a minute)
- **Team website:** <https://reaganbaylor.github.io/careerbridge-csi5324-hub/> (the team, its roles and use cases, and the deliverables)
- **Scrum board:** <https://careerbridge-csi5324.atlassian.net/jira/software/projects/SCRUM/boards/1>

## How it was built

Every change went through an AI software factory: two feedback loops that AI agents had to pass
before anything reached `main`.

```mermaid
flowchart LR
  T[Jira ticket] --> P[Plan in 1–2 h slices,<br/>approved by a person]
  subgraph L1 [Loop 1: make the pull request]
    P --> C[Code] --> G[JUnit, Vitest, Playwright green]
    G --> S[Simplify agent] --> R[Defect review agent] --> V[Screen vs mockup]
    R -- fix, up to 3 rounds --> G
  end
  V --> H[pre-push hook: all tests]
  subgraph L2 [Loop 2: review the pull request]
    H --> CI[Required checks:<br/>backend, frontend, e2e, ticket]
    CI --> AI[Claude review against<br/>spec, ADRs, layers]
  end
  AI -- must fix --> C
  AI --> M[merge to main]
```

- **Loop 1: make the pull request** ([`implement-task`](.claude/skills/implement-task/) skill, Claude Code).
  It starts from a Jira ticket. The use case is cut into slices, and a person approves the plan. After the code
  is written, JUnit, Vitest and Playwright must pass. A separate agent then simplifies the change and another
  looks for defects, re-running the tests each round. The [`screen-review`](.claude/skills/screen-review/)
  skill compares the screen with its mockup at phone, tablet and laptop width. A pre-push hook runs every
  test suite, whichever tool wrote the code.
- **Loop 2: review the pull request** ([GitHub Actions](.github/workflows/)). Four checks are required to
  merge: backend tests, frontend tests and build, end-to-end tests, and "the pull request names its ticket".
  A Claude reviewer checks the change against the ticket, the [specification](spec/README.md), the
  [ADRs](spec/adr/README.md) and the layer rules. It only advises, because a model can be wrong.
- **Tests as the specification.** Gherkin acceptance scenarios in [spec/user-scenarios](spec/user-scenarios/)
  run through a DSL and a driver against the running system. An ArchUnit test
  ([LayersTest](app/backend/src/test/java/baylor/csi5324/careerbridge/LayersTest.java)) fails the build when
  code crosses a layer.

## Repository structure

| Folder | What it holds |
| --- | --- |
| [spec/](spec/README.md) | The specification of the project, kept current with the code. [spec/README.md](spec/README.md) says which file holds what. |
| [app/backend/](app/backend/) | Spring Boot 4, Java 17, Maven, Spring Data JPA; PostgreSQL on Neon. |
| [app/frontend/](app/frontend/) | Next.js (TypeScript), Tailwind and daisyUI. |
| [tools/build-pdf/](tools/build-pdf/README.md) | Builds the documentation PDF from `spec/`. |
| [.github/workflows/](.github/workflows/) | Tests on every pull request, the deploy button, ticket checks. |

## Run it locally

You need **Java 17**, **Node.js 22** and **Git**. Docker is optional (the backend tests use it for
PostgreSQL when it runs). Then, in two terminals:

```bash
cd app/backend
./mvnw spring-boot:run        # backend on http://localhost:8080
```

```bash
cd app/frontend
npm install
npm run dev                   # frontend on http://localhost:3000
```

Open <http://localhost:3000>. Without further setup the backend uses an **in-memory H2 database**
loaded with sample organizations, postings and applications, so nothing else has to be installed.
With a file `app/backend/.env` (copied from `.env.example`, filled in with the team's credentials (not public)) it uses the team's
shared PostgreSQL database on Neon instead.

Every demo account logs in with the password **`Baylor@2026`**, for example
`admin@careerbridge.example` (administrator), `riley.chen@example.com` (recruiter) and
`jordan.lee@example.com` (applicant); the full list is in [app/README.md](app/README.md).

The step-by-step guide — tools, configuration, tests and troubleshooting — is the
[Setup / Installation Guide](spec/setup-guide.md) (section 11 of the documentation). Deployment to
Vercel and Render and the pull request checks are in [app/README.md](app/README.md).

## Tests

Four kinds of tests run on every pull request and must pass before it is merged: JUnit (backend),
Vitest (frontend), Playwright end to end, and Gherkin acceptance scenarios. How to run them:
[Setup Guide §11.4](spec/setup-guide.md#114-running-the-tests).
