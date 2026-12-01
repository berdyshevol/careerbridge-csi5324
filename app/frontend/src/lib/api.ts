import { isActiveStage, type ApplicationStage, type Stage } from "./stages";
import type { Role, Session } from "./session";

export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

// Render's free plan takes minutes to wake a sleeping backend. Without a limit
// the page would hang that long; with one it can say so and try again.
export const BACKEND_TIMEOUT_MS = 8000;

export type Organization = {
  organizationId: number;
  name: string;
};

export type JobPosting = {
  jobPostId: number;
  title: string;
  description: string;
  jobRequirements: string;
  location: string;
  employmentType: string;
  salaryRange: string | null;
  numberOfOpenings: number;
  datePosted: string;
  applicationDeadline: string;
  // The public board sends the moment applications stop: 23:59 on the deadline in the organization's zone
  closesAt?: string | null;
  postStatus: string;
  organization: Organization;
  reviewComment?: string | null;
  // Why a closed posting closed: Expired, Filled or Closed by recruiter
  closingReason?: string | null;
};

export type NewPosting = {
  organizationId: number;
  title: string;
  description: string;
  jobRequirements: string;
  location: string;
  employmentType: string;
  salaryRange: string | null;
  numberOfOpenings: number;
  applicationDeadline: string;
};

export type SubmittedApplication = {
  applicationId: number;
  applicationStatus: string;
  activeApplicationCount: number;
};

// Its message is the backend's reason, written for the recruiter
export class PostingRejected extends Error {}

// Its message is the backend's reason, written for the applicant
export class ApplicationRefused extends Error {}

// Its message is the backend's reason, written for the person logging in
export class LogInRefused extends Error {}

// The token expired, or the account lacks the role the call needs: the user logs in again
export class SessionEnded extends Error {}

// UC-12, extension 6c: another administrator decided the posting first; the message says how
export class PostingDecided extends Error {}

function bearer(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export type StartRefusalReason = "POSTING_CLOSED" | "NO_RESUME" | "ALREADY_APPLIED" | "LIMIT_REACHED";

// GET /application: the summary the screen opens with, and the first refusal submit would give
export type ApplicationStart = {
  posting: { postingId: number; title: string; organizationName: string };
  resume: Resume | null; // the resume on file, a copy of which goes with the application
  activeApplicationCount: number;
  applicationLimit: number;
  refusal: { reason: StartRefusalReason; message: string } | null;
};

function backendFetch(
  path: string,
  init?: Omit<RequestInit, "signal">,
  timeoutMs = BACKEND_TIMEOUT_MS,
): Promise<Response> {
  return fetch(`${API_URL}${path}`, {
    cache: "no-store",
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  });
}

// In the order the form shows them, which is also the order of the clean address
const SEARCH_CRITERIA = ["keyword", "location", "organization", "employmentType"] as const;

export type PostingSearchCriteria = Partial<Record<(typeof SEARCH_CRITERIA)[number], string>>;

export type PageQuery = Record<string, string | string[] | undefined>;

// A hand-edited link can repeat a key, and Next.js then hands over an array;
// the search knows one value per criterion, so it takes the first.
export function queryValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export function searchCriteria(query: PageQuery): PostingSearchCriteria {
  return Object.fromEntries(SEARCH_CRITERIA.map((name) => [name, queryValue(query[name])]));
}

// The same query string serves the backend call and the job board's own links,
// so a visitor who opens a posting comes back to the list they searched.
export function searchQuery(criteria: PostingSearchCriteria): string {
  const query = new URLSearchParams();
  for (const name of SEARCH_CRITERIA) {
    const value = criteria[name]?.trim();
    if (value) {
      query.set(name, value);
    }
  }
  const text = query.toString();
  return text ? `?${text}` : "";
}

// Log In (ADR-0010): the backend answers with the token and who it belongs to
export async function logIn(email: string, password: string): Promise<Session> {
  const response = await backendFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const reason = await refusal(response, [401]);
  if (reason !== null) {
    throw new LogInRefused(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// A 400 that names the form's fields: the backend's reason for each one it refused. Spring's own 400
// is JSON too, so only the form's fields are reasons for the user; any other 400 is an error.
async function fieldRefusal<Field extends string>(
  response: Response,
  fields: readonly Field[],
): Promise<Partial<Record<Field, string>> | null> {
  if (response.status !== 400 || !response.headers.get("Content-Type")?.startsWith("application/json")) {
    return null;
  }
  const body: Record<string, unknown> = await response.json();
  const fieldErrors = Object.fromEntries(
    fields.flatMap((name) => (typeof body[name] === "string" ? [[name, body[name] as string]] : [])),
  ) as Partial<Record<Field, string>>;
  if (Object.keys(fieldErrors).length === 0) {
    throw new Error("Backend answered 400");
  }
  return fieldErrors;
}

// UC-02 extension 2a: the backend's reason for each field it refused, keyed by field
export class RegistrationRefused extends Error {
  constructor(readonly fieldErrors: Partial<Record<"fullName" | "email" | "password", string>>) {
    super("The registration was refused");
  }
}

// UC-02 extension 2b; its message suggests logging in instead
export class AlreadyRegistered extends Error {}

// UC-02, CO-02.1: the new Applicant is logged in at once, so the answer is a session
export async function register(fullName: string, email: string, password: string): Promise<Session> {
  const response = await backendFetch("/api/applicants", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fullName, email, password }),
  });
  const fieldErrors = await fieldRefusal(response, ["fullName", "email", "password"]);
  if (fieldErrors) {
    throw new RegistrationRefused(fieldErrors);
  }
  const reason = await refusal(response, [409]);
  if (reason !== null) {
    throw new AlreadyRegistered(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function searchPostings(criteria: PostingSearchCriteria = {}): Promise<JobPosting[]> {
  const response = await backendFetch(`/api/postings${searchQuery(criteria)}`);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function viewPosting(postingId: string): Promise<JobPosting | null> {
  const response = await backendFetch(`/api/postings/${encodeURIComponent(postingId)}`);
  if (response.status === 404 || response.status === 400) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// The calls below need a logged-in user in the right role (ADR-0010)
function endedSession(response: Response) {
  if (response.status === 401 || response.status === 403) {
    throw new SessionEnded();
  }
}

export async function createPosting(token: string, posting: NewPosting): Promise<JobPosting> {
  const response = await backendFetch("/api/postings", {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify(posting),
  });
  endedSession(response);
  const reason = await refusal(response);
  if (reason !== null) {
    throw new PostingRejected(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// The details of a posting being changed: those of a new one but its organization, which stays
export type PostingChanges = Omit<NewPosting, "organizationId">;

// UC-11 extensions 3b and 6a: the recruiter's own Draft or Returned posting, with the Administrator's comment
export async function openPostingForEdit(token: string, postingId: number): Promise<JobPosting> {
  const response = await backendFetch(`/api/postings/${postingId}/edit`, { headers: bearer(token) });
  if (response.status === 404) {
    throw new PostingRejected("There is no posting at this address.");
  }
  return postingAnswer(response, [403, 409]);
}

// CO-11.2: saves the changes; the posting keeps its status until it is submitted
export async function updatePosting(token: string, postingId: number, changes: PostingChanges): Promise<JobPosting> {
  const response = await backendFetch(`/api/postings/${postingId}`, {
    method: "PUT",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify(changes),
  });
  return postingAnswer(response, [400, 403, 409]);
}

// UC-11: a saved draft goes to the administrators' queue
export async function submitJobPosting(token: string, postingId: number): Promise<JobPosting> {
  const response = await backendFetch(`/api/postings/${postingId}/submit`, {
    method: "POST",
    headers: bearer(token),
  });
  return postingAnswer(response, [400, 403, 409]);
}

// UC-13 extension *a, CO-13.2: the recruiter who created a published posting closes it
export async function closePosting(token: string, postingId: number): Promise<JobPosting> {
  const response = await backendFetch(`/api/postings/${postingId}/close`, { method: "POST", headers: bearer(token) });
  if (response.status === 404) {
    throw new PostingRejected("This posting no longer exists.");
  }
  return postingAnswer(response, [403, 409]);
}

// The reason is read first: a 403 that gives one is a posting refusing this recruiter (SCRUM-215),
// while a 403 without one is the token refused, so the session has ended
async function postingAnswer(response: Response, refusals: number[]): Promise<JobPosting> {
  const reason = await refusal(response, refusals);
  if (reason !== null) {
    throw new PostingRejected(reason);
  }
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function startApplication(token: string, postingId: number): Promise<ApplicationStart> {
  const response = await backendFetch(`/api/postings/${postingId}/application`, { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function submitApplication(token: string, postingId: number): Promise<SubmittedApplication> {
  const response = await backendFetch(`/api/postings/${postingId}/application`, {
    method: "POST",
    headers: bearer(token),
  });
  endedSession(response);
  if (response.status === 409) {
    throw new ApplicationRefused((await response.json()).message);
  }
  const text = await refusal(response);
  if (text !== null) {
    throw new ApplicationRefused(text);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

const STAGE_LABELS: Record<string, ApplicationStage> = {
  APPLIED: "Applied",
  SCREENING: "Screening",
  INTERVIEW: "Interview",
  OFFER: "Offer",
  HIRED: "Hired",
  REJECTED: "Rejected",
  WITHDRAWN: "Withdrawn",
  OFFER_DECLINED: "Offer Declined",
};


function stageLabel(status: string): ApplicationStage {
  return STAGE_LABELS[status] ?? "Applied";
}

export type ApplicationSummary = {
  applicationId: number;
  postingId: number;
  title: string;
  organizationName: string;
  location: string;
  employmentType: string;
  applicationStatus: ApplicationStage;
  active: boolean;
  dateApplied: string;
  lastStageChangeDate: string;
};

// An active application, as the applicant desk lists it
export type DeskApplication = {
  applicationId: number;
  postingId: number; // jobPostId of the posting applied to
  title: string;
  organizationName: string;
  location: string;
  employmentType: string;
  applicationStatus: Stage;
  dateApplied?: string;
  lastStageChangeDate?: string;
};

// CO-05.1. Active applications come first from the backend along with the active count;
// ended ones stay in `all` because a posting can be applied to once (A5).
export type Applications = {
  all: ApplicationSummary[];
  active: DeskApplication[];
  activeApplicationCount: number;
  applicationLimit: number;
};

type RawApplicationSummary = Omit<ApplicationSummary, "applicationStatus" | "active"> & {
  applicationStatus: string;
};

type RawApplicationsResponse = {
  applications: RawApplicationSummary[];
  activeApplicationCount: number;
  applicationLimit: number;
};

export async function viewApplications(token: string): Promise<Applications> {
  const response = await backendFetch("/api/applicant/applications", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  const body: RawApplicationsResponse = await response.json();
  const all: ApplicationSummary[] = [];
  const active: DeskApplication[] = [];
  for (const item of body.applications) {
    const label = stageLabel(item.applicationStatus);
    const isActive = isActiveStage(label);
    const base = {
      applicationId: item.applicationId,
      postingId: item.postingId,
      title: item.title,
      organizationName: item.organizationName,
      location: item.location,
      employmentType: item.employmentType,
      dateApplied: item.dateApplied,
      lastStageChangeDate: item.lastStageChangeDate,
    };
    all.push({ ...base, applicationStatus: label, active: isActive });
    if (isActive) {
      active.push({ ...base, applicationStatus: label as Stage });
    }
  }
  return {
    all,
    active,
    activeApplicationCount: body.activeApplicationCount,
    applicationLimit: body.applicationLimit,
  };
}

export type ApplicationAction = "WITHDRAW" | "ACCEPT_OFFER" | "DECLINE_OFFER";

export type StatusHistoryEntry = {
  status: ApplicationStage;
  date: string;
  // The moment of the change; null for an entry made before the time was kept (NFR-UC14.4)
  changedAt?: string | null;
  // Only the recruiter's own review of an application carries these (NFR-UC14.3)
  recruiter?: string | null;
  note?: string | null;
};

export type InterviewSummary = {
  interviewId: number;
  roundNumber: number;
  scheduledTime: string;
  format: string;
  location: string;
};

export type OfferStatus = "PENDING" | "ACCEPTED" | "DECLINED" | "EXPIRED" | "RESCINDED";

export type OfferSummary = {
  offerId: number;
  dateExtended: string;
  startDate: string;
  salary: string;
  terms: string | null;
  expirationDate: string;
  offerLetterFileName: string | null;
  offerLetterFileSize: number | null;
  status: OfferStatus;
  responseDate: string | null;
  revision: number;
  expired: boolean;
  canRespond: boolean;
};

export type OfferDetail = OfferSummary & {
  applicationId: number;
  postingId: number;
  title: string;
  organizationName: string;
};

export type ApplicationDetail = {
  applicationId: number;
  postingId: number;
  title: string;
  organizationName: string;
  location: string;
  employmentType: string;
  applicationStatus: ApplicationStage;
  dateApplied: string;
  statusHistory: StatusHistoryEntry[];
  interviews: InterviewSummary[];
  offer: OfferSummary | null;
  rejectionReason: string | null;
  rejectedAtStage: ApplicationStage | null;
  rejectionDate: string | null;
  withdrawnAt: string | null;
  availableActions: ApplicationAction[];
};

type RawApplicationDetail = Omit<
  ApplicationDetail,
  "applicationStatus" | "statusHistory" | "rejectedAtStage"
> & {
  applicationStatus: string;
  statusHistory: { status: string; date: string; changedAt: string | null }[];
  rejectedAtStage: string | null;
};

// UC-06 / UC-07: an applicant action was refused because the application moved to another stage
export class ApplicationActionRefused extends Error {
  constructor(
    message: string,
    readonly currentStage: ApplicationStage,
  ) {
    super(message);
  }
}

// UC-07 ext 6b (FR-UC07.11): the recruiter revised the offer before the applicant confirmed
export class OfferRevised extends Error {
  constructor(
    message: string,
    readonly revisedOffer: OfferSummary,
  ) {
    super(message);
  }
}

export type WithdrawalPrompt = {
  applicationId: number;
  title: string;
  organizationName: string;
  applicationStatus: ApplicationStage;
  warning: string;
  reasons: string[];
};

export type WithdrawalResult = {
  application: ApplicationDetail;
  activeApplicationCount: number;
  applicationLimit: number;
};

export type OfferResponseResult = {
  application: ApplicationDetail;
  activeApplicationCount: number;
  applicationLimit: number;
};

function mapDetail(raw: RawApplicationDetail): ApplicationDetail {
  return {
    ...raw,
    applicationStatus: stageLabel(raw.applicationStatus),
    statusHistory: raw.statusHistory.map((entry) => ({
      status: stageLabel(entry.status),
      date: entry.date,
      changedAt: entry.changedAt,
    })),
    rejectedAtStage: raw.rejectedAtStage ? stageLabel(raw.rejectedAtStage) : null,
  };
}

// CO-05.2: returns null when the application does not exist or belongs to another applicant (BR-15)
export async function viewApplication(
  token: string,
  applicationId: string,
): Promise<ApplicationDetail | null> {
  const response = await backendFetch(
    `/api/applicant/applications/${encodeURIComponent(applicationId)}`,
    { headers: bearer(token) },
  );
  endedSession(response);
  if (response.status === 404 || response.status === 400) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return mapDetail(await response.json());
}

async function throwIfActionRefused(response: Response): Promise<void> {
  if (response.status === 409) {
    const body: {
      code?: string;
      currentStage?: string;
      message: string;
      offer?: OfferSummary;
    } = await response.json();
    if (body.code === "OFFER_REVISED" && body.offer) {
      throw new OfferRevised(body.message, body.offer);
    }
    throw new ApplicationActionRefused(
      body.message,
      body.currentStage ? stageLabel(body.currentStage) : "Offer",
    );
  }
}

// CO-06.1: fetches posting details, stage, finality warning and reason list before withdrawal
export async function requestWithdrawal(
  token: string,
  applicationId: number,
): Promise<WithdrawalPrompt> {
  const response = await backendFetch(`/api/applicant/applications/${applicationId}/withdrawal`, {
    headers: bearer(token),
  });
  endedSession(response);
  await throwIfActionRefused(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  const raw: Omit<WithdrawalPrompt, "applicationStatus"> & { applicationStatus: string } =
    await response.json();
  return { ...raw, applicationStatus: stageLabel(raw.applicationStatus) };
}

// CO-06.2: confirms withdrawal with an optional reason
export async function withdrawApplication(
  token: string,
  applicationId: number,
  reason?: string,
): Promise<WithdrawalResult> {
  const response = await backendFetch(`/api/applicant/applications/${applicationId}/withdraw`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ reason: reason?.trim() || null }),
  });
  endedSession(response);
  await throwIfActionRefused(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  const raw: {
    application: RawApplicationDetail;
    activeApplicationCount: number;
    applicationLimit: number;
  } = await response.json();
  return {
    application: mapDetail(raw.application),
    activeApplicationCount: raw.activeApplicationCount,
    applicationLimit: raw.applicationLimit,
  };
}

// CO-07.1: fetches offer details for an application at the Offer stage
export async function viewOffer(token: string, applicationId: number): Promise<OfferDetail> {
  const response = await backendFetch(`/api/applicant/applications/${applicationId}/offer`, {
    headers: bearer(token),
  });
  endedSession(response);
  await throwIfActionRefused(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// FR-UC07.1: fetched with the token, as a plain link cannot carry it
export async function downloadOfferLetter(token: string, applicationId: number): Promise<Blob> {
  const response = await backendFetch(`/api/applicant/applications/${applicationId}/offer/letter`, {
    headers: bearer(token),
  });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.blob();
}

// CO-07.2: confirms final acceptance of an active offer
export async function acceptOffer(
  token: string,
  applicationId: number,
  expectedRevision: number,
): Promise<OfferResponseResult> {
  const response = await backendFetch(`/api/applicant/applications/${applicationId}/offer/accept`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ expectedRevision }),
  });
  endedSession(response);
  await throwIfActionRefused(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  const raw: {
    application: RawApplicationDetail;
    activeApplicationCount: number;
    applicationLimit: number;
  } = await response.json();
  return {
    application: mapDetail(raw.application),
    activeApplicationCount: raw.activeApplicationCount,
    applicationLimit: raw.applicationLimit,
  };
}

// CO-07.3: confirms final decline of an active offer with an optional reason
export async function declineOffer(
  token: string,
  applicationId: number,
  reason: string | undefined,
  expectedRevision: number,
): Promise<OfferResponseResult> {
  const response = await backendFetch(`/api/applicant/applications/${applicationId}/offer/decline`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({
      reason: reason?.trim() || null,
      expectedRevision,
    }),
  });
  endedSession(response);
  await throwIfActionRefused(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  const raw: {
    application: RawApplicationDetail;
    activeApplicationCount: number;
    applicationLimit: number;
  } = await response.json();
  return {
    application: mapDetail(raw.application),
    activeApplicationCount: raw.activeApplicationCount,
    applicationLimit: raw.applicationLimit,
  };
}

export type AssistantTurn = {
  role: "user" | "assistant";
  content: string;
};

export type AssistantLink = {
  label: string;
  href: string;
};

export type AssistantReply = {
  reply: string;
  mode: "gemini" | "guided";
  links: AssistantLink[];
};

const ASSISTANT_TIMEOUT_MS = 20000;

// ADR-0016: read-only applicant help assistant (Gemini API with built-in CareerBridge fallback)
export async function askApplicantAssistant(
  token: string,
  message: string,
  history: AssistantTurn[] = [],
): Promise<AssistantReply> {
  const response = await backendFetch(
    "/api/applicant/assistant/chat",
    {
      method: "POST",
      headers: { ...bearer(token), "Content-Type": "application/json" },
      body: JSON.stringify({ message, history }),
    },
    ASSISTANT_TIMEOUT_MS,
  );
  endedSession(response);
  const reason = await refusal(response);
  if (reason !== null) {
    throw new Error(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// CO-03.2 details, in the order the form shows them; all but the names may be left empty
export const PROFILE_FIELDS = [
  "firstName",
  "lastName",
  "phone",
  "location",
  "headline",
  "skills",
  "education",
  "workExperience",
] as const;

export type ProfileField = (typeof PROFILE_FIELDS)[number];

// The backend's limits: its column lengths, and the longest phone number its pattern accepts
export const PROFILE_MAX_LENGTH: Record<ProfileField, number> = {
  firstName: 255,
  lastName: 255,
  phone: 31,
  location: 255,
  headline: 255,
  skills: 2000,
  education: 4000,
  workExperience: 10000,
};

export type ProfileDetails = Record<ProfileField, string>;

// CO-03.1 and CO-03.3; uploadDate is a date-time in UTC, without the zone
export type Resume = { fileName: string; uploadDate: string };

// CO-03.1: an empty detail is null; resume is null until the applicant uploads one
export type Profile = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  location: string | null;
  headline: string | null;
  skills: string | null;
  education: string | null;
  workExperience: string | null;
  resume: Resume | null;
};

export async function viewProfile(token: string): Promise<Profile> {
  const response = await backendFetch("/api/applicant/profile", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-03 extension 4a: the backend's reason for each field it refused, keyed by field
export class ProfileRefused extends Error {
  constructor(readonly fieldErrors: Partial<Record<ProfileField, string>>) {
    super("The profile was refused");
  }
}

// CO-03.2: the answer is the profile as saved
export async function updateProfile(token: string, details: ProfileDetails): Promise<Profile> {
  const response = await backendFetch("/api/applicant/profile", {
    method: "PUT",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify(details),
  });
  endedSession(response);
  const fieldErrors = await fieldRefusal(response, PROFILE_FIELDS);
  if (fieldErrors) {
    throw new ProfileRefused(fieldErrors);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-03 extension 6a; its message is the backend's reason
export class ResumeRefused extends Error {}

// A 5 MB file on a slow connection takes longer than a call without one
const UPLOAD_TIMEOUT_MS = 60000;

// CO-03.3: the answer is the resume now on file, which replaced any previous one (BR-6)
export async function uploadResume(token: string, file: File): Promise<Resume> {
  const body = new FormData();
  body.append("file", file);
  const response = await backendFetch("/api/applicant/resume", { method: "POST", headers: bearer(token), body }, UPLOAD_TIMEOUT_MS);
  endedSession(response);
  const reason = await refusal(response);
  if (reason !== null) {
    throw new ResumeRefused(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-03 extensions 5b and 7a; its message is the backend's reason
export class ResumeNotFound extends Error {}

// UC-03 step 7: fetched with the token, as a plain link cannot carry it
export async function downloadResume(token: string): Promise<Blob> {
  const response = await backendFetch("/api/applicant/resume", { headers: bearer(token) });
  endedSession(response);
  const reason = await refusal(response, [404]);
  if (reason !== null) {
    throw new ResumeNotFound(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.blob();
}

// CO-03.4; applications already sent keep their own copy (A6)
export async function deleteResume(token: string): Promise<void> {
  const response = await backendFetch("/api/applicant/resume", { method: "DELETE", headers: bearer(token) });
  endedSession(response);
  const reason = await refusal(response, [404]);
  if (reason !== null) {
    throw new ResumeNotFound(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
}

// UC-12: the queue of postings waiting for an administrator
export async function openPostingApprovalQueue(token: string): Promise<JobPosting[]> {
  const response = await backendFetch("/api/admin/postings/pending", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// Minimum scope Administrator 2 (FR-ADM.1): every user with their role
export type AccountStatus = "ACTIVE" | "PENDING_VERIFICATION" | "PENDING_APPROVAL" | "INACTIVE";

export type UserRow = {
  userId: number;
  firstName: string;
  lastName: string;
  email: string;
  role: Role;
  accountStatus: AccountStatus;
  // A recruiter the administrator deactivated, not a denied request (FR-ADM.2)
  deactivated: boolean;
};

export type UserDirectory = {
  users: UserRow[];
  usersByRole: Record<Role, number>;
};

export async function viewUsers(token: string): Promise<UserDirectory> {
  const response = await backendFetch("/api/admin/users", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// The backend's reason, e.g. a pending recruiter, who is decided under Recruiter requests instead
export class AccountChangeRefused extends Error {}

// Minimum scope Administrator 3 (FR-ADM.2), CO-ADM.1 and CO-ADM.2
export async function changeRecruiterAccount(
  token: string,
  userId: number,
  change: "deactivate" | "reactivate",
): Promise<UserRow> {
  const response = await backendFetch(`/api/admin/users/${userId}/${change}`, {
    method: "POST",
    headers: bearer(token),
  });
  endedSession(response);
  const reason = await refusal(response, [404, 409]);
  if (reason !== null) {
    throw new AccountChangeRefused(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-14 steps 1-2: the postings of the organization the recruiter acts for, with their applications per active stage
export type ActiveStage = "APPLIED" | "SCREENING" | "INTERVIEW" | "OFFER";

export type RecruiterPostingRow = {
  postingId: number;
  title: string;
  postStatus: string;
  closingReason: string | null;
  applicationsByStage: Record<ActiveStage, number>;
  // Only the recruiter who created a posting may edit or close it
  createdByYou: boolean;
};

export type RecruiterPostings = {
  // Both null when the recruiter acts for no organization
  organizationId: number | null;
  organizationName: string | null;
  postings: RecruiterPostingRow[];
};

export async function viewRecruiterPostings(token: string): Promise<RecruiterPostings> {
  const response = await backendFetch("/api/recruiter/postings", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-14 steps 3-4: another organization's posting or application, and one that does not exist, look alike (BR-15)
export class RecruiterNotFound extends Error {}

export type PostingApplicant = { applicationId: number; name: string; stage: ActiveStage };

export type PostingApplicants = { postingId: number; title: string; applicants: PostingApplicant[] };

export async function viewPostingApplicants(token: string, postingId: number): Promise<PostingApplicants> {
  const response = await backendFetch(`/api/recruiter/postings/${postingId}`, { headers: bearer(token) });
  return recruiterRead(response, (answer) => answer.json());
}

export type ApplicationReview = {
  applicationId: number;
  postingId: number;
  postingTitle: string;
  applicantName: string;
  stage: ApplicationStage;
  // downloadable is false for a copy taken before uploads existed: it has a name but no file
  resume: { fileName: string; fileType: string; fileSize: number; downloadable: boolean };
  profile: { email: string; phone: string | null; location: string | null; headline: string | null };
  history: StatusHistoryEntry[];
  interviews: RecruiterInterview[];
};

export type InterviewOutcome = "Passed" | "Not passed" | "No-show";

// One round as its recruiter sees it; the applicant's view of it, InterviewSummary, has no interviewers,
// outcome or notes (A12)
export type RecruiterInterview = {
  interviewId: number;
  roundNumber: number;
  scheduledTime: string;
  format: string;
  location: string;
  interviewers: string | null;
  outcome: InterviewOutcome | null;
  notes: string | null;
};

const OUTCOME_LABELS: Record<string, InterviewOutcome> = {
  PASSED: "Passed",
  NOT_PASSED: "Not passed",
  NO_SHOW: "No-show",
};

// The wire names with their labels, in the order the dialog offers them
export const INTERVIEW_OUTCOMES = Object.entries(OUTCOME_LABELS);

// CO-14.1: this application only, never the applicant's other applications (BR-15)
type RawApplicationReview = Omit<ApplicationReview, "stage" | "history" | "interviews"> & {
  stage: string;
  interviews: (Omit<RecruiterInterview, "outcome"> & { outcome: string | null })[];
  history: { stage: string; date: string; changedAt: string | null; recruiter: string | null; note: string | null }[];
};

function mapReview(raw: RawApplicationReview): ApplicationReview {
  return {
    ...raw,
    stage: stageLabel(raw.stage),
    history: raw.history.map((entry) => ({
      status: stageLabel(entry.stage),
      date: entry.date,
      changedAt: entry.changedAt,
      recruiter: entry.recruiter,
      note: entry.note,
    })),
    interviews: raw.interviews.map((round) => ({
      ...round,
      outcome: round.outcome ? OUTCOME_LABELS[round.outcome] : null,
    })),
  };
}

export async function reviewApplication(token: string, applicationId: number): Promise<ApplicationReview> {
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}`, { headers: bearer(token) });
  return mapReview(await recruiterRead<RawApplicationReview>(response, (answer) => answer.json()));
}

// UC-14 steps 5-7, CO-14.2: fromStage is the stage the recruiter was looking at, so a stale screen is
// refused (ApplicationActionRefused, with the stage it is at now) instead of moving the application twice
export async function advanceApplication(
  token: string,
  applicationId: number,
  fromStage: ApplicationStage,
  note: string,
): Promise<ApplicationReview> {
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}/advance`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ fromStage: fromStage.toUpperCase(), note: note.trim() || null }),
  });
  await throwIfActionRefused(response);
  return mapReview(await recruiterRead<RawApplicationReview>(response, (answer) => answer.json()));
}

// One application's result of advancing several together: the stage it is at now, and why it was not moved
export type AdvanceResult = {
  applicationId: number;
  moved: boolean;
  stage: ApplicationStage | null;
  reason: string | null;
};

// UC-14 extension 5d, CO-14.2 for several: each application is moved or refused on its own, so a 200 holds a
// result for every one of them
export async function advanceApplications(
  token: string,
  items: { applicationId: number; fromStage: ApplicationStage }[],
): Promise<AdvanceResult[]> {
  const response = await backendFetch("/api/recruiter/applications/advance", {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({
      items: items.map((item) => ({ applicationId: item.applicationId, fromStage: item.fromStage.toUpperCase() })),
    }),
  });
  const answer = await recruiterRead<{
    results: { applicationId: number; moved: boolean; stage?: string; reason?: string }[];
  }>(response, (body) => body.json());
  return answer.results.map((result) => ({
    applicationId: result.applicationId,
    moved: result.moved,
    stage: result.stage ? stageLabel(result.stage) : null,
    reason: result.reason ?? null,
  }));
}

// A18: the reasons a recruiter may give; the backend refuses any other
export const REJECTION_REASONS = [
  "Does not meet the requirements",
  "Another candidate was selected",
  "Interview outcome",
  "Position no longer available",
  "Other",
] as const;

// UC-14 extension 5a, CO-14.3: final, and refused (ApplicationActionRefused) if the application is no longer at
// the stage the recruiter was looking at (extension 6a)
export async function rejectApplication(
  token: string,
  applicationId: number,
  fromStage: ApplicationStage,
  reason: string,
  comment: string,
): Promise<ApplicationReview> {
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}/reject`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ fromStage: fromStage.toUpperCase(), reason, comment: comment.trim() || null }),
  });
  await throwIfActionRefused(response);
  return mapReview(await recruiterRead<RawApplicationReview>(response, (answer) => answer.json()));
}

export type NewInterview = { scheduledTime: string; format: string; location: string; interviewers: string };

// CO-14.4, a newly arranged round
export async function recordInterview(
  token: string,
  applicationId: number,
  interview: NewInterview,
): Promise<ApplicationReview> {
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}/interviews`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({
      scheduledTime: interview.scheduledTime,
      format: interview.format.trim(),
      location: interview.location.trim(),
      interviewers: interview.interviewers.trim() || null,
    }),
  });
  await throwIfActionRefused(response);
  return mapReview(await recruiterRead<RawApplicationReview>(response, (answer) => answer.json()));
}

// CO-14.4, the outcome of a round that has taken place
export async function recordInterviewOutcome(
  token: string,
  applicationId: number,
  interviewId: number,
  outcome: string,
  notes: string,
): Promise<ApplicationReview> {
  const response = await backendFetch(
    `/api/recruiter/applications/${applicationId}/interviews/${interviewId}/outcome`,
    {
      method: "PUT",
      headers: { ...bearer(token), "Content-Type": "application/json" },
      body: JSON.stringify({ outcome, notes: notes.trim() || null }),
    },
  );
  await throwIfActionRefused(response);
  return mapReview(await recruiterRead<RawApplicationReview>(response, (answer) => answer.json()));
}

export type OfferPeriod = "YEARLY" | "MONTHLY" | "HOURLY";

export const OFFER_PERIODS: [OfferPeriod, string][] = [
  ["YEARLY", "per year"],
  ["MONTHLY", "per month"],
  ["HOURLY", "per hour"],
];

export const OFFER_CURRENCIES = ["USD", "EUR", "GBP", "CAD"] as const;

export type OfferTerms = {
  startDate: string;
  compensation: { amount: number; currency: string; period: OfferPeriod };
  otherTerms: string | null;
  responseDeadline: string;
};

// The backend keeps the pay as text; compensation is null when that text is not in the form it writes itself,
// and compensationText is then all there is to show
export type OfferCurrentTerms = Omit<OfferTerms, "compensation"> & {
  compensation: OfferTerms["compensation"] | null;
  compensationText: string | null;
  revision: number;
  // The letter the offer holds now; null when it has none
  letter: { fileName: string; fileSize: number } | null;
};

// 2a and 2b of UC-15: the recruiter may go on after either
export type OfferWarning = "NO_PASSED_INTERVIEW" | "POSTING_WOULD_FILL";

export type OfferForm = {
  applicationId: number;
  mode: "EXTEND" | "REVISE";
  jobTitle: string;
  organizationName: string;
  openings: number;
  acceptedOffers: number;
  outstandingOffers: number;
  warnings: OfferWarning[];
  // The terms of the offer being revised; revision is what reviseOffer must send back
  currentTerms: OfferCurrentTerms | null;
  defaultResponseDeadline: string;
};

// A missing or invalid field of an offer (400); the message is the reason, in plain text
export class OfferInvalid extends Error {}

// UC-15 steps 1-3, CO-15 startOffer: changes nothing. Refused (ApplicationActionRefused) when the application is
// neither at Interview nor holding an unanswered offer (extension 1a).
export async function fetchOfferForm(token: string, applicationId: number): Promise<OfferForm> {
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}/offer`, { headers: bearer(token) });
  await throwIfActionRefused(response);
  return recruiterRead(response, (answer) => answer.json());
}

// What a send does with the offer letter: a new file replaces or adds it, "remove" deletes it, no change keeps it.
// One value, so a file and a removal can never travel together.
export type OfferLetterChange = File | "remove" | undefined;

async function sendOffer(
  token: string,
  applicationId: number,
  method: "POST" | "PUT",
  body: OfferTerms & { expectedRevision?: number },
  letter: OfferLetterChange,
): Promise<ApplicationReview> {
  const terms = JSON.stringify({ ...body, otherTerms: body.otherTerms?.trim() || null });
  const request: RequestInit =
    letter === undefined
      ? { headers: { ...bearer(token), "Content-Type": "application/json" }, body: terms }
      : { headers: bearer(token), body: letterForm(terms, letter) };
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}/offer`, { method, ...request });
  await throwIfActionRefused(response);
  const reason = await refusal(response);
  if (reason !== null) {
    throw new OfferInvalid(reason);
  }
  // The answer wraps the review as {application, offer}
  const written = await recruiterRead<{ application: RawApplicationReview }>(response, (answer) => answer.json());
  return mapReview(written.application);
}

// The parts RecruiterOfferController reads. The browser writes the multipart Content-Type with its boundary, so
// none is set here.
function letterForm(terms: string, letter: File | "remove"): FormData {
  const form = new FormData();
  form.append("terms", new Blob([terms], { type: "application/json" }));
  if (letter === "remove") {
    form.append("removeLetter", "true");
  } else {
    form.append("letter", letter);
  }
  return form;
}

// CO-15.1: refused with ApplicationActionRefused when the application moved since the form was loaded (5b)
export function extendOffer(
  token: string,
  applicationId: number,
  terms: OfferTerms,
  letter?: File,
): Promise<ApplicationReview> {
  return sendOffer(token, applicationId, "POST", terms, letter);
}

// CO-15.2: expectedRevision is the revision the form was filled from, so a revision made meanwhile is refused
export function reviseOffer(
  token: string,
  applicationId: number,
  terms: OfferTerms,
  expectedRevision: number,
  letter?: OfferLetterChange,
): Promise<ApplicationReview> {
  return sendOffer(token, applicationId, "PUT", { ...terms, expectedRevision }, letter);
}

// A link cannot carry the session token, so the file is fetched and handed to the browser as a blob
export async function downloadApplicationResume(token: string, applicationId: number): Promise<Blob> {
  const response = await backendFetch(`/api/recruiter/applications/${applicationId}/resume`, {
    headers: bearer(token),
  });
  return recruiterRead(response, (answer) => answer.blob());
}

async function recruiterRead<T>(response: Response, body: (answer: Response) => Promise<T>): Promise<T> {
  endedSession(response);
  if (response.status === 404) {
    throw new RecruiterNotFound();
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return body(response);
}

export type ReviewAction = "approve" | "return" | "reject";

export async function reviewPosting(
  token: string,
  postingId: number,
  action: ReviewAction,
  comment: string,
): Promise<JobPosting> {
  const response = await backendFetch(`/api/admin/postings/${postingId}/${action}`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ comment: comment || null }),
  });
  endedSession(response);
  if (response.status === 409) {
    throw new PostingDecided(await response.text());
  }
  const reason = await refusal(response);
  if (reason !== null) {
    throw new Error(reason);
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// Only a refusal in plain text is a reason for the user; any other body is the
// server's own error report and must not reach the screen.
async function refusal(response: Response, statuses = [400]): Promise<string | null> {
  const refused = statuses.includes(response.status);
  if (refused && response.headers.get("Content-Type")?.startsWith("text/plain")) {
    return response.text();
  }
  return null;
}

export function isOpen(posting: JobPosting): boolean {
  return posting.postStatus === "PUBLISHED" && posting.closesAt != null && Date.now() < Date.parse(posting.closesAt);
}

const DATE_FORMAT: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };

export function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T00:00:00`).toLocaleDateString("en-US", DATE_FORMAT);
}

// A moment the backend recorded by its UTC clock, shown as the day it was where the user is
export function formatUtcDay(utcDateTime: string): string {
  const normalized = utcDateTime.endsWith("Z") ? utcDateTime : `${utcDateTime}Z`;
  return new Date(normalized).toLocaleDateString("en-US", DATE_FORMAT);
}

const DATE_TIME_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
};

const MOMENT_FORMAT: Intl.DateTimeFormatOptions = {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
};

// A moment the backend recorded (an Instant), shown in the zone of whoever reads it
export function formatMoment(instant: string): string {
  return new Date(instant).toLocaleString("en-US", MOMENT_FORMAT);
}

export function formatDateTime(isoDateTime: string): string {
  return new Date(isoDateTime).toLocaleString("en-US", DATE_TIME_FORMAT);
}

// UC-08, UC-09, UC-10: recruiters, their organizations and the Administrator's approval of them

// What a recruiter or the Administrator sees of an organization
export type OrganizationSummary = {
  organizationId: number;
  name: string;
  website: string | null;
  industry: string | null;
  headquarters: string | null;
  size: string | null;
  description: string | null;
};

// UC-08 step 3, and UC-09 extension 3a; only the name and the website are required
export const ORGANIZATION_FIELDS = ["name", "website", "industry", "headquarters", "size", "description"] as const;
export type OrganizationField = (typeof ORGANIZATION_FIELDS)[number];
export type OrganizationDetails = Record<OrganizationField, string>;

export const RECRUITER_FIELDS = ["fullName", "jobTitle", "email", "phone", "password"] as const;
export type RecruiterField = (typeof RECRUITER_FIELDS)[number];
export type RecruiterDetails = Record<RecruiterField, string>;

// The backend names an organization's fields organization.<field>
const REGISTRATION_FIELDS = [
  ...RECRUITER_FIELDS,
  ...ORGANIZATION_FIELDS.map((name) => `organization.${name}` as const),
] as const;
export type RegistrationField = (typeof REGISTRATION_FIELDS)[number];

export type MembershipStatus =
  | "AWAITING_VERIFICATION"
  | "PENDING"
  | "INFORMATION_REQUESTED"
  | "ACTIVE"
  | "DENIED"
  | "CANCELLED";

export type Membership = {
  membershipId: number;
  organization: OrganizationSummary;
  status: MembershipStatus;
  statusLabel: string;
  role: string | null;
  requestedAt: string;
  approvedAt: string | null;
  decisionNote: string | null;
};

export type RecruiterRegistration = {
  email: string;
  organizationName: string;
  joinsExistingOrganization: boolean;
  // Only where there is no mail service to carry it: a demonstration or the test database
  verificationLink: string | null;
};

// UC-08 extension 4a: the backend's reason for each field it refused
export class RecruiterRegistrationRefused extends Error {
  constructor(readonly fieldErrors: Partial<Record<RegistrationField, string>>) {
    super("The registration was refused");
  }
}

// UC-08 extension 4c, UC-09 extension 3a: the organization is registered; the visitor may ask to join it
export class OrganizationRegistered extends Error {
  constructor(readonly organization: OrganizationSummary) {
    super("This organization is already registered.");
  }
}

// UC-09 6a and 6b, UC-10 6a: the membership already has this status, and nothing changed
export class MembershipConflict extends Error {
  constructor(
    readonly status: MembershipStatus,
    readonly statusLabel: string,
    message: string,
  ) {
    super(message);
  }
}

// UC-08 extension 6a when expired; otherwise a link never sent or already used
export class VerificationLinkRefused extends Error {
  constructor(
    readonly expired: boolean,
    message: string,
  ) {
    super(message);
  }
}

async function jsonConflict(response: Response): Promise<Record<string, unknown> | null> {
  if (response.status !== 409 || !response.headers.get("Content-Type")?.startsWith("application/json")) {
    return null;
  }
  return response.json();
}

// 4b and 4c come back as a 409 that says which one it is
async function registrationConflict(response: Response) {
  const conflict = await jsonConflict(response);
  if (conflict?.reason === "EMAIL_REGISTERED") {
    throw new AlreadyRegistered(String(conflict.message));
  }
  if (conflict?.reason === "ORGANIZATION_REGISTERED") {
    throw new OrganizationRegistered(conflict.organization as OrganizationSummary);
  }
  if (conflict && typeof conflict.status === "string") {
    throw new MembershipConflict(
      conflict.status as MembershipStatus,
      String(conflict.statusLabel),
      String(conflict.message),
    );
  }
}

// CO-08.1. joinOrganizationId instead of organization once the visitor accepted to join (4c).
export async function submitRecruiterRegistration(
  recruiter: RecruiterDetails,
  organization: OrganizationDetails | null,
  joinOrganizationId?: number,
): Promise<RecruiterRegistration> {
  const response = await backendFetch("/api/recruiters", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...recruiter, organization, joinOrganizationId: joinOrganizationId ?? null }),
  });
  const fieldErrors = await fieldRefusal(response, REGISTRATION_FIELDS);
  if (fieldErrors) {
    throw new RecruiterRegistrationRefused(fieldErrors);
  }
  await registrationConflict(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

async function verificationRefusal(response: Response) {
  if (response.status === 404 || response.status === 410) {
    const body = await response.json();
    throw new VerificationLinkRefused(Boolean(body.expired), String(body.message));
  }
}

// CO-08.2
export async function verifyRecruiterEmail(token: string): Promise<void> {
  const response = await backendFetch("/api/recruiters/verification", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  await verificationRefusal(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
}

// UC-08 extension 6a: the answer holds the new link only where verificationLink would
export async function requestNewVerificationLink(token: string): Promise<{ verificationLink?: string }> {
  const response = await backendFetch("/api/recruiters/verification/new", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  await verificationRefusal(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-09 steps 2-3: a read of the registered organizations, by name or website
export async function searchOrganizations(query: string): Promise<OrganizationSummary[]> {
  const response = await backendFetch(`/api/organizations?query=${encodeURIComponent(query)}`);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function viewMemberships(token: string): Promise<Membership[]> {
  const response = await backendFetch("/api/recruiter/memberships", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// FR-UC14.11: the organization the recruiter acts for, and the Active ones they can switch to
export type ActingOrganization = {
  acting: OrganizationSummary | null;
  organizations: OrganizationSummary[];
};

export async function viewActingOrganization(token: string): Promise<ActingOrganization> {
  const response = await backendFetch("/api/recruiter/acting-organization", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function switchOrganization(token: string, organizationId: number): Promise<ActingOrganization> {
  const response = await backendFetch("/api/recruiter/acting-organization", {
    method: "PUT",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ organizationId }),
  });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-09 step 5 and extension 3a: the backend's reason for each field it refused
export class MembershipRequestRefused extends Error {
  constructor(readonly fieldErrors: Record<string, string>) {
    super("The request was refused");
  }
}

const MEMBERSHIP_REQUEST_FIELDS = [
  "organizationId",
  "role",
  "justification",
  ...ORGANIZATION_FIELDS.map((name) => `organization.${name}` as const),
] as const;

// CO-09.1: organizationId of a registered organization, or organization for a new one (3a)
export async function submitMembershipRequest(
  token: string,
  request: { organizationId?: number; organization?: OrganizationDetails; role: string; justification: string },
): Promise<Membership> {
  const response = await backendFetch("/api/recruiter/memberships", {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify(request),
  });
  endedSession(response);
  const fieldErrors = await fieldRefusal(response, MEMBERSHIP_REQUEST_FIELDS);
  if (fieldErrors) {
    throw new MembershipRequestRefused(fieldErrors);
  }
  await registrationConflict(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// UC-09 extension *a
export async function cancelMembershipRequest(token: string, membershipId: number): Promise<Membership> {
  const response = await backendFetch(`/api/recruiter/memberships/${membershipId}/cancel`, {
    method: "POST",
    headers: bearer(token),
  });
  endedSession(response);
  await registrationConflict(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export type RecruiterRequestType =
  | "NEW_RECRUITER_NEW_ORGANIZATION"
  | "NEW_RECRUITER_EXISTING_ORGANIZATION"
  | "ADDITIONAL_ORGANIZATION"
  | "ADDITIONAL_NEW_ORGANIZATION";

// UC-10 step 2
export type RecruiterRequestEntry = {
  requestId: number;
  requestType: RecruiterRequestType;
  requestTypeLabel: string;
  requesterName: string;
  organizationName: string;
  requestedAt: string;
  status: MembershipStatus;
  statusLabel: string;
  reviewFlag: string | null;
};

// UC-10 step 4; duplicateOf is the registered organization a new one duplicates (5c)
export type RecruiterRequestDetails = {
  requestId: number;
  requestType: RecruiterRequestType;
  requestTypeLabel: string;
  status: MembershipStatus;
  statusLabel: string;
  requestedAt: string;
  reviewFlag: string | null;
  requester: { name: string; email: string; jobTitle: string | null; phone: string | null };
  memberships: Membership[];
  organization: OrganizationSummary;
  role: string | null;
  justification: string | null;
  decisionNote: string | null;
  duplicateOf: OrganizationSummary | null;
};

export async function openRecruiterRequestQueue(token: string): Promise<RecruiterRequestEntry[]> {
  const response = await backendFetch("/api/admin/requests", { headers: bearer(token) });
  endedSession(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export async function selectRecruiterRequest(token: string, requestId: string): Promise<RecruiterRequestDetails | null> {
  const response = await backendFetch(`/api/admin/requests/${encodeURIComponent(requestId)}`, { headers: bearer(token) });
  endedSession(response);
  if (response.status === 404 || response.status === 400) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

export type RequestDecision = "approve" | "deny" | "request-information";

// CO-10.1, and extensions 5a and 5b, which need the note
export async function decideRecruiterRequest(
  token: string,
  requestId: number,
  decision: RequestDecision,
  note = "",
): Promise<Membership> {
  const response = await backendFetch(`/api/admin/requests/${requestId}/${decision}`, {
    method: "POST",
    headers: { ...bearer(token), "Content-Type": "application/json" },
    body: JSON.stringify({ note }),
  });
  endedSession(response);
  const fieldErrors = await fieldRefusal(response, ["reason", "question"]);
  if (fieldErrors) {
    throw new Error(fieldErrors.reason ?? fieldErrors.question);
  }
  await registrationConflict(response);
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// An instant the backend sends with its zone, shown as the day it was where the user is
export function formatInstantDay(instant: string): string {
  return new Date(instant).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Log In, forgotten password. A reset link that expired, was replaced by a newer one, or was used
export class ResetLinkRefused extends Error {
  constructor(
    readonly expired: boolean,
    message: string,
  ) {
    super(message);
  }
}

export class NewPasswordRefused extends Error {
  constructor(readonly password: string) {
    super(password);
  }
}

// CO-LI.1. The same answer whether or not the account exists; resetLink only where there is no mail service
export async function requestPasswordReset(email: string): Promise<{ resetLink?: string }> {
  const response = await backendFetch("/api/auth/password-reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
  return response.json();
}

// CO-LI.2
export async function resetPassword(token: string, password: string): Promise<void> {
  const response = await backendFetch("/api/auth/password-reset/new-password", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token, password }),
  });
  const fieldErrors = await fieldRefusal(response, ["password"]);
  if (fieldErrors?.password) {
    throw new NewPasswordRefused(fieldErrors.password);
  }
  if (response.status === 404 || response.status === 410) {
    const body = await response.json();
    throw new ResetLinkRefused(Boolean(body.expired), String(body.message));
  }
  if (!response.ok) {
    throw new Error(`Backend answered ${response.status}`);
  }
}
