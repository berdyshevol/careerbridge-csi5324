import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RecruiterOfferForm from "./RecruiterOfferForm";

const review = {
  applicationId: 31,
  postingId: 7,
  postingTitle: "Data Analyst",
  applicantName: "Jordan Lee",
  stage: "INTERVIEW",
  resume: { fileName: "jl.pdf", fileType: "application/pdf", fileSize: 2048, downloadable: true },
  profile: { email: "jl@example.com", phone: null, location: null, headline: null },
  history: [],
  interviews: [],
};

const extendForm = {
  applicationId: 31,
  mode: "EXTEND",
  jobTitle: "Data Analyst",
  organizationName: "Brazos Health",
  openings: 2,
  acceptedOffers: 0,
  outstandingOffers: 1,
  warnings: [] as string[],
  currentTerms: null as unknown,
  defaultResponseDeadline: "2026-12-06",
};

const reviseForm = {
  ...extendForm,
  mode: "REVISE",
  currentTerms: {
    startDate: "2027-01-11",
    compensation: { amount: 95000, currency: "USD", period: "YEARLY" },
    compensationText: "95000 USD / year",
    otherTerms: "Hybrid",
    responseDeadline: "2026-12-10",
    revision: 3,
  },
};

// What POST and PUT answer: the review wrapped with the written offer
function written(stage: string) {
  return {
    application: { ...review, stage },
    offer: { offerId: 9, status: "EXTENDED", dateExtended: "2026-11-29", terms: reviseForm.currentTerms },
  };
}

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

function plain(status: number, text: string) {
  return new Response(text, { status, headers: { "Content-Type": "text/plain" } });
}

describe("RecruiterOfferForm", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    fetchMock.mockReset();
    vi.unstubAllGlobals();
  });

  // The screen loads the offer form and the application (for the applicant's name) side by side
  function load(form: unknown) {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith("/offer") && (!init?.method || init.method === "GET")) {
        return Promise.resolve(reply(200, form));
      }
      return Promise.resolve(reply(200, review));
    });
  }

  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(await screen.findByLabelText("Start date"), "2027-01-11");
    await user.type(screen.getByLabelText("Amount"), "95000");
    await user.type(screen.getByLabelText("Other terms"), "Hybrid");
  }

  function sends() {
    return fetchMock.mock.calls.filter(([, init]) => init?.method === "POST" || init?.method === "PUT");
  }

  it("fills the deadline with the server's default and shows the preview as the applicant will see it", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    expect(await screen.findByRole("heading", { name: "Offer for Jordan Lee" })).toBeInTheDocument();
    expect(screen.getByLabelText("Respond by")).toHaveValue("2026-12-06");
    await fill(user);
    const preview = within(screen.getByRole("region", { name: "Offer preview" }));
    expect(preview.getByText("Brazos Health offers you the Data Analyst position")).toBeInTheDocument();
    expect(preview.getByText("95,000 USD per year")).toBeInTheDocument();
    expect(preview.getByText("Jan 11, 2027")).toBeInTheDocument();
    expect(preview.getByText("Hybrid")).toBeInTheDocument();
    expect(screen.getByText("What Jordan Lee will see")).toBeInTheDocument();
  });

  it("holds the form behind warnings 2a and 2b until the recruiter continues", async () => {
    load({ ...extendForm, warnings: ["NO_PASSED_INTERVIEW", "POSTING_WOULD_FILL"] });
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    expect(await screen.findByText(/No interview with the outcome Passed/)).toBeInTheDocument();
    expect(screen.getByText(/This offer would bring accepted plus outstanding offers up to the openings/)).toBeInTheDocument();
    expect(screen.queryByLabelText("Start date")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Cancel" })).toHaveAttribute("href", "/recruiter/applications/31");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(screen.getByLabelText("Start date")).toBeInTheDocument();
  });

  it("asks for the missing fields without calling the backend", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    await user.click(await screen.findByRole("button", { name: "Send offer" }));

    expect(screen.getByText("Enter the start date.")).toBeInTheDocument();
    expect(screen.getByText(/Enter the amount/)).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sends()).toHaveLength(0);
  });

  it("changes nothing when the confirm step is cancelled", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);
    await fill(user);

    await user.click(screen.getByRole("button", { name: "Send offer" }));
    const dialog = within(screen.getByRole("dialog"));
    await user.click(dialog.getByRole("button", { name: "Cancel" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sends()).toHaveLength(0);
  });

  it("sends the terms once confirmed and says the offer was sent", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);
    await fill(user);
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      Promise.resolve(reply(200, init?.method === "POST" ? written("OFFER") : review)),
    );

    await user.click(screen.getByRole("button", { name: "Send offer" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send offer" }));

    expect(await screen.findByText("Offer sent to Jordan Lee.")).toBeInTheDocument();
    const [url, init] = sends()[0];
    expect(url).toContain("/api/recruiter/applications/31/offer");
    expect(JSON.parse(init.body)).toEqual({
      startDate: "2027-01-11",
      compensation: { amount: 95000, currency: "USD", period: "YEARLY" },
      otherTerms: "Hybrid",
      responseDeadline: "2026-12-06",
    });
  });

  it("shows the reason of a 400 and keeps the form", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);
    await fill(user);
    fetchMock.mockResolvedValueOnce(plain(400, "The start date must be after the response deadline."));

    await user.click(screen.getByRole("button", { name: "Send offer" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send offer" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The start date must be after the response deadline.");
    expect(screen.getByLabelText("Start date")).toHaveValue("2027-01-11");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows a 409 refusal with the stage the application is at now", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);
    await fill(user);
    fetchMock.mockResolvedValueOnce(
      reply(409, { code: "STALE", currentStage: "WITHDRAWN", message: "Jordan Lee withdrew the application." }),
    );

    await user.click(screen.getByRole("button", { name: "Send offer" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send offer" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Jordan Lee withdrew the application.");
    expect(alert).toHaveTextContent("Current status: Withdrawn");
  });

  it("shows an unexpected failure instead of leaving the screen silent", async () => {
    load(extendForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);
    await fill(user);
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));

    await user.click(screen.getByRole("button", { name: "Send offer" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send offer" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The offer could not be sent");
  });

  it("prefills a revision from the current terms and sends the expected revision with PUT", async () => {
    load(reviseForm);
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    expect(await screen.findByRole("heading", { name: "Revise offer for Jordan Lee" })).toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).toHaveValue("2027-01-11");
    expect(screen.getByLabelText("Respond by")).toHaveValue("2026-12-10");
    expect(screen.getByLabelText("Amount")).toHaveValue(95000);
    expect(screen.getByLabelText("Other terms")).toHaveValue("Hybrid");
    fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
      Promise.resolve(reply(200, init?.method === "PUT" ? written("OFFER") : review)),
    );

    await user.click(screen.getByRole("button", { name: "Revise offer" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Send revised offer" }));

    expect(await screen.findByText("Offer to Jordan Lee revised.")).toBeInTheDocument();
    const [, init] = sends()[0];
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body).expectedRevision).toBe(3);
  });

  it("asks for the pay again when the current offer holds it only as text", async () => {
    load({
      ...reviseForm,
      currentTerms: { ...reviseForm.currentTerms, compensation: null, compensationText: "by agreement" },
    });
    const user = userEvent.setup();
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    expect(await screen.findByRole("heading", { name: "Revise offer for Jordan Lee" })).toBeInTheDocument();
    expect(screen.getByLabelText("Amount")).toHaveValue(null);
    expect(screen.getByText(/saved as "by agreement"\. Enter it again/)).toBeInTheDocument();
    expect(screen.getByLabelText("Start date")).toHaveValue("2027-01-11");

    await user.click(screen.getByRole("button", { name: "Revise offer" }));
    expect(screen.getByText(/Enter the amount/)).toBeInTheDocument();
    expect(sends()).toHaveLength(0);
  });

  it("shows the refusal when the application cannot take an offer (extension 1a)", async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.endsWith("/offer")
          ? reply(409, { code: "NOT_AT_INTERVIEW", currentStage: "SCREENING", message: "Offers can be made only at the Interview stage." })
          : reply(200, review),
      ),
    );
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    expect(await screen.findByRole("alert")).toHaveTextContent("Offers can be made only at the Interview stage.");
    expect(screen.queryByLabelText("Start date")).not.toBeInTheDocument();
  });

  it("says there is no application when the backend answers 404", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 404 }));
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    expect(await screen.findByText("There is no application at this address.")).toBeInTheDocument();
  });

  it("shows a load failure", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 500 }));
    render(<RecruiterOfferForm token="t" applicationId={31} />);

    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("could not be loaded"));
  });
});
