"use client";

import { useEffect, useRef, useState } from "react";
import { INTERVIEW_OUTCOMES } from "@/lib/api";
import { SelectField, TextAreaField } from "./FormField";

// UC-14 extension 5c: what came of an interview that has taken place. Only this organization sees it (A12).
export default function RecordOutcomeDialog({
  roundNumber,
  busy,
  onCancel,
  onConfirm,
}: {
  roundNumber: number;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (outcome: string, notes: string) => void;
}) {
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState("");
  const [outcomeError, setOutcomeError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-labelledby="outcome-dialog-title"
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
          if (!outcome) {
            setOutcomeError("Choose an outcome.");
            return;
          }
          onConfirm(outcome, notes);
        }}
        className="flex flex-col gap-4"
      >
        <h2 id="outcome-dialog-title" className="font-display text-lg font-semibold">
          Record the outcome of round {roundNumber}
        </h2>
        <SelectField
          id="outcome"
          label="Outcome"
          error={outcomeError || undefined}
          value={outcome}
          onChange={(event) => {
            setOutcome(event.target.value);
            setOutcomeError("");
          }}
        >
          <option value="">Choose an outcome</option>
          {INTERVIEW_OUTCOMES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          id="outcome-notes"
          label="Notes, optional"
          hint="Only recruiters of your organization see the outcome and the notes. The applicant never does. An outcome cannot be changed once it is recorded."
          rows={3}
          maxLength={2000}
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
        />
        <div className="flex justify-end gap-3">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? "Recording…" : "Record outcome"}
          </button>
        </div>
      </form>
    </div>
  );
}
