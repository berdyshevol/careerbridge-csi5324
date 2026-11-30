import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JobPosting } from "@/lib/api";
import type { Desk } from "@/lib/apply";
import ApplyForm from "./ApplyForm";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const jordan = { firstName: "Jordan", lastName: "Lee", email: "jordan.lee@example.com", phone: "(254) 555-0142", role: "APPLICANT" as const };

const posting: JobPosting = {
  jobPostId: 2,
  title: "Data Analyst Intern",
  description: "",
  jobRequirements: "",
  location: "On-site",
  employmentType: "Part-time",
  salaryRange: null,
  numberOfOpenings: 1,
  datePosted: "2026-10-01",
  applicationDeadline: "2999-12-31",
  closesAt: "3000-01-01T05:59:00Z",
  postStatus: "PUBLISHED",
  organization: { organizationId: 2, name: "Waco Health Partners" },
};

const desk: Desk = {
  applications: [
    {
      applicationId: 1,
      postingId: 3,
      title: "Backend Developer",
      organizationName: "Brazos Analytics",
      location: "Remote",
      employmentType: "Full-time",
      applicationStatus: "Interview",
    },
  ],
  refusal: null,
  applicationLimit: 5,
  resume: { fileName: "Jordan_Lee_Resume.pdf", uploadDate: "2026-09-30T14:00:00" },
};

function backendAnswers(response: Partial<Response>) {
  const fetch = vi.fn().mockResolvedValue({ headers: new Headers(), ...response });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("ApplyForm", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows the posting, the contact details, the resume and the slots in use (FR-UC04.1)", () => {
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    expect(screen.getByRole("heading", { level: 1, name: "Data Analyst Intern" })).toBeInTheDocument();
    expect(screen.getByText("Jordan Lee")).toBeInTheDocument();
    expect(screen.getByText("jordan.lee@example.com")).toBeInTheDocument();
    expect(screen.getByText("Jordan_Lee_Resume.pdf")).toBeInTheDocument();
    expect(screen.getByText("Uploaded Sep 30, 2026")).toBeInTheDocument();
    expect(screen.getByText("of 5 in use").previousSibling).toHaveTextContent("1");
  });

  it("submits only after the applicant acknowledges that it cannot be edited (FR-UC04.2)", async () => {
    const user = userEvent.setup();
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    const submit = screen.getByRole("button", { name: "Submit application" });
    expect(submit).toBeDisabled();

    // Withdrawing does not let the applicant apply to the same posting again (4c, A5)
    expect(screen.queryByText(/apply again/i)).not.toBeInTheDocument();
    await user.click(
      screen.getByRole("checkbox", {
        name: "I understand that a submitted application cannot be edited. I can only withdraw it.",
      }),
    );
    expect(submit).toBeEnabled();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/jobs/2");
  });

  it("confirms the submission with the backend's count and a link to tracking (FR-UC04.4, FR-UC04.5)", async () => {
    const fetch = backendAnswers({
      ok: true,
      status: 201,
      json: () => Promise.resolve({ applicationId: 7, applicationStatus: "APPLIED", activeApplicationCount: 2 }),
    });
    const user = userEvent.setup();
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    expect(await screen.findByRole("heading", { level: 1, name: "Application submitted" })).toBeInTheDocument();
    expect(fetch.mock.calls[0][0]).toContain("/api/postings/2/application");
    // The backend copies the resume on file; the screen sends none
    expect(fetch.mock.calls[0][1].body).toBeUndefined();
    expect(screen.getByText(/2 of 5 active applications/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Track application status" })).toHaveAttribute(
      "href",
      "/applications",
    );
  });

  it("sends the applicant's token and says when the session has ended (ADR-0010)", async () => {
    const fetch = backendAnswers({ ok: false, status: 401 });
    const user = userEvent.setup();
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Your session has ended");
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe("Bearer applicant-token");
    expect(refresh).toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Application submitted" })).not.toBeInTheDocument();
  });

  it("shows the reason the backend names when the submit is refused (extension 4b)", async () => {
    backendAnswers({
      ok: false,
      status: 409,
      headers: new Headers({ "Content-Type": "application/json" }),
      json: () => Promise.resolve({ reason: "LIMIT_REACHED", message: "You have 5 active applications." }),
    });
    const user = userEvent.setup();
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("You have 5 active applications.");
  });

  it("shows the refusal when the posting closes while the form is open (UC-13)", async () => {
    backendAnswers({
      ok: false,
      status: 400,
      headers: new Headers({ "Content-Type": "text/plain;charset=UTF-8" }),
      text: () => Promise.resolve("This posting no longer accepts applications."),
    });
    const user = userEvent.setup();
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("This posting no longer accepts applications.");
    expect(screen.queryByRole("heading", { name: "Application submitted" })).not.toBeInTheDocument();
  });

  it("refuses a posting whose earlier application has ended, since a posting is applied to once (A5)", () => {
    render(<ApplyForm posting={{ ...posting, jobPostId: 7 }} session={{ token: "applicant-token", user: jordan }} desk={{ ...desk, refusal: "ALREADY_APPLIED" }} />);

    expect(screen.getByRole("status")).toHaveTextContent("You already applied to this posting; that application has ended.");
    expect(screen.queryByRole("button", { name: "Submit application" })).not.toBeInTheDocument();
  });

  it("explains an earlier application to the same posting and offers no submit (extension 4c)", () => {
    render(<ApplyForm posting={{ ...posting, jobPostId: 3 }} session={{ token: "applicant-token", user: jordan }} desk={{ ...desk, refusal: "ALREADY_APPLIED" }} />);

    expect(screen.getByRole("status")).toHaveTextContent("You already applied to this posting");
    expect(screen.getByRole("status")).toHaveTextContent("Interview");
    expect(screen.queryByRole("button", { name: "Submit application" })).not.toBeInTheDocument();
  });

  it("asks for a resume first when none is on file (FR-UC04.6)", () => {
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={{ ...desk, resume: null, refusal: "NO_RESUME" }} />);

    expect(screen.getByRole("status")).toHaveTextContent("A resume is required");
    // Extension 2a: the profile brings the applicant back to this Apply page after the upload
    const back = "/profile?next=%2Fjobs%2F2%2Fapply";
    expect(screen.getByRole("link", { name: "Upload a resume" })).toHaveAttribute("href", back);
    expect(screen.getByRole("link", { name: "Upload one in Profile & resume" })).toHaveAttribute("href", back);
  });

  it("brings the applicant back here after replacing the resume (extension 3a)", () => {
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={desk} />);

    expect(screen.getByRole("link", { name: "Replace resume" })).toHaveAttribute("href", "/profile?next=%2Fjobs%2F2%2Fapply");
  });

  it("says the posting is closed when the backend names it, whatever the browser's clock (extension 1c)", () => {
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={{ ...desk, refusal: "POSTING_CLOSED" }} />);

    expect(screen.getByRole("status")).toHaveTextContent("This posting no longer accepts applications.");
    expect(screen.queryByRole("button", { name: "Submit application" })).not.toBeInTheDocument();
  });

  it("lists the active applications when the limit is reached (FR-UC04.7)", () => {
    const full: Desk = {
      ...desk,
      applications: [1, 3, 4, 5, 6].map((postingId) => ({
        ...desk.applications[0],
        applicationId: postingId,
        postingId,
        title: `Posting ${postingId}`,
      })),
      refusal: "LIMIT_REACHED",
    };
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={full} />);

    expect(screen.getByRole("status")).toHaveTextContent("5 active applications");
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.queryByRole("button", { name: "Submit application" })).not.toBeInTheDocument();
  });

  it("counts the slots against the limit the backend sends, not a number of its own (BR-4)", async () => {
    backendAnswers({
      ok: true,
      status: 201,
      json: () => Promise.resolve({ applicationId: 7, applicationStatus: "APPLIED", activeApplicationCount: 2 }),
    });
    const user = userEvent.setup();
    render(<ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={{ ...desk, applicationLimit: 3 }} />);
    expect(screen.getByText("of 3 in use")).toBeInTheDocument();

    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Submit application" }));
    expect(await screen.findByText(/2 of 3 active applications/)).toBeInTheDocument();
  });

  it("names the backend's limit when it is reached (FR-UC04.7)", () => {
    render(
      <ApplyForm posting={posting} session={{ token: "applicant-token", user: jordan }} desk={{ ...desk, applicationLimit: 3, refusal: "LIMIT_REACHED" }} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("You have 3 active applications");
  });
});
