"use client";

import { useEffect, useRef, useState } from "react";
import { REJECTION_REASONS } from "@/lib/api";
import { SelectField, TextAreaField } from "./FormField";

// UC-14 extension 5a: a reason from the fixed list (A18) and an optional comment the applicant is sent. At the
// Offer stage the recruiter is first warned that the offer is rescinded.
export default function RejectApplicationDialog({
  applicantName,
  atOffer,
  busy,
  onCancel,
  onConfirm,
}: {
  applicantName: string;
  atOffer: boolean;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (reason: string, comment: string) => void;
}) {
  const [reason, setReason] = useState("");
  const [comment, setComment] = useState("");
  const [reasonError, setReasonError] = useState("");
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.focus();
  }, []);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-labelledby="reject-dialog-title"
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
          if (!reason) {
            setReasonError("Choose a reason.");
            return;
          }
          onConfirm(reason, comment);
        }}
        className="flex flex-col gap-4"
      >
        <h2 id="reject-dialog-title" className="font-display text-lg font-semibold">
          Reject {applicantName}&apos;s application?
        </h2>
        {atOffer && (
          <div className="alert alert-warning">
            <span>Rejecting at the Offer stage rescinds the offer. This cannot be undone.</span>
          </div>
        )}
        <SelectField
          id="reject-reason"
          label="Reason"
          error={reasonError || undefined}
          value={reason}
          onChange={(event) => {
            setReason(event.target.value);
            setReasonError("");
          }}
        >
          <option value="">Choose a reason</option>
          {REJECTION_REASONS.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </SelectField>
        <TextAreaField
          id="reject-comment"
          label="Comment for the applicant, optional"
          hint="The applicant is sent the reason and this comment."
          rows={3}
          maxLength={1000}
          value={comment}
          onChange={(event) => setComment(event.target.value)}
        />
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button type="button" className="btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn btn-neutral" disabled={busy}>
            {busy ? "Rejecting…" : "Reject application"}
          </button>
        </div>
      </form>
    </div>
  );
}
