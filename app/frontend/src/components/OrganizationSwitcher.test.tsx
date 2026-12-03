import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import OrganizationSwitcher, { ORGANIZATION_SWITCHED } from "./OrganizationSwitcher";

const push = vi.fn();
const refresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh }),
}));

const brazos = { organizationId: 1, name: "Brazos Health" };
const waco = { organizationId: 2, name: "Waco Analytics" };

function answerWith(...bodies: unknown[]) {
  const fetchMock = vi.fn();
  for (const body of bodies) {
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }),
    );
  }
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

// FR-UC14.11, UC-14 extension 2a
describe("OrganizationSwitcher", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    push.mockReset();
    refresh.mockReset();
  });

  it("names the organization the recruiter acts for, without a menu when there is only one", async () => {
    answerWith({ acting: brazos, organizations: [brazos] });
    render(<OrganizationSwitcher token="t" />);

    expect(await screen.findByText("Brazos Health")).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("shows nothing for a recruiter with no Active membership", async () => {
    const fetchMock = answerWith({ acting: null, organizations: [] });
    const { container } = render(<OrganizationSwitcher token="t" />);

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it("lists the organizations and marks the current one", async () => {
    answerWith({ acting: brazos, organizations: [brazos, waco] });
    render(<OrganizationSwitcher token="t" />);

    fireEvent.click(await screen.findByRole("button", { name: /Acting for Brazos Health/ }));

    expect(screen.getByRole("menuitemradio", { name: "Brazos Health" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("menuitemradio", { name: "Waco Analytics" })).toHaveAttribute("aria-checked", "false");
  });

  it("switches, then returns to the postings so no page of the other organization stays open", async () => {
    const fetchMock = answerWith(
      { acting: brazos, organizations: [brazos, waco] },
      { acting: waco, organizations: [brazos, waco] },
    );
    const switched = vi.fn();
    window.addEventListener(ORGANIZATION_SWITCHED, switched);
    render(<OrganizationSwitcher token="t" />);

    fireEvent.click(await screen.findByRole("button", { name: /Acting for Brazos Health/ }));
    fireEvent.click(screen.getByRole("menuitemradio", { name: "Waco Analytics" }));

    expect(await screen.findByRole("button", { name: /Acting for Waco Analytics/ })).toBeInTheDocument();
    // The postings page may already be open, and then push() keeps its list as it was
    expect(switched).toHaveBeenCalledTimes(1);
    window.removeEventListener(ORGANIZATION_SWITCHED, switched);
    const [url, init] = fetchMock.mock.calls[1];
    expect(String(url)).toMatch(/\/api\/recruiter\/acting-organization$/);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body)).toEqual({ organizationId: 2 });
    expect(push).toHaveBeenCalledWith("/recruiter/postings");
    expect(refresh).toHaveBeenCalled();
  });

  it("closes on Escape", async () => {
    answerWith({ acting: brazos, organizations: [brazos, waco] });
    render(<OrganizationSwitcher token="t" />);

    fireEvent.click(await screen.findByRole("button", { name: /Acting for Brazos Health/ }));
    fireEvent.keyDown(document, { key: "Escape" });

    expect(screen.queryByRole("menuitemradio")).not.toBeInTheDocument();
  });
});
