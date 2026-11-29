"use client";

import { useEffect, useRef, useState } from "react";
import type { NewInterview } from "@/lib/api";
import FormField from "./FormField";

// UC-14 extension 5c: an interview already arranged with the applicant. The applicant is sent the date, time,
// format and location, not the interviewers (A12).
export default function RecordInterviewDialog({
  roundNumber,
  busy,
  onCancel,
  onConfirm,
}: {
  roundNumber: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (interview: NewInterview) => void;
}) {
  const [scheduledTime, setScheduledTime] = useState("");
  const [format, setFormat] = useState("");
  const [location, setLocation] = useState("");
  const [interviewers, setInterviewers] = useState("");
  const [missing, setMissing] = useState<Record<string, string>>({});
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-labelledby="interview-dialog-title"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) {
          onCancel();
        }
      }}
      className="max-w-md rounded-2xl border border-base-300 bg-base-100 p-5 shadow-md outline-none"
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          const problems: Record<string, string> = {};
          if (!scheduledTime) problems.scheduledTime = "Give the date and time.";
          if (!format.trim()) problems.format = "Give the format.";
          if (!location.trim()) problems.location = "Give the location or meeting link.";
          setMissing(problems);
          if (Object.keys(problems).length === 0) {
            onConfirm({ scheduledTime, format, location, interviewers });
          }
        }}
        className="flex flex-col gap-4"
      >
        <h2 id="interview-dialog-title" className="font-display text-lg font-semibold">
          Record interview, round {roundNumber}
        </h2>
        <FormField
          id="interview-time"
          label="Date and time"
          type="datetime-local"
          error={missing.scheduledTime}
          value={scheduledTime}
          onChange={(event) => setScheduledTime(event.target.value)}
        />
        <FormField
          id="interview-format"
          label="Format"
          placeholder="Video call"
          maxLength={50}
          error={missing.format}
          value={format}
          onChange={(event) => setFormat(event.target.value)}
        />
        <FormField
          id="interview-location"
          label="Location or meeting link"
          maxLength={500}
          error={missing.location}
          value={location}
          onChange={(event) => setLocation(event.target.value)}
        />
        <FormField
          id="interview-interviewers"
          label="Interviewers, optional"
          maxLength={500}
          hint="The applicant is sent the date, time, format and location, not the interviewers."
          value={interviewers}
          onChange={(event) => setInterviewers(event.target.value)}
        />
        <div className="flex justify-end gap-3">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Recording…" : "Record interview"}
          </button>
        </div>
      </form>
    </div>
  );
}
