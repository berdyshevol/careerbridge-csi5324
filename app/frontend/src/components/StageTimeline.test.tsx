import { render, screen } from "@testing-library/react";
import StageTimeline from "./StageTimeline";

describe("StageTimeline", () => {
  it("renders every stage entry and interview details under the Interview stage", () => {
    render(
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
      />,
    );

    expect(screen.getByText("Applied")).toBeInTheDocument();
    expect(screen.getByText("Oct 1, 2026")).toBeInTheDocument();
    expect(screen.getByText("Screening")).toBeInTheDocument();
    expect(screen.getByText("Interview")).toBeInTheDocument();
    expect(screen.getByText(/On-site, 1200 Austin Ave, Waco/)).toBeInTheDocument();
  });

  it("shows who moved the application and the internal note, when the entry has them", () => {
    render(
      <StageTimeline
        entries={[
          { status: "Applied", date: "2026-10-01" },
          { status: "Screening", date: "2026-10-08", recruiter: "Riley Chen", note: "Strong SQL test." },
        ]}
      />,
    );

    expect(screen.getByText("Oct 8, 2026 · Riley Chen")).toBeInTheDocument();
    expect(screen.getByText("Note: “Strong SQL test.”")).toBeInTheDocument();
    expect(screen.getByText("Oct 1, 2026")).toBeInTheDocument();
  });

  // NFR-UC14.4: the time of a change, in the zone of whoever reads it
  describe("the time of a change", () => {
    const zone = process.env.TZ;

    afterEach(() => {
      if (zone === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = zone;
      }
    });

    it("shows the date and the time in the reader's own zone", () => {
      process.env.TZ = "America/Chicago";
      render(<StageTimeline entries={[{ status: "Screening", date: "2026-10-09", changedAt: "2026-10-09T02:30:00Z" }]} />);

      // Still the evening of October 8 in Waco, though the backend stored October 9 UTC
      expect(screen.getByText("October 8, 2026, 21:30")).toBeInTheDocument();
    });

    it("shows the same change at another hour to a reader elsewhere", () => {
      process.env.TZ = "Asia/Tokyo";
      render(<StageTimeline entries={[{ status: "Screening", date: "2026-10-09", changedAt: "2026-10-09T02:30:00Z" }]} />);

      expect(screen.getByText("October 9, 2026, 11:30")).toBeInTheDocument();
    });

    it("keeps the recruiter after the time", () => {
      process.env.TZ = "UTC";
      render(
        <StageTimeline
          entries={[{ status: "Screening", date: "2026-10-08", changedAt: "2026-10-08T14:05:00Z", recruiter: "Riley Chen" }]}
        />,
      );

      expect(screen.getByText("October 8, 2026, 14:05 · Riley Chen")).toBeInTheDocument();
    });

    it("shows only the date of an entry made before the time was kept", () => {
      process.env.TZ = "America/Chicago";
      render(<StageTimeline entries={[{ status: "Applied", date: "2026-10-01", changedAt: null }]} />);

      expect(screen.getByText("Oct 1, 2026")).toBeInTheDocument();
    });
  });
});
