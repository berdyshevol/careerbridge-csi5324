import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { askApplicantAssistant, SessionEnded } from "@/lib/api";
import ApplicantAssistant from "./ApplicantAssistant";

const endSession = vi.fn();
vi.mock("@/lib/useEndSession", () => ({
  useEndSession: () => endSession,
}));
vi.mock("@/lib/api", async (importActual) => ({
  ...(await importActual<typeof import("@/lib/api")>()),
  askApplicantAssistant: vi.fn(),
}));

describe("ApplicantAssistant", () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(() => {
    vi.mocked(askApplicantAssistant).mockReset();
    endSession.mockReset();
  });

  it("opens, answers a quick prompt with navigation links, and closes on Escape", async () => {
    vi.mocked(askApplicantAssistant).mockResolvedValue({
      reply: "You are using 3 of 5 active application slots.",
      mode: "gemini",
      links: [{ label: "View applications", href: "/applications" }],
    });
    const user = userEvent.setup();
    render(<ApplicantAssistant token="t" />);

    await user.click(screen.getByRole("button", { name: "Help assistant" }));
    expect(screen.getByRole("dialog", { name: "Applicant help assistant" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Summarize my applications" }));

    expect(askApplicantAssistant).toHaveBeenCalledWith("t", "Summarize my applications", []);
    expect(screen.getByText("You are using 3 of 5 active application slots.")).toBeInTheDocument();
    expect(screen.getByText("Gemini AI")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View applications" })).toHaveAttribute("href", "/applications");

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("sends custom questions and handles expired sessions cleanly", async () => {
    vi.mocked(askApplicantAssistant).mockRejectedValue(new SessionEnded());
    const user = userEvent.setup();
    render(<ApplicantAssistant token="t" />);

    await user.click(screen.getByRole("button", { name: "Help assistant" }));
    await user.type(screen.getByLabelText("Ask the applicant assistant"), "Can I edit my application?");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(endSession).toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/session has ended/i);
  });
});

