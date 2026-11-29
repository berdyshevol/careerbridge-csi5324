"use client";

import { useState } from "react";
import { INTERVIEW_OUTCOMES } from "@/lib/api";
import { SelectField, TextAreaField } from "./FormField";
import DialogShell from "./DialogShell";

// UC-14 extension 5c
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
  return (
    <DialogShell titleId="outcome-dialog-title" busy={busy} onCancel={onCancel}>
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
    </DialogShell>
  );
}
