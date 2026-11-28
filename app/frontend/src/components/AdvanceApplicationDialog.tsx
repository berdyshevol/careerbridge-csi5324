"use client";

import { useEffect, useRef, useState } from "react";
import { TextAreaField } from "./FormField";

// UC-14 step 5: the optional internal note that goes with a move. The applicant never sees it (NFR-UC14.3).
export default function AdvanceApplicationDialog({
  applicantName,
  nextStage,
  busy,
  onCancel,
  onConfirm,
}: {
  applicantName: string;
  nextStage: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (note: string) => void;
}) {
  const [note, setNote] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-labelledby="advance-dialog-title"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !busy) {
          onCancel();
        }
      }}
      className="max-w-md rounded-2xl border border-base-300 bg-base-100 p-5 shadow-md outline-none"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm(note);
        }}
        className="flex flex-col gap-4"
      >
        <h2 id="advance-dialog-title" className="font-display text-lg font-semibold">
          Move {applicantName} to {nextStage}?
        </h2>
        <TextAreaField
          id="advance-note"
          label="Internal note, optional"
          hint="Only recruiters of your organization see it. The applicant is told the new stage, not the note."
          rows={3}
          maxLength={1000}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Moving…" : `Move to ${nextStage}`}
          </button>
        </div>
      </form>
    </div>
  );
}
