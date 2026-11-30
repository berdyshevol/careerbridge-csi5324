import { fireEvent, render, screen, within } from "@testing-library/react";
import type { PostingApplicants } from "@/lib/api";
import RecruiterPostingApplicants from "./RecruiterPostingApplicants";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const answer: PostingApplicants = {
  postingId: 7,
  title: "Data Analyst",
  applicants: [
    { applicationId: 31, name: "Chris Alvarez", stage: "APPLIED" },
    { applicationId: 32, name: "Hannah Brooks", stage: "APPLIED" },
    { applicationId: 33, name: "Omar Haddad", stage: "SCREENING" },
    { applicationId: 34, name: "Grace Liu", stage: "OFFER" },
  ],
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

describe("RecruiterPostingApplicants", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("shows the posting, a count for each stage, and the applicants at the first stage", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));

    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    expect(await screen.findByRole("heading", { name: "Data Analyst" })).toBeInTheDocument();
    const stages = within(screen.getByRole("navigation", { name: "Stages" }));
    expect(stages.getByRole("button", { name: /^2\s*Applied$/ })).toHaveAttribute("aria-current", "true");
    expect(stages.getByRole("button", { name: /^1\s*Screening$/ })).toBeInTheDocument();
    expect(stages.getByRole("button", { name: /^0\s*Interview$/ })).toBeInTheDocument();
    expect(stages.getByRole("button", { name: /^1\s*Offer$/ })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual([
      "Chris AlvarezOpen",
      "Hannah BrooksOpen",
    ]);
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/recruiter\/postings\/7$/);
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer t");
  });

  it("lists the applicants of another stage when its count is chosen", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    fireEvent.click(await screen.findByRole("button", { name: /Screening/ }));

    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Omar HaddadOpen"]);
    expect(screen.getByRole("button", { name: /Screening/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getByRole("button", { name: /Applied/ })).not.toHaveAttribute("aria-current");
  });

  it("opens on the first stage that has applicants when none is at Applied", async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, { ...answer, applicants: [{ applicationId: 34, name: "Grace Liu", stage: "OFFER" }] }),
    );

    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    expect(await screen.findByRole("button", { name: /^1\s*Offer$/ })).toHaveAttribute("aria-current", "true");
    expect(screen.getAllByRole("listitem").map((row) => row.textContent)).toEqual(["Grace LiuOpen"]);
  });

  it("offers to move the chosen applicants to the next stage, and only once some are chosen", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    await screen.findByRole("heading", { name: "Data Analyst" });
    expect(screen.queryByRole("button", { name: /^Move / })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Choose Chris Alvarez" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Choose Hannah Brooks" }));

    expect(screen.getByRole("button", { name: "Move 2 to Screening" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Choose Chris Alvarez" }));

    expect(screen.getByRole("button", { name: "Move 1 to Screening" })).toBeInTheDocument();
  });

  it("stops at 50 chosen applicants, which is all the system takes at a time, and says so", async () => {
    const many = Array.from({ length: 51 }, (_, index) => ({
      applicationId: 100 + index,
      name: `Applicant ${index + 1}`,
      stage: "APPLIED",
    }));
    fetchMock.mockResolvedValueOnce(reply(200, { ...answer, applicants: many }));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    await screen.findByRole("heading", { name: "Data Analyst" });
    expect(screen.queryByText(/at most 50/i)).not.toBeInTheDocument();
    // One lookup: a role query per box is too slow on 51 rows that render again after each click
    const boxes = screen.getAllByRole("checkbox");
    for (const box of boxes.slice(0, 50)) {
      fireEvent.click(box);
    }

    expect(screen.getByRole("button", { name: "Move 50 to Screening" })).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: "Choose Applicant 51" })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: "Choose Applicant 1" })).toBeEnabled();
    expect(screen.getByText(/at most 50/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole("checkbox", { name: "Choose Applicant 1" }));

    expect(screen.getByRole("checkbox", { name: "Choose Applicant 51" })).toBeEnabled();
  });

  it("names the next stage for Screening, and offers no move from Offer", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    fireEvent.click(await screen.findByRole("button", { name: /Screening/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Choose Omar Haddad" }));
    expect(screen.getByRole("button", { name: "Move 1 to Interview" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Offer/ }));
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Move / })).not.toBeInTheDocument();
  });

  it("forgets the chosen applicants when another stage is shown", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    fireEvent.click(await screen.findByRole("checkbox", { name: "Choose Chris Alvarez" }));
    fireEvent.click(screen.getByRole("button", { name: /^\d+\s*Screening$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^\d+\s*Applied$/ }));

    expect(screen.getByRole("checkbox", { name: "Choose Chris Alvarez" })).not.toBeChecked();
    expect(screen.queryByRole("button", { name: /^Move / })).not.toBeInTheDocument();
  });

  it("moves the chosen applicants together, shows where each stands and names the ones it could not move", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Choose Chris Alvarez" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Choose Hannah Brooks" }));
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        results: [
          { applicationId: 31, moved: true, stage: "SCREENING" },
          {
            applicationId: 32,
            moved: false,
            stage: "SCREENING",
            reason: "This application is no longer at the Applied stage. It is at Screening.",
          },
        ],
      }),
    );
    fetchMock.mockResolvedValueOnce(
      reply(200, {
        ...answer,
        applicants: answer.applicants.map((applicant) =>
          applicant.applicationId === 33 || applicant.applicationId === 34
            ? applicant
            : { ...applicant, stage: "SCREENING" },
        ),
      }),
    );

    fireEvent.click(screen.getByRole("button", { name: "Move 2 to Screening" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Could not move: Hannah Brooks.");
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toMatch(/\/api\/recruiter\/applications\/advance$/);
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer t");
    expect(JSON.parse(init.body)).toEqual({
      items: [
        { applicationId: 31, fromStage: "APPLIED" },
        { applicationId: 32, fromStage: "APPLIED" },
      ],
    });
    expect(screen.queryByRole("button", { name: /^Move / })).not.toBeInTheDocument();
    expect(await screen.findByRole("button", { name: /^3\s*Screening$/ })).toBeInTheDocument();
  });

  it("says nothing about unmoved applications when every one moved", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Choose Chris Alvarez" }));
    fetchMock.mockResolvedValueOnce(reply(200, { results: [{ applicationId: 31, moved: true, stage: "SCREENING" }] }));
    fetchMock.mockResolvedValueOnce(reply(200, answer));

    fireEvent.click(screen.getByRole("button", { name: "Move 1 to Screening" }));

    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("keeps the choice and says so when the move could not be made", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Choose Chris Alvarez" }));
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));

    fireEvent.click(screen.getByRole("button", { name: "Move 1 to Screening" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The applications could not be moved");
    expect(screen.getByRole("checkbox", { name: "Choose Chris Alvarez" })).toBeChecked();
  });

  it("says the applications were moved when only the refreshed list could not be loaded", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Choose Chris Alvarez" }));
    fetchMock.mockResolvedValueOnce(reply(200, { results: [{ applicationId: 31, moved: true, stage: "SCREENING" }] }));
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));

    fireEvent.click(screen.getByRole("button", { name: "Move 1 to Screening" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("were moved");
    expect(screen.getByRole("alert")).not.toHaveTextContent("could not be moved");
    expect(screen.getByRole("checkbox", { name: "Choose Chris Alvarez" })).not.toBeChecked();
  });

  it("opens the review of an applicant", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    const open = await screen.findByRole("link", { name: "Open Chris Alvarez" });

    expect(open).toHaveAttribute("href", "/recruiter/applications/31");
    expect(screen.getByRole("link", { name: /Postings/ })).toHaveAttribute("href", "/recruiter/postings");
  });

  it("says so when the posting has no applications", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { postingId: 7, title: "Data Analyst", applicants: [] }));

    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    expect(await screen.findByText("No applications.")).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Stages" })).not.toBeInTheDocument();
  });

  it("answers a posting that is not found, or is another organization's, with the same words", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Job posting 9 not found", { status: 404 }));

    render(<RecruiterPostingApplicants token="t" postingId={9} />);

    expect(await screen.findByText("There is no posting at this address.")).toBeInTheDocument();
  });

  it("asks to log in again when the session has ended", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 }));

    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    expect(await screen.findByText("Your session has ended")).toBeInTheDocument();
  });

  it("says the applicants could not be loaded when the backend fails", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));

    render(<RecruiterPostingApplicants token="t" postingId={7} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("The applicants could not be loaded");
  });
});
