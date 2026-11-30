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
  interviews: [] as unknown[],
};

const roundOne = {
  interviewId: 5,
  roundNumber: 1,
  scheduledTime: "2026-12-03T10:00:00",
  format: "Video call",
  location: "meet.example.com/jl",
  interviewers: "Sam Ortiz, Dr. Lena Hart",
  outcome: null,
  notes: null,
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
    expect(screen.queryByRole("button", { name: /Move|offer/i })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Reject" }).length).toBeGreaterThan(0);
  });

  describe("interviews", () => {
    it("shows each recorded round with when, format, where, who and that no outcome is recorded yet", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, { ...answer, interviews: [roundOne] }));

      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      const round = within((await screen.findByRole("heading", { name: "Interview, round 1" })).closest("section")!);
      expect(round.getByText("Thu, Dec 3, 10:00")).toBeInTheDocument();
      expect(round.getByText("Video call")).toBeInTheDocument();
      expect(round.getByText("meet.example.com/jl")).toBeInTheDocument();
      expect(round.getByText("Sam Ortiz, Dr. Lena Hart")).toBeInTheDocument();
      expect(round.getByText("Not recorded yet")).toBeInTheDocument();
    });
  });

  describe("recording an interview", () => {
    it("asks for the date, format, place and interviewers, sends them and shows the new round", async () => {
      fetchMock
        .mockResolvedValueOnce(reply(200, answer))
        .mockResolvedValueOnce(reply(200, { ...answer, interviews: [roundOne] }));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Record interview" }))[0]);
      const dialog = within(screen.getByRole("dialog", { name: "Record interview, round 1" }));
      fireEvent.change(dialog.getByLabelText("Date and time"), { target: { value: "2026-12-03T10:00" } });
      await user.type(dialog.getByLabelText("Format"), "Video call");
      await user.type(dialog.getByLabelText("Location or meeting link"), "meet.example.com/jl");
      await user.type(dialog.getByLabelText(/Interviewers/), "Sam Ortiz, Dr. Lena Hart");
      await user.click(dialog.getByRole("button", { name: "Record interview" }));

      const [url, init] = fetchMock.mock.calls[1];
      expect(url).toContain("/api/recruiter/applications/31/interviews");
      expect(init.method).toBe("POST");
      expect(JSON.parse(init.body)).toEqual({
        scheduledTime: "2026-12-03T10:00",
        format: "Video call",
        location: "meet.example.com/jl",
        interviewers: "Sam Ortiz, Dr. Lena Hart",
      });
      expect(init.headers.Authorization).toBe("Bearer t");
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("heading", { name: "Interview, round 1" })).toBeInTheDocument();
    });
  });

  describe("interview buttons and refusals", () => {
    const roundTwo = { ...roundOne, interviewId: 6, roundNumber: 2 };
    const passed = { ...roundOne, outcome: "PASSED", notes: "Strong SQL test." };

    it("asks for the date, format and place first and sends nothing until they are given", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Record interview" }))[0]);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Record interview" }));

      const dialog = within(screen.getByRole("dialog"));
      expect(dialog.getByText("Give the date and time.")).toBeInTheDocument();
      expect(dialog.getByText("Give the format.")).toBeInTheDocument();
      expect(dialog.getByText("Give the location or meeting link.")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("closes the dialog on Cancel without recording anything", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Record interview" }))[0]);
      await user.click(screen.getByRole("button", { name: "Cancel" }));

      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("offers no new interview once there are two rounds, and no outcome while none is waiting", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, { ...answer, interviews: [passed, { ...roundTwo, outcome: "NO_SHOW" }] }));

      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await screen.findByRole("heading", { name: "Jordan Lee" });
      expect(screen.queryByRole("button", { name: "Record interview" })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Record outcome" })).not.toBeInTheDocument();
    });

    it("offers neither before the Interview stage", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, { ...answer, stage: "SCREENING" }));

      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await screen.findByRole("heading", { name: "Jordan Lee" });
      expect(screen.queryByRole("button", { name: /Record/ })).not.toBeInTheDocument();
    });

    it("offers an outcome only once a round has been recorded", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, answer));
      const { unmount } = render(<RecruiterApplicationReview token="t" applicationId={31} />);
      await screen.findByRole("heading", { name: "Jordan Lee" });
      expect(screen.queryByRole("button", { name: "Record outcome" })).not.toBeInTheDocument();
      unmount();

      fetchMock.mockResolvedValueOnce(reply(200, { ...answer, interviews: [roundOne] }));
      render(<RecruiterApplicationReview token="t" applicationId={31} />);
      expect((await screen.findAllByRole("button", { name: "Record outcome" })).length).toBeGreaterThan(0);
    });

    it("records the outcome of the first round without one, and shows it with the notes", async () => {
      fetchMock
        .mockResolvedValueOnce(reply(200, { ...answer, interviews: [roundOne] }))
        .mockResolvedValueOnce(reply(200, { ...answer, interviews: [passed] }));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Record outcome" }))[0]);
      const dialog = within(screen.getByRole("dialog", { name: "Record the outcome of round 1" }));
      expect(within(dialog.getByLabelText("Outcome")).getAllByRole("option").map((o) => o.textContent)).toEqual([
        "Choose an outcome",
        "Passed",
        "Not passed",
        "No-show",
      ]);
      await user.selectOptions(dialog.getByLabelText("Outcome"), "Passed");
      await user.type(dialog.getByLabelText(/Notes/), "Strong SQL test.");
      await user.click(dialog.getByRole("button", { name: "Record outcome" }));

      const [url, init] = fetchMock.mock.calls[1];
      expect(url).toContain("/api/recruiter/applications/31/interviews/5/outcome");
      expect(init.method).toBe("PUT");
      expect(JSON.parse(init.body)).toEqual({ outcome: "PASSED", notes: "Strong SQL test." });
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const round = within(screen.getByRole("heading", { name: "Interview, round 1" }).closest("section")!);
      expect(round.getByText("Passed")).toBeInTheDocument();
      expect(round.getByText("Strong SQL test.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Record outcome" })).not.toBeInTheDocument();
    });

    it("asks for an outcome before sending", async () => {
      fetchMock.mockResolvedValueOnce(reply(200, { ...answer, interviews: [roundOne] }));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Record outcome" }))[0]);
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Record outcome" }));

      expect(within(screen.getByRole("dialog")).getByText("Choose an outcome.")).toBeInTheDocument();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("explains a refusal because the application has moved on, and shows where it is now", async () => {
      fetchMock
        .mockResolvedValueOnce(reply(200, answer))
        .mockResolvedValueOnce(
          reply(409, { currentStage: "OFFER", message: "This application is at the Offer stage. Interviews are recorded at the Interview stage." }),
        )
        .mockResolvedValueOnce(reply(200, { ...answer, stage: "OFFER" }));
      const user = userEvent.setup();
      render(<RecruiterApplicationReview token="t" applicationId={31} />);

      await user.click((await screen.findAllByRole("button", { name: "Record interview" }))[0]);
      const dialog = within(screen.getByRole("dialog"));
      fireEvent.change(dialog.getByLabelText("Date and time"), { target: { value: "2026-12-03T10:00" } });
      await user.type(dialog.getByLabelText("Format"), "Video call");
      await user.type(dialog.getByLabelText("Location or meeting link"), "meet.example.com/jl");
      await user.click(dialog.getByRole("button", { name: "Record interview" }));

      expect(await screen.findByRole("alert")).toHaveTextContent("Interviews are recorded at the Interview stage.");
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByText("Offer", { selector: "span" })).toBeInTheDocument();
    });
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

  it("links to the offer screen at Interview as Extend offer and at Offer as Revise offer", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, answer));
    const { unmount } = render(<RecruiterApplicationReview token="t" applicationId={31} />);
    const make = (await screen.findAllByRole("link", { name: "Extend offer" }))[0];
    expect(make).toHaveAttribute("href", "/recruiter/applications/31/offer");
    unmount();

    fetchMock.mockResolvedValueOnce(reply(200, { ...answer, stage: "OFFER" }));
    render(<RecruiterApplicationReview token="t" applicationId={31} />);
    expect((await screen.findAllByRole("link", { name: "Revise offer" }))[0]).toHaveAttribute(
      "href",
      "/recruiter/applications/31/offer",
    );
  });

  it("offers no offer link before the Interview stage", async () => {
    fetchMock.mockResolvedValueOnce(reply(200, { ...answer, stage: "SCREENING" }));
    render(<RecruiterApplicationReview token="t" applicationId={31} />);
    await screen.findByRole("heading", { name: "Jordan Lee" });
    expect(screen.queryByRole("link", { name: /offer/i })).not.toBeInTheDocument();
  });
});
