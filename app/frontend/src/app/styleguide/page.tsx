import Link from "next/link";
import AccountMenu from "@/components/AccountMenu";
import { BrandMark } from "@/components/Icons";
import ActionRow from "@/components/ActionRow";
import ApplicationRow from "@/components/ApplicationRow";
import ApplyPanel, { ApplyAction } from "@/components/ApplyPanel";
import BackendDown from "@/components/BackendDown";
import EmptyState from "@/components/EmptyState";
import FileDrop from "@/components/FileDrop";
import FormField, { SelectField, TextAreaField } from "@/components/FormField";
import Loading from "@/components/Loading";
import OfferPanel from "@/components/OfferPanel";
import PageTitle from "@/components/PageTitle";
import Placeholder from "@/components/Placeholder";
import MembershipBadge from "@/components/MembershipBadge";
import PostingCard from "@/components/PostingCard";
import PostingDetails from "@/components/PostingDetails";
import PostingStatusBadge from "@/components/PostingStatusBadge";
import ResumeOnFile from "@/components/ResumeOnFile";
import SummaryCards from "@/components/SummaryCards";
import SlotMeter from "@/components/SlotMeter";
import { StageBadge, StageProgress } from "@/components/StageBadge";
import StageBar from "@/components/StageBar";
import StageTimeline from "@/components/StageTimeline";
import UserList from "@/components/UserList";
import { formatDate, type JobPosting } from "@/lib/api";
import { APPLICATION_LIMIT, applications, offer } from "@/lib/sampleDesk";
import { ALL_STAGES, STAGES } from "@/lib/stages";
import { ROLE_THEMES, type SessionUser } from "@/lib/session";

// Every block here is the real component, so this page cannot drift from the
// screens (ADR-0004, rule 6).

const samplePosting: JobPosting = {
  jobPostId: 3,
  title: applications[1].title,
  description: "What the job is, in the recruiter's words.\nEach line is a paragraph.",
  jobRequirements: "Each line is a requirement\nSQL",
  location: applications[1].location,
  employmentType: applications[1].employmentType,
  salaryRange: null,
  numberOfOpenings: 1,
  datePosted: "2026-10-01",
  applicationDeadline: "2026-12-31",
  postStatus: "PUBLISHED",
  organization: { organizationId: 1, name: applications[1].organizationName },
};

const sampleUser: SessionUser = {
  firstName: "Jordan",
  lastName: "Lee",
  email: "jordan.lee@example.com",
  phone: null,
  role: "APPLICANT",
};

const colors = [
  ["base-100", "bg-base-100", "Cards and panels"],
  ["base-200", "bg-base-200", "The page ground; muted chips"],
  ["base-300", "bg-base-300", "Borders; empty segments"],
  ["primary", "bg-primary", "The main action; filled segments; links"],
  ["secondary", "bg-secondary", "Selected navigation; stage chips"],
  ["accent", "bg-accent", "Reserved"],
  ["warning", "bg-warning", "Messages; the offer panel"],
  ["error", "bg-error", "Errors"],
  ["neutral", "bg-neutral", "The button on the offer panel"],
];

function Block({ title, use, children }: { title: string; use: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="font-semibold">{title}</h3>
      <div className="min-w-0">{children}</div>
      <p className="text-sm text-muted">
        Use: <code className="rounded bg-base-200 px-1.5 py-0.5">{use}</code>
      </p>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="card border border-base-300 bg-base-100">
      <div className="card-body gap-6">
        <h2 className="font-display text-xl font-semibold">{title}</h2>
        {children}
      </div>
    </section>
  );
}

const ROLE_SWATCHES = [
  ["Applicant and visitor", ROLE_THEMES.APPLICANT],
  ["Recruiter", ROLE_THEMES.RECRUITER],
  ["Administrator", ROLE_THEMES.ADMINISTRATOR],
] as const;

export default function StyleguidePage() {
  return (
    <div className="flex flex-col gap-5">
      <PageTitle subtitle="Every block a screen may use, drawn by the real component. Copy the component or the classes under it; do not draw your own.">
        Style guide
      </PageTitle>

      <Section title="Theme">
        <Block title="Colors" use="daisyUI color names only, never a hex value in a page">
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {colors.map(([name, className, role]) => (
              <li key={name} className="flex items-center gap-3">
                <span className={`size-10 shrink-0 rounded-lg border border-base-300 ${className}`} />
                <span>
                  <code className="text-sm">{name}</code>
                  <span className="block text-sm text-muted">{role}</span>
                </span>
              </li>
            ))}
          </ul>
        </Block>
        <Block title="Type" use="Inter for everything (ADR-0015); font-display on titles, which stand out by size and weight; text-muted for secondary text">
          <p className="font-display text-3xl font-semibold">A title in the display face</p>
          <p>Body text in the default face, for everything that is read.</p>
          <p className="text-muted">Secondary text, in text-muted.</p>
          <p className="text-sm font-semibold">A form label, in text-sm font-semibold</p>
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">An eyebrow label</p>
        </Block>
        <Block title="Role colors" use="ADR-0012: the layout sets the role's theme; a page never chooses one">
          <ul className="grid gap-3 sm:grid-cols-3">
            {ROLE_SWATCHES.map(([role, theme]) => (
              <li key={role} data-theme={theme} className="flex flex-col gap-2 rounded-xl border border-base-300 bg-base-100 p-4">
                <span className="font-semibold">{role}</span>
                <span className="flex gap-2">
                  <span className="btn btn-primary btn-sm">Main action</span>
                  <span className="badge badge-secondary">Chip</span>
                </span>
                <code className="text-sm text-muted">{theme}</code>
              </li>
            ))}
          </ul>
        </Block>
      </Section>

      <Section title="Page">
        <Block title="Page title" use="<PageTitle eyebrow? context? subtitle? hero?>…</PageTitle> — one per screen; context is a plain line naming what the title belongs to; hero only on the visitor's front page">
          <div className="flex flex-col gap-4">
            <PageTitle eyebrow="An eyebrow" subtitle="A line under the title.">
              The title of the screen
            </PageTitle>
            <PageTitle context="The organization">A posting&apos;s title</PageTitle>
            <PageTitle hero eyebrow="The front page">A hero title</PageTitle>
          </div>
        </Block>
        <Block title="Header and navigation" use="Drawn only by src/app/layout.tsx and <DeskNav role /> — a sticky header in the role's color with the bridge mark (BrandMark); the current entry is tinted, with a bar in the role's color at its left edge (side column), a ring (tablet tiles) or a short bar above it (phone dock)">
          <div className="flex items-center gap-2.5 rounded-xl bg-primary px-4 py-3 font-display text-xl font-semibold text-primary-content">
            <BrandMark />
            CareerBridge
          </div>
        </Block>
        <Block title="Account menu" use="<AccountMenu user={…} /> — in the header of src/app/layout.tsx only: Log in and Register for a visitor; the name, role and avatar for a logged-in user, with Log out behind the avatar">
          <div className="flex flex-wrap items-center gap-8">
            <AccountMenu user={null} />
            <AccountMenu user={sampleUser} />
          </div>
        </Block>
        <Block title="Content card" use='<article className="card border border-base-300 bg-base-100"><div className="card-body gap-5">…</div></article> — every card carries the soft shadow-lift; a list row gets shadow-lift, and hover-raise when the whole row leads somewhere'>
          <article className="card border border-base-300 bg-base-100">
            <div className="card-body gap-5">
              <p>The main content of a screen sits in one card like this.</p>
            </div>
          </article>
        </Block>
        <Block title="Side panel" use='<section className="flex flex-col gap-3 rounded-2xl border border-base-300 bg-base-100 p-5">…</section> — in an aside, lg:w-80'>
          <section className="flex flex-col gap-3 rounded-2xl border border-base-300 bg-base-100 p-5 lg:w-80">
            <h2 className="font-semibold">A side panel</h2>
            <p className="text-muted">Supporting information next to the main card.</p>
          </section>
        </Block>
      </Section>

      <Section title="Actions">
        <Block title="Buttons" use='btn btn-primary for the one main action; btn for the way back; disabled until the screen allows the action'>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-primary">
              Main action
            </button>
            <button type="button" className="btn">
              Cancel
            </button>
            <button type="button" className="btn btn-primary" disabled>
              Not yet allowed
            </button>
            <button type="button" className="btn btn-neutral">
              On a warning panel
            </button>
          </div>
        </Block>
        <Block title="File with actions" use="A file name once, two lines at most, and btn btn-ghost actions with the file in their aria-label: the usual one text-primary, the rare one not-disabled:text-muted; under the name, to its right on a wide card (@container, @md:)">
          <div className="@container max-w-lg">
            <div className="rounded-xl border border-base-300 @md:flex @md:items-center">
              <div className="min-w-0 px-4 py-3 @md:flex-1">
                <p title="Pat_Kim_Resume.pdf" className="line-clamp-2 wrap-anywhere text-sm font-semibold">
                  Pat_Kim_Resume.pdf
                </p>
                <p className="text-sm text-muted">Uploaded Nov 29, 2026</p>
              </div>
              <div className="grid grid-cols-2 border-t border-base-300 @md:flex @md:border-t-0 @md:pr-2">
                <button type="button" aria-label="Download Pat_Kim_Resume.pdf" className="btn btn-ghost rounded-none rounded-bl-xl -outline-offset-2 text-primary @md:rounded-field">
                  Download
                </button>
                <button type="button" aria-label="Delete Pat_Kim_Resume.pdf" className="btn btn-ghost rounded-none rounded-br-xl border-l-base-300 -outline-offset-2 not-disabled:text-muted @md:rounded-field @md:border-l-transparent">
                  Delete
                </button>
              </div>
            </div>
          </div>
        </Block>
        <Block title="Links" use="link link-primary; add font-semibold no-underline hover:underline for a link that acts like a small action">
          <div className="flex flex-wrap gap-5">
            <Link href="/styleguide" className="link link-primary">
              A link in text
            </Link>
            <Link href="/styleguide" className="link link-primary font-semibold no-underline hover:underline">
              Replace resume
            </Link>
          </div>
        </Block>
      </Section>

      <Section title="Status">
        <Block title="Status pill" use='Every status is a pill with a dot: <PostingStatusBadge postStatus closingReason? />, <StageBadge stage />, <MembershipBadge status label />; for another status, the pill class with a tone (bg-warning text-warning-content, …)'>
          <div className="flex flex-wrap gap-3">
            {["DRAFT", "PENDING_APPROVAL", "RETURNED", "PUBLISHED", "REJECTED", "EXPIRED", "CLOSED"].map((status) => (
              <PostingStatusBadge key={status} postStatus={status} />
            ))}
            <MembershipBadge status="ACTIVE" label="Active" />
            <MembershipBadge status="INFORMATION_REQUESTED" label="Information requested" />
          </div>
        </Block>
        <Block title="Stage badge" use="<StageBadge stage={…} onWarning? /> — stages come from ALL_STAGES in src/lib/stages.ts">
          <div className="flex flex-wrap gap-3">
            {ALL_STAGES.map((stage) => (
              <StageBadge key={stage} stage={stage} />
            ))}
          </div>
        </Block>
        <Block title="Stage progress" use="<StageProgress stage={…} />">
          <div className="flex flex-col gap-3 md:w-40">
            {STAGES.map((stage) => (
              <StageProgress key={stage} stage={stage} />
            ))}
          </div>
        </Block>
        <Block title="Stage bar" use='<StageBar counts={{ Applied: n, … }} selected={stage} onSelect={setStage} /> — the active stages with their counts; the selected one lists below it'>
          <StageBar counts={{ Applied: 7, Screening: 5, Interview: 3, Offer: 1 }} selected="Applied" />
        </Block>
        <Block title="Stage timeline" use="<StageTimeline entries={…} interviews? />">
          <div className="max-w-sm rounded-2xl border border-base-300 bg-base-100 p-5">
            <StageTimeline
              entries={[
                { status: "Applied", date: "2026-10-01" },
                { status: "Screening", date: "2026-10-08" },
                { status: "Interview", date: "2026-10-15" },
              ]}
              interviews={[
                {
                  interviewId: 1,
                  roundNumber: 1,
                  scheduledTime: "2026-10-21T14:00:00",
                  format: "On-site",
                  location: "1200 Austin Ave, Waco",
                },
              ]}
            />
          </div>
        </Block>
        <Block title="Slot meter" use="<SlotMeter used={…} total={APPLICATION_LIMIT} caption? compact? />">
          <div className="grid gap-3 md:grid-cols-3">
            <SlotMeter used={0} total={APPLICATION_LIMIT} />
            <SlotMeter used={3} total={APPLICATION_LIMIT} caption="With a caption." />
            <SlotMeter used={5} total={APPLICATION_LIMIT} />
          </div>
          <div className="mt-3">
            <SlotMeter used={3} total={APPLICATION_LIMIT} compact className="sm:w-64" />
          </div>
        </Block>
        <Block title="Resume on file" use="<ResumeOnFile resume={…}>{what this screen says about it}</ResumeOnFile>">
          <div className="grid gap-3 md:grid-cols-2">
            <ResumeOnFile resume={{ fileName: "Jordan_Lee_Resume.pdf", uploadDate: "2026-09-30T14:00:00" }} />
            <ResumeOnFile resume={null} />
          </div>
        </Block>
      </Section>

      <Section title="Blocks">
        <Block title="Posting card" use="<PostingCard posting={…} /> — in a ul with grid gap-3 lg:grid-cols-2; the whole card is the link and rises on hover (hover-raise)">
          <ul className="grid gap-3 lg:grid-cols-2">
            <PostingCard posting={samplePosting} />
          </ul>
        </Block>
        <Block title="Posting details" use="<PostingDetails posting={…} action={…} /> — every detail of one posting; a white card only on laptops; action sits under the chips">
          <PostingDetails posting={samplePosting} action={<ApplyAction jobPostId={3} reader="applicant" open />} />
        </Block>
        <Block title="Apply panel" use='<ApplyPanel jobPostId reader open side? /> — for a visitor, recruiter or administrator: a card under the chips (lg:hidden), side in an aside on laptops; <ApplyAction> alone for an applicant'>
          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            <ApplyPanel jobPostId={3} reader="visitor" open />
            <ApplyPanel jobPostId={3} reader="visitor" open side />
            <ApplyPanel jobPostId={3} reader="staff" open side />
            <ApplyPanel jobPostId={3} reader="visitor" open={false} side />
          </div>
        </Block>
        <Block title="Application row" use="<ApplicationRow application={…} /> — in a ul with flex flex-col gap-3">
          <ul className="flex flex-col gap-3">
            {applications.map((application) => (
              <ApplicationRow key={application.applicationId} application={application} />
            ))}
          </ul>
        </Block>
        <Block title="User list" use="<UserList directory={…} token={…} /> — the administrator's list of users, with the count of each role, and Deactivate or Reactivate on a recruiter">
          <UserList
            token=""
            directory={{
              usersByRole: { APPLICANT: 1, RECRUITER: 3, ADMINISTRATOR: 1 },
              users: [
                { userId: 1, firstName: "Avery", lastName: "Morgan", email: "admin@careerbridge.example", role: "ADMINISTRATOR", accountStatus: "ACTIVE", deactivated: false },
                { userId: 2, firstName: "Riley", lastName: "Chen", email: "riley.chen@example.com", role: "RECRUITER", accountStatus: "ACTIVE", deactivated: false },
                { userId: 4, firstName: "Ana", lastName: "Ruiz", email: "ana.ruiz@example.com", role: "RECRUITER", accountStatus: "INACTIVE", deactivated: true },
                { userId: 5, firstName: "Lee", lastName: "Huang", email: "lee.huang@example.com", role: "RECRUITER", accountStatus: "PENDING_APPROVAL", deactivated: false },
                { userId: 3, firstName: "Jordan", lastName: "Lee", email: "jordan.lee@example.com", role: "APPLICANT", accountStatus: "ACTIVE", deactivated: false },
              ],
            }}
          />
        </Block>
        <Block title="Summary cards" use='<SummaryCards items={[{ label, value, of?, href }]} /> — on a role&apos;s home only, above its actions: a count the role already sees on the linked screen; value null shows "Not available" (ADR-0013)'>
          <SummaryCards
            items={[
              { label: "Active applications", value: 3, of: 5, href: "/styleguide" },
              { label: "Offers to answer", value: 1, href: "/styleguide" },
              { label: "Published", value: null, href: "/styleguide" },
            ]}
          />
        </Block>
        <Block title="Action row" use="<ActionRow title description href action primary? /> — a role's actions on its home, in a ul with flex flex-col gap-3; primary on one only">
          <ul className="flex flex-col gap-3">
            <ActionRow title="The main action" description="What it is for, in one line." href="/styleguide" action="Do it" primary />
            <ActionRow title="Another action" description="What it is for, in one line." href="/styleguide" action="Open it" />
          </ul>
        </Block>
        <Block title="Offer panel" use="<OfferPanel title organizationName respondBy href /> — the only warning-colored panel on a screen">
          <div className="lg:w-80">
            <OfferPanel
              title={offer.title}
              organizationName={offer.organizationName}
              respondBy={formatDate(offer.expirationDate)}
              href="/styleguide"
            />
          </div>
        </Block>
        <Block title="Messages" use='<div role="status" className="alert alert-warning">…</div>; alert-info for a note, alert-error only for a failure. The icon of each kind comes from globals.css; a page never draws its own'>
          <div className="flex flex-col gap-3">
            <div role="status" className="alert alert-info">
              <span>A note the reader should see.</span>
            </div>
            <div role="status" className="alert alert-warning">
              <span>
                Why something cannot go ahead, and the way out:{" "}
                <Link href="/styleguide" className="link">
                  a link
                </Link>
                .
              </span>
            </div>
            <div role="alert" className="alert alert-error">
              <span>Something failed and what to do about it.</span>
            </div>
          </div>
        </Block>
        <Block title="Tinted messages" use='alert alert-soft alert-success for a confirmation, alert alert-soft alert-error for a refusal or failure — where the mockup draws a tinted message, as on /profile'>
          <div className="flex flex-col gap-3">
            <div role="status" className="alert alert-soft alert-success">
              <span>Profile saved.</span>
            </div>
            <div role="alert" className="alert alert-soft alert-error">
              <span>
                <b>photo.png was not uploaded.</b> The file is not a PDF or DOCX. Choose a PDF or DOCX file of at most 5 MB.
              </span>
            </div>
          </div>
        </Block>
        <Block title="Loading" use='<Loading label="Loading postings…" rows? /> where a component loads its own list; a server page needs none, it arrives whole'>
          <Loading label="Loading postings…" rows={2} />
        </Block>
        <Block title="Empty state" use="<EmptyState action? card?>…</EmptyState> — card, with the inbox icon, when it stands in place of a list of cards">
          <div className="flex flex-col gap-3">
            <EmptyState action={{ href: "/jobs", label: "See all open jobs" }}>
              No applications yet.
            </EmptyState>
            <EmptyState card>No matching postings.</EmptyState>
          </div>
        </Block>
        <Block title="Backend not answering" use="<BackendDown /> — when a fetch in src/lib/api.ts throws or times out; the job board's search instead says it failed (alert-error, UC-01 *a)">
          <div className="flex flex-col gap-3">
            <BackendDown retry={false} local={false} />
            <BackendDown retry={false} local />
          </div>
        </Block>
        <Block title="Placeholder" use='<Placeholder useCase="UC-nn …" owner="…" /> — only until the screen exists'>
          <Placeholder useCase="UC-00 An example" owner="the owner" />
        </Block>
      </Section>

      <Section title="Forms">
        <Block title="Text input" use='<input className="input w-full" /> with a label; sr-only label when the placeholder says it all'>
          <div className="flex flex-col gap-2 md:w-80">
            <label htmlFor="sg-name" className="text-sm font-semibold">
              Organization
            </label>
            <input id="sg-name" type="text" className="input w-full" placeholder="Legal name" />
          </div>
        </Block>
        <Block title="Select" use='<SelectField id label> with its options, from src/components/FormField; a fixed list of values lives in src/lib/postingOptions.ts'>
          <div className="md:w-80">
            <SelectField id="sg-location" label="Location" defaultValue="">
              <option value="">Any location</option>
              <option value="Remote">Remote</option>
            </SelectField>
          </div>
        </Block>
        <Block title="Field with a hint or a refusal" use="<FormField> (or <TextAreaField> for several lines) from src/components: label, input, then the hint, or the backend's reason in text-error with aria-invalid">
          <div className="flex flex-col gap-4">
            <FormField id="sg-hint" label="Password" type="password" hint="At least 10 characters, including a letter and a number." readOnly />
            <FormField id="sg-error" label="Full name" defaultValue="Pat" error="Enter your first and last name." readOnly />
            <TextAreaField id="sg-textarea" label="Skills" defaultValue="SQL, Python" readOnly />
          </div>
        </Block>
        <Block title="Choose a file" use="<FileDrop id hint accept errorId? onFile /> — a file input whose whole box is its label; choosing a file acts at once; errorId ties a refusal drawn elsewhere to the input">
          <div className="md:w-80">
            <FileDrop id="sg-file" accept=".pdf,.docx" hint="PDF or DOCX, up to 5 MB." />
          </div>
        </Block>
        <Block title="Checkbox" use='<input type="checkbox" className="checkbox checkbox-primary" /> inside a label with the text'>
          <label className="flex cursor-pointer items-start gap-3">
            <input type="checkbox" className="checkbox checkbox-primary mt-0.5" />
            <span>I understand what this means.</span>
          </label>
        </Block>
        <Block title="A form" use="fields, then a border-t, then Cancel (btn) and the main action (btn btn-primary) aligned right on wide screens">
          <form className="flex flex-col gap-4" onSubmit={undefined}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="flex flex-col gap-2">
                <label htmlFor="sg-title" className="text-sm font-semibold">
                  Title
                </label>
                <input id="sg-title" type="text" className="input w-full" />
              </div>
              <div className="flex flex-col gap-2">
                <label htmlFor="sg-deadline" className="text-sm font-semibold">
                  Application deadline
                </label>
                <input id="sg-deadline" type="date" className="input w-full" />
              </div>
            </div>
            <div className="flex flex-col-reverse gap-3 border-t border-base-300 pt-4 sm:flex-row sm:justify-end">
              <button type="button" className="btn">
                Cancel
              </button>
              <button type="button" className="btn btn-primary">
                Submit
              </button>
            </div>
          </form>
        </Block>
      </Section>

      <p className="text-sm text-muted">
        Check every block at phone, tablet and laptop width (ADR-0004).
      </p>
    </div>
  );
}
