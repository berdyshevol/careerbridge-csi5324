import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RecruiterApplicationReview from "./RecruiterApplicationReview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

const answer = {
  applicationId: 31,
  postingId: 7,
  postingTitle: "Data Analyst",
  applicantName: "Jordan Lee",
  stage: "INTERVIEW",
  resume: { fileName: "jordan-lee.pdf", fileType: "application/pdf", fileSize: 2048, downloadable: true },
  profile: {
    email: "jordan.lee@example.com",
    phone: "(512) 555-0193",
    location: "Austin, TX",
    headline: "Analyst moving from retail to healthcare",
  },
  history: [
    { stage: "APPLIED", date: "2026-10-09" },
    { stage: "SCREENING", date: "2026-10-14" },
    { stage: "INTERVIEW", date: "2026-10-20" },
  ],
};

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

describe("RecruiterApplicationReview", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  it("shows the applicant, the resume copy, the profile and this application's stage history", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));

    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    expect(await screen.findByRole("heading", { name: "Jordan Lee" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Data Analyst · Interview stage/ })).toHaveAttribute(
      "href",
      "/recruiter/postings/7",
    );
    expect(screen.getByText("jordan-lee.pdf")).toBeInTheDocument();
    expect(screen.getByText(/2 KB/)).toBeInTheDocument();
    const profile = within(screen.getByRole("heading", { name: "Profile" }).closest("section")!);
    expect(profile.getByText("jordan.lee@example.com")).toBeInTheDocument();
    expect(profile.getByText("(512) 555-0193")).toBeInTheDocument();
    expect(profile.getByText("Austin, TX")).toBeInTheDocument();
    expect(profile.getByText("Analyst moving from retail to healthcare")).toBeInTheDocument();
    const history = within(screen.getByRole("heading", { name: "Stage history" }).closest("section")!);
    expect(history.getAllByRole("listitem").map((entry) => entry.textContent)).toEqual([
      "AppliedOct 9, 2026",
      "ScreeningOct 14, 2026",
      "InterviewOct 20, 2026",
    ]);
  });

  it("draws no move at the Interview stage, where the next step is an offer or a rejection", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));

    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    await screen.findByRole("heading", { name: "Jordan Lee" });
    expect(screen.queryByRole("button", { name: /Move|offer|interview/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Reject" }).length).toBeGreaterThan(0);
  });

  describe("rejecting", () => {
    const rejected = {
      ...answer,
      stage: "REJECTED",
      history: [
        { stage: "APPLIED", date: "2026-10-09", recruiter: null, note: null },
        { stage: "INTERVIEW", date: "2026-10-20", recruiter: "Riley Chen", note: null },
        { stage: "REJECTED", date: "2026-10-22", recruiter: "Riley Chen", note: "Thank you for your time." },
      ],
    };

    it("sends the stage it saw, the reason and the comment, then shows the rejection and no more actions", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer)).mockResolvedValueOnce(reply(200, rejected));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      const dialog = within(screen.getByRole("dialog", { name: "Reject Jordan Lee's application?" }));
      await user.selectOptions(dialog.getByLabelText("Reason"), "Another candidate was selected");
      await user.type(dialog.getByLabelText(/Comment for the applicant/), "Thank you for your time.");
      await user.click(dialog.getByRole("button", { name: "Reject application" }));

      const [url, init] = fetchMock.mock.calls[1];
      expect(url).toContain("/api/recruiter/applications/31/reject");
      expect(JSON.parse(init.body)).toEqual({
        fromStage: "INTERVIEW",
        reason: "Another candidate was selected",
        comment: "Thank you for your time.",
      });
      expect(init.headers.Authorization).toBe("Bearer t");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
      const history = within(screen.getByRole("heading", { name: "Stage history" }).closest("section")!);
      expect(history.getByText("Note: “Thank you for your time.”")).toBeInTheDocument();
      expect(history.getByText("Rejected")).toBeInTheDocument();
    });

    it("offers the five reasons of the fixed list", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);

      const options = within(screen.getByLabelText("Reason")).getAllByRole("option");
      expect(options.map((option) => option.textContent)).toEqual([
        "Choose a reason",
        "Does not meet the requirements",
        "Another candidate was selected",
        "Interview outcome",
        "Position no longer available",
        "Other",
      ]);
    });

    it("asks for a reason first and sends nothing until one is chosen", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject application" }));

      expect(within(screen.getByRole("dialog")).getByText("Choose a reason.")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("sends no comment when none is typed, and Cancel closes the dialog without rejecting", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer)).mockResolvedValueOnce(reply(200, rejected));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      await user.selectOptions(screen.getByLabelText("Reason"), "Other");
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject application" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(JSON.parse(fetchMock.mock.calls[1][1].body).comment).toBeNull();
    });

    it("warns that rejecting at the Offer stage rescinds the offer, and only there", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, { ...answer, stage: "OFFER" }));
      const user = userEvent.setup();
      const { unmount } = render(<RecruiterApplicationReview token="t" applicationId={31} />);
      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      expect(within(screen.getByRole("dialog")).getByText(/rescinds the offer/)).toBeInTheDocument();
      unmount();

      fetchMock.mockResolvedValueOnce(reply(200, answer));
      render(<RecruiterApplicationReview token="t" applicationId={31} />);
      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      expect(within(screen.getByRole("dialog")).queryByText(/rescinds the offer/)).not.toBeInTheDocument();
    });

    it("explains a refusal because the application has moved since, and shows where it is now", async () => {
      fetchMock
        .mockResolvedValueOnce(reply(200, answer))
        .mockResolvedValueOnce(
          reply(409, { currentStage: "OFFER", message: "This application is no longer at the Interview stage. It is at Offer." }),
        )
        .mockResolvedValueOnce(reply(200, { ...answer, stage: "OFFER" }));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Reject" }))[0]);
      await user.selectOptions(screen.getByLabelText("Reason"), "Other");
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Reject application" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("It is at Offer.");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByText("Offer", { selector: "span" })).toBeInTheDocument();
    });

    it("offers no Reject for an application that is no longer active", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, rejected));

      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await screen.findByRole("heading", { name: "Jordan Lee" });
      expect(screen.queryByRole("button", { name: "Reject" })).not.toBeInTheDocument();
    });
  });

  describe("moving to the next stage", () => {
    const applied = { ...answer, stage: "APPLIED", history: [{ stage: "APPLIED", date: "2026-10-09", recruiter: null, note: null }] };
    const moved = {
      ...answer,
      stage: "SCREENING",
      history: [
        ...applied.history,
        { stage: "SCREENING", date: "2026-10-14", recruiter: "Riley Chen", note: "Strong SQL test." },
      ],
    };

    it("offers the next stage only: Screening from Applied, Interview from Screening", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, applied));
      const { unmount } = render(<RecruiterApplicationReview token="t" applicationId={31} />);
      expect((await screen.findAllByRole("button", { name: "Move to Screening" })).length).toBeGreaterThan(0);
      expect(screen.queryByRole("button", { name: "Move to Interview" })).not.toBeInTheDocument();
      unmount();

      fetchMock.mockResolvedValueOnce(reply(200, moved));
      render(<RecruiterApplicationReview token="t" applicationId={31} />);
      expect((await screen.findAllByRole("button", { name: "Move to Interview" })).length).toBeGreaterThan(0);
    });

    it("sends the stage it saw and the note, then shows the new stage with the recruiter and note", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, applied)).mockResolvedValueOnce(reply(200, moved));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Move to Screening" }))[0]);
      const dialog = within(screen.getByRole("dialog", { name: "Move Jordan Lee to Screening?" }));
      await user.type(dialog.getByLabelText(/Internal note/), "Strong SQL test.");
      await user.click(dialog.getByRole("button", { name: "Move to Screening" }));

      const [url, init] = fetchMock.mock.calls[1];
      expect(url).toContain("/api/recruiter/applications/31/advance");
      expect(JSON.parse(init.body)).toEqual({ fromStage: "APPLIED", note: "Strong SQL test." });
      expect(init.headers.Authorization).toBe("Bearer t");
      const history = within((await screen.findByRole("heading", { name: "Stage history" })).closest("section")!);
      await waitFor(() => expect(history.getByText(/Riley Chen/)).toBeInTheDocument());
      expect(history.getByText("Note: “Strong SQL test.”")).toBeInTheDocument();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("sends no note when none is typed, and Cancel closes the dialog without moving", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, applied)).mockResolvedValueOnce(reply(200, moved));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Move to Screening" }))[0]);
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);

      await user.click((await screen.findAllByRole("button", { name: "Move to Screening" }))[0]);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Move to Screening" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(JSON.parse(fetchMock.mock.calls[1][1].body).note).toBeNull();
    });

    it("explains a refusal because the application has moved since, and shows where it is now", async () => {
      fetchMock
        .mockResolvedValueOnce(reply(200, applied))
        .mockResolvedValueOnce(
          reply(409, { currentStage: "SCREENING", message: "This application is no longer at the Applied stage. It is at Screening." }),
        )
        .mockResolvedValueOnce(reply(200, moved));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Move to Screening" }))[0]);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Move to Screening" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("It is at Screening.");
      expect((await screen.findAllByRole("button", { name: "Move to Interview" })).length).toBeGreaterThan(0);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    it("asks to log in again when the session ended during the move", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, applied)).mockResolvedValueOnce(new Response(null, { status: 401 }));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Move to Screening" }))[0]);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Move to Screening" }));

      expect(await screen.findByRole("heading", { name: "Your session has ended" })).toBeInTheDocument();
    });
  });

  it("says when a detail was not given", async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, { ...answer, profile: { ...answer.profile, phone: null, location: null, headline: null } }),
    );

    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    await screen.findByRole("heading", { name: "Profile" });
    expect(screen.getAllByText("Not given")).toHaveLength(3);
  });

  it("downloads the resume copy with the session token", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    fetchMock.mockResolvedValueOnce(new Response(new Uint8Array([1, 2, 3]), { status: 200 }));
    const createObjectURL = vi.fn(() => "blob:resume");
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    fireEvent.click(await screen.findByRole("button", { name: "Download jordan-lee.pdf" }));

    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(fetchMock.mock.calls[1][0]).toMatch(/\/api\/recruiter\/applications\/31\/resume$/);
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer t");
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:resume");
    click.mockRestore();
  });

  it("says so when the resume could not be downloaded", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    fireEvent.click(await screen.findByRole("button", { name: "Download jordan-lee.pdf" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The resume could not be downloaded");
  });

  it("offers no download for a copy that has no file", async () => {
    fetchMock.mockResolvedValueOnce(
      reply(200, { ...answer, resume: { ...answer.resume, downloadable: false } }),
    );

    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    expect(await screen.findByText("The file of this copy was not kept.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Download/ })).not.toBeInTheDocument();
  });

  it("answers an application that is not found, or is another organization's, with the same words", async () => {
    fetchMock.mockResolvedValueOnce(new Response("Application 9 not found", { status: 404 }));

    render(<RecruiterApplicationReview token="t" applicationId={9} />);

    expect(await screen.findByText("There is no application at this address.")).toBeInTheDocument();
  });

  it("says the application could not be loaded and still leads back to the postings", async () => {
    fetchMock.mockResolvedValueOnce(reply(500, {}));

    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("The application could not be loaded");
    expect(screen.getByRole("link", { name: /Postings/ })).toHaveAttribute("href", "/recruiter/postings");
  });

  it("asks to log in again when the session has ended", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 403 }));

    render(<RecruiterApplicationReview token="t" applicationId={31} />);

    expect(await screen.findByText("Your session has ended")).toBeInTheDocument();
  });
});
