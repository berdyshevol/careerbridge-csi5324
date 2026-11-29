---
name: use-case-review
description: Bring one CareerBridge use case to the grader's three checks - the fully-dressed use case in spec/use-cases.md describes what is built and names its author, its design sequence diagram in spec/design.md matches the code arrow by arrow, and its test cases in spec/testing.md 9.2 have tester, inputs, expected and actual result, status and the AI credit - then fix what is wrong through pull requests and re-grade. Use when someone says "review UC-NN", "check my use case before the deliverable", "do UC-02 like UC-01", "will Dr. Ren accept UC-NN", or "fix the use case, its SD and its test cases". Not for writing Gherkin scenarios (use user-scenario) or checking a screen against its mockup (use screen-review).
---

# Review a use case against the grader's checks

The grader reads three things for each member's use cases, literally:

1. **Use case** (section 4.2, `spec/use-cases.md`): it describes what is actually built, and its
   Author row names the member.
2. **Sequence diagram** (section 6, `spec/design.md`): one per built use case, in Mermaid; the class
   and method names match the code.
3. **Test cases** (section 9.2, `spec/testing.md`): the template's columns (tester, inputs, expected
   result, actual result, status), and AI credited if it helped ("Claude Code (Anthropic) helped …").

You find what breaks those checks, fix it in small pull requests, and grade again. Work one use case
at a time and one item at a time; show the person each finding in plain words and wait for a yes
before changing anything. Code changes go through `implement-task` (ticket `UC-NN · …`, branch,
pull request with merge commit); keep all of one use case's fixes in one pull request when the
person asks for that.

## 0. What the instructor already said

Read the instructor's feedback on this use case before anything else: the deliverables'
`feedback.md` files in the team's private notes (`../group-project-notes/deliverables/*/feedback.md`,
outside this repository; never copy them in). Each remark on this use case is a finding to settle
first.

## 1. Use case

Read its table in `spec/use-cases.md` row by row and check each claim against the code (controller,
service, entities, DTOs, the page under `app/frontend/src/app/`), not against other documents.

- **No user-interface steps.** The main success scenario is requests and answers of the system
  operations in `spec/ssd-and-contracts.md`. How a screen lists, opens or lays out things is not a
  step.
- **Only steps in the scenario cells.** A note to the reader ("One request and one answer: …
  (Deliverable 3 feedback)") is not a step; remove it.
- **Nothing promised that is not built.** Stakeholders' interests, postconditions and special
  requirements are claims too. A mark, filter or message the app does not show is removed. A
  target that nothing measures or audits (response time, WCAG) is stated as a target, "not yet
  measured" or "not yet audited", in the use case and in its NFR in `spec/requirements.md`.
- **Every extension happens in the code**, with the same condition and outcome; extension `*a`
  (the system fails) included.
- **Author row** names the member; the text around Table 5 says only what Table 5 holds.

## 2. Sequence diagram

Find the use case's SD in `spec/design.md` (section 6 intro holds the drawing rules) and its row in
the traceability table at the end. Check it in all four directions, each as its own list:

| Direction | Question |
| --- | --- |
| Use case → SD | Is every step and every extension of the use case drawn (an arrow, an `alt` branch, or an answer labelled with it)? |
| SD → use case | Is everything drawn in the use case, and does each branch cite the right step or extension? |
| Code → SD | Does every call on this path in the code appear (controller, service, repository, entity and DTO methods, the exception handlers), in the code's order? |
| SD → code | Does every participant, arrow, parameter, return and HTTP path exist in the code with exactly that text? |

Also check that the SD realizes the same system operation as the use case's SSD and contract in
`spec/ssd-and-contracts.md`. The rules for the code directions:

- **Full names.** Every participant, method, parameter, return type and HTTP path is the code's own
  text. No `...` for a long name: if a Spring Data derived name is too long to draw, give the method
  a short name with an explicit `@Query` (same rows, same order) and draw that.
- **Each call on its owner.** A method of another class is an arrow to that class's lifeline
  (`:JobPosting`, `PublicPosting`), in a `loop each …` when the code calls it per item, never a
  self-call of the service or controller.
- **Every outcome of the use case is drawn**: the main scenario, each extension, and `*a`. Read the
  exception handlers (the controller's, `ServiceExceptionHandlers`, `MembershipExceptionHandlers`):
  an exception no handler catches is Spring's 500, drawn as an `alt` branch; a handled one is its
  status and reason.
- **The prose above the diagram is true** of the code, and the traceability row names the same
  classes and methods.
- **It renders**: copy the block to the scratchpad and run
  `npx -y @mermaid-js/mermaid-cli@11.4.2 -i <copy.md> -o <scratchpad>/out.md -e png`; look at the
  picture.

A shortcut other diagrams also take is still a finding for this one when it makes the diagram
differ from the code; fix it here, leave the others to their owners.

## 3. Tests behind the use case

Start from the use case, not from the tests. List everything it promises: each step of the main
scenario, each extension, each postcondition and each special requirement. Then, in subagents (one
per outcome: the main scenario and each extension), find for every item the tests that prove it,
layer by layer:

| Item of the use case | JUnit (service; controller or running server for HTTP answers) | Vitest | Playwright | Gherkin scenario |
| --- | --- | --- | --- | --- |

Each subagent also says whether the SD and the code do what the item says, and which test to add
where a cell that matters is empty. Show the table and the proposed tests to the person before
writing any.

**User scenarios are part of the review, not an extra.** The `.feature` files in
`spec/user-scenarios/` are the use case made executable: every outcome has one scenario, or a row in
the README's Coverage table with the reason it cannot. Run the `user-scenario` skill in audit mode on
the use case: each scenario's wording matches the use case's step or extension, its tags cite them,
and no `Then` can pass whatever the system does. A changed use case changes its scenarios in the
same pull request.

- **Backend first.** Each extension needs a JUnit test. For `*a`, start the server
  (`@SpringBootTest(webEnvironment = RANDOM_PORT)`), make the repository throw with
  `@MockitoSpyBean` + `doThrow`, and assert the status the SD draws.
- **Gherkin: one scenario per outcome, not per input** (`spec/user-scenarios/README.md`). Input
  variations belong to JUnit and Playwright. An outcome a scenario cannot set up on the shared
  database (nothing open at all; the backend failing mid-request) stays in the README's Coverage
  table with the reason; do not build a stub backend for it.
- Do not call a gap a problem until you have checked that it can break: the same DTO served by two
  endpoints, or an order set only by the server, needs no second test.

## 4. Test cases

Add the use case's rows to the one table in 9.2, in use-case order, copying the existing rows'
format: `TC-NN-01`…, Assigned Tester = the member, Scenario/Condition = "UC-NN step n: …" or
"UC-NN ext. 2b: …" (every row cites a step or extension), Test Inputs = the values the tests really
use, Expected Result in the user's words, Actual Result = "As expected (`Class.method`, …)" naming
real tests, Status Pass. Above the table, one paragraph like the others: "**UC-NN Name.** Written
and reviewed by <member>. Claude Code (Anthropic) helped draft the cases and match each one to its
automated test. All cases were run on <date> (JUnit n, Vitest n, Playwright n passed); the Actual
Result names the test that checked it." Take the totals from a run you just did, not from memory;
no branch names.

Write the rows in one subagent, then have a fresh subagent open every named test and confirm it
exists and asserts that row's inputs and expected result.

## 5. Grade again

After the fixes merge, start three fresh subagents on `main`, one per check above, each told to grade
as a strict instructor and to report only real mismatches with an exact correction (optional ones
labelled). Fix what they find, then deploy only when the person asks (Actions → Deploy).

## How to talk to the person

Short, plain answers; one finding or step at a time; say what changed and where, with the file link.
A small wording preference is not a problem: label it optional or leave it out. If a finding turns
out wrong, say so plainly. Write no code comments unless they say why something non-obvious is so.
