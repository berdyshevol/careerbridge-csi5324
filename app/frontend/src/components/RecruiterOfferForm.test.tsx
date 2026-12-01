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

  describe("offer letter", () => {
    const withLetter = {
      ...reviseForm,
      currentTerms: { ...reviseForm.currentTerms, letter: { fileName: "Offer.pdf", fileSize: 2048 } },
    };

    function pdf(name = "Terms.pdf", bytes = 3000) {
      return new File([new Uint8Array(bytes)], name, { type: "application/pdf" });
    }

    // The written form of a multipart send: what the backend's parts are called (RecruiterOfferController)
    async function parts() {
      const body = sends()[0][1].body as FormData;
      return { body, terms: JSON.parse(await (body.get("terms") as Blob).text()) };
    }

    async function confirm(user: ReturnType<typeof userEvent.setup>, open: string, send: string) {
      await user.click(screen.getByRole("button", { name: open }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: send }));
    }

    it("sends a chosen PDF as the letter part next to the terms and previews it", async () => {
      load(extendForm);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await fill(user);
      await user.upload(screen.getByLabelText("Choose a file"), pdf());
      const preview = within(screen.getByRole("region", { name: "Offer preview" }));
      expect(preview.getByText("Terms.pdf (3 KB)")).toBeInTheDocument();
      fetchMock.mockImplementation(() => Promise.resolve(reply(200, written("OFFER"))));

      await confirm(user, "Send offer", "Send offer");

      expect(await screen.findByText("Offer sent to Jordan Lee.")).toBeInTheDocument();
      const { body, terms } = await parts();
      expect(sends()[0][1].method).toBe("POST");
      expect(sends()[0][1].headers).not.toHaveProperty("Content-Type");
      expect((body.get("letter") as File).name).toBe("Terms.pdf");
      expect(body.has("removeLetter")).toBe(false);
      expect(terms.startDate).toBe("2027-01-11");
    });

    it("sends plain JSON, with no letter, when no file is chosen", async () => {
      load(extendForm);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await fill(user);
      fetchMock.mockImplementation(() => Promise.resolve(reply(200, written("OFFER"))));

      await confirm(user, "Send offer", "Send offer");

      await screen.findByText("Offer sent to Jordan Lee.");
      expect(typeof sends()[0][1].body).toBe("string");
    });

    it("shows None in the preview while there is no letter", async () => {
      load(extendForm);
      render(<RecruiterOfferForm token="t" applicationId={31} />);

      const preview = within(await screen.findByRole("region", { name: "Offer preview" }));
      expect(preview.getByText("Offer letter")).toBeInTheDocument();
      expect(preview.getAllByText("None")).toHaveLength(2);
    });

    it("refuses a file that is not a PDF next to the field and keeps the form without a letter", async () => {
      load(extendForm);
      const user = userEvent.setup({ applyAccept: false });
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await fill(user);

      await user.upload(screen.getByLabelText("Choose a file"), new File(["x"], "Terms.docx"));

      expect(screen.getByText("The offer letter is not a PDF. Choose a PDF file of at most 5 MB.")).toBeInTheDocument();
      expect(screen.getByLabelText("Choose a file")).toBeInvalid();
      expect(screen.queryByText("Terms.docx", { exact: false })).not.toBeInTheDocument();
    });

    it("refuses a file over 5 MB and an empty one", async () => {
      load(extendForm);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await screen.findByLabelText("Start date");

      await user.upload(screen.getByLabelText("Choose a file"), pdf("Big.pdf", 5 * 1024 * 1024 + 1));
      expect(screen.getByText("The offer letter is larger than 5 MB. Choose a PDF file of at most 5 MB.")).toBeInTheDocument();

      await user.upload(screen.getByLabelText("Choose a file"), pdf("Empty.pdf", 0));
      expect(screen.getByText("The offer letter is empty. Choose a PDF file of at most 5 MB.")).toBeInTheDocument();
    });

    it("drops a chosen file on request, and a good choice clears an earlier refusal", async () => {
      load(extendForm);
      const user = userEvent.setup({ applyAccept: false });
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await screen.findByLabelText("Start date");
      await user.upload(screen.getByLabelText("Choose a file"), new File(["x"], "Terms.docx"));

      await user.upload(screen.getByLabelText("Choose a file"), pdf());
      expect(screen.queryByText(/is not a PDF/)).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Remove Terms.pdf" }));

      expect(screen.queryByText("Terms.pdf", { exact: false })).not.toBeInTheDocument();
    });

    it("shows the current letter of a revision, keeps it untouched and sends no letter", async () => {
      load(withLetter);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);

      expect(await screen.findByText("Offer.pdf (2 KB)", { selector: "[data-letter='current']" })).toBeInTheDocument();
      expect(within(screen.getByRole("region", { name: "Offer preview" })).getByText("Offer.pdf (2 KB)")).toBeInTheDocument();
      fetchMock.mockImplementation((_url: string, init?: RequestInit) =>
        Promise.resolve(reply(200, init?.method === "PUT" ? written("OFFER") : review)),
      );

      await confirm(user, "Revise offer", "Send revised offer");

      await screen.findByText("Offer to Jordan Lee revised.");
      expect(typeof sends()[0][1].body).toBe("string");
      expect(sends()[0][1].body).not.toContain("removeLetter");
    });

    it("replaces the current letter with a new file and never also asks to remove it", async () => {
      load(withLetter);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await screen.findByLabelText("Start date");
      await user.click(screen.getByRole("button", { name: "Remove Offer.pdf" }));
      await user.upload(screen.getByLabelText("Choose a file"), pdf("New.pdf"));
      fetchMock.mockImplementation(() => Promise.resolve(reply(200, written("OFFER"))));

      await confirm(user, "Revise offer", "Send revised offer");

      await screen.findByText("Offer to Jordan Lee revised.");
      const { body, terms } = await parts();
      expect(sends()[0][1].method).toBe("PUT");
      expect((body.get("letter") as File).name).toBe("New.pdf");
      expect(body.has("removeLetter")).toBe(false);
      expect(terms.expectedRevision).toBe(3);
    });

    it("falls back to keeping the current letter when a file chosen after a removal is dropped", async () => {
      load(withLetter);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await screen.findByLabelText("Start date");
      await user.click(screen.getByRole("button", { name: "Remove Offer.pdf" }));
      await user.upload(screen.getByLabelText("Choose a file"), pdf("New.pdf"));

      await user.click(screen.getByRole("button", { name: "Remove New.pdf" }));

      expect(screen.getByText("Offer.pdf (2 KB)", { selector: "[data-letter='current']" })).toBeInTheDocument();
      expect(screen.queryByText(/will be removed/)).not.toBeInTheDocument();
    });

    it("removes the current letter, previews None, and can take the removal back", async () => {
      load(withLetter);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await screen.findByLabelText("Start date");

      await user.click(screen.getByRole("button", { name: "Remove Offer.pdf" }));
      expect(screen.getByText("The letter Offer.pdf will be removed when you send the revision.")).toBeInTheDocument();
      expect(within(screen.getByRole("region", { name: "Offer preview" })).queryByText("Offer.pdf (2 KB)")).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Keep Offer.pdf" }));
      expect(screen.queryByText(/will be removed/)).not.toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Remove Offer.pdf" }));
      fetchMock.mockImplementation(() => Promise.resolve(reply(200, written("OFFER"))));

      await confirm(user, "Revise offer", "Send revised offer");

      await screen.findByText("Offer to Jordan Lee revised.");
      const { body } = await parts();
      expect(body.get("removeLetter")).toBe("true");
      expect(body.has("letter")).toBe(false);
    });

    it("sends nothing when the dialog is cancelled after a letter was chosen", async () => {
      load(extendForm);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await fill(user);
      await user.upload(screen.getByLabelText("Choose a file"), pdf());

      await user.click(screen.getByRole("button", { name: "Send offer" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Cancel" }));

      expect(sends()).toHaveLength(0);
      expect(screen.getByText("Terms.pdf (3 KB)", { selector: "[data-letter='chosen']" })).toBeInTheDocument();
    });

    it("shows the backend's refusal of the letter next to the field", async () => {
      load(extendForm);
      const user = userEvent.setup();
      render(<RecruiterOfferForm token="t" applicationId={31} />);
      await fill(user);
      await user.upload(screen.getByLabelText("Choose a file"), pdf());
      fetchMock.mockResolvedValueOnce(plain(400, "The offer letter is not a PDF. Choose a PDF file of at most 5 MB."));

      await confirm(user, "Send offer", "Send offer");

      expect(await screen.findByText("The offer letter is not a PDF. Choose a PDF file of at most 5 MB.")).toBeInTheDocument();
      expect(screen.getByLabelText("Choose a file")).toBeInvalid();
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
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
