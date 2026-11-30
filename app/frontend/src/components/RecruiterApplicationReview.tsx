"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ApplicationActionRefused,
  RecruiterNotFound,
  SessionEnded,
  advanceApplication,
  downloadApplicationResume,
  formatDateTime,
  rejectApplication,
  recordInterview,
  recordInterviewOutcome,
  reviewApplication,
  type ApplicationReview,
  type NewInterview,
} from "@/lib/api";
import AccessNotice from "./AccessNotice";
import AdvanceApplicationDialog from "./AdvanceApplicationDialog";
import BackLink from "./BackLink";
import EmptyState from "./EmptyState";
import Loading from "./Loading";
import PageTitle from "./PageTitle";
import RecordInterviewDialog from "./RecordInterviewDialog";
import RecordOutcomeDialog from "./RecordOutcomeDialog";
import RejectApplicationDialog from "./RejectApplicationDialog";
import StageTimeline from "./StageTimeline";
import { StageBadge } from "./StageBadge";
import { saveFile } from "@/lib/saveFile";
import { isActiveStage } from "@/lib/stages";

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const card = "flex flex-col gap-3 rounded-2xl border border-base-300 bg-base-100 p-5";

type DialogKind = "advance" | "reject" | "interview" | "outcome";

// The pipeline is fixed (BR-8): from Interview the next step is an offer or a rejection, which other tickets build
const NEXT_STAGE: Partial<Record<ApplicationReview["stage"], "Screening" | "Interview">> = {
  Applied: "Screening",
  Screening: "Interview",
};

// UC-14 steps 3-7: one application as the recruiter reviews it, and moves it to the next stage. Nothing here
// comes from the applicant's other applications (BR-15).
export default function RecruiterApplicationReview({ token, applicationId }: { token: string; applicationId: number }) {
  const [review, setReview] = useState<ApplicationReview | null>(null);
  const [ended, setEnded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    let cancelled = false;
    reviewApplication(token, applicationId)
      .then((loaded) => !cancelled && setReview(loaded))
      .catch((err) => {
        if (cancelled) {
          return;
        }
        if (err instanceof SessionEnded) {
          setEnded(true);
        } else if (err instanceof RecruiterNotFound) {
          setMissing(true);
        } else {
          setError("The application could not be loaded. Try again in a moment.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, applicationId]);

  async function download(fileName: string) {
    setDownloadError("");
    try {
      saveFile(await downloadApplicationResume(token, applicationId), fileName);
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else {
        setDownloadError("The resume could not be downloaded. Try again in a moment.");
      }
    }
  }

  // The shared ladder of a stage action: a stale screen (extension 6a) shows where the application is now
  async function act(call: (stage: ApplicationReview["stage"]) => Promise<ApplicationReview>, failure: string) {
    if (!review) {
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      setReview(await call(review.stage));
      setDialog(null);
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else if (err instanceof RecruiterNotFound) {
        setMissing(true);
      } else if (err instanceof ApplicationActionRefused) {
        setActionError(err.message);
        setDialog(null);
        setReview(await reviewApplication(token, applicationId).catch(() => review));
      } else {
        setActionError(failure);
      }
    } finally {
      setBusy(false);
    }
  }

  const advance = (note: string) =>
    act((stage) => advanceApplication(token, applicationId, stage, note), "The application could not be moved. Try again in a moment.");
  const arrange = (interview: NewInterview) =>
    act(() => recordInterview(token, applicationId, interview), "The interview could not be recorded. Try again in a moment.");
  const awaiting = review?.interviews.find((round) => !round.outcome);
  const record = (outcome: string, notes: string) =>
    awaiting &&
    act(
      () => recordInterviewOutcome(token, applicationId, awaiting.interviewId, outcome, notes),
      "The outcome could not be recorded. Try again in a moment.",
    );
  const reject = (reason: string, comment: string) =>
    act((stage) => rejectApplication(token, applicationId, stage, reason, comment), "The application could not be rejected. Try again in a moment.");

  if (ended) {
    return (
      <AccessNotice title="Your session has ended" logInTo={`/recruiter/applications/${applicationId}`} ended>
        Log in again as a recruiter to review the application.
      </AccessNotice>
    );
  }
  if (missing) {
    return (
      <div className="flex flex-col gap-6">
        <BackLink href="/recruiter/postings">Postings</BackLink>
        <EmptyState card>There is no application at this address.</EmptyState>
      </div>
    );
  }
  if (!review) {
    return error ? (
      <div className="flex flex-col gap-6">
        <BackLink href="/recruiter/postings">Postings</BackLink>
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
        </div>
      </div>
    ) : (
      <Loading label="Loading the application…" />
    );
  }

  const { resume, profile } = review;
  const next = NEXT_STAGE[review.stage];
  const open = (kind: DialogKind) => {
    setActionError("");
    setDialog(kind);
  };
  // Hidden while the dialog is open, so the dialog's button is the one main action
  const moveButton = next && !dialog && (
    <button type="button" className="btn btn-primary" onClick={() => open("advance")}>
      Move to {next}
    </button>
  );
  const outcomeButton = review.stage === "Interview" && awaiting && !dialog && (
    <button type="button" className="btn" onClick={() => open("outcome")}>
      Record outcome
    </button>
  );
  // At most two rounds (A13), recorded once an interview has been arranged (UC-14 extension 5c)
  const interviewButton = review.stage === "Interview" && review.interviews.length < 2 && !dialog && (
    <button type="button" className="btn" onClick={() => open("interview")}>
      Record interview
    </button>
  );
  // Offered at every active stage (FR-UC14.6); a rejection is final, so nothing is offered after one (A8)
  const rejectButton = isActiveStage(review.stage) && !dialog && (
    <button type="button" className="btn btn-outline btn-error" onClick={() => open("reject")}>
      Reject
    </button>
  );
  // UC-15: an offer is made at Interview and revised while it waits at Offer
  const offerLink = (review.stage === "Interview" || review.stage === "Offer") && !dialog && (
    <Link href={`/recruiter/applications/${applicationId}/offer`} className="btn btn-primary">
      {review.stage === "Offer" ? "Revise offer" : "Extend offer"}
    </Link>
  );
  const actions = (moveButton || offerLink || outcomeButton || interviewButton || rejectButton) && (
    <>
      {moveButton}
      {offerLink}
      {outcomeButton}
      {interviewButton}
      {rejectButton}
    </>
  );
  const details: [string, string | null][] = [
    ["Email", profile.email],
    ["Phone", profile.phone],
    ["Location", profile.location],
    ["Headline", profile.headline],
  ];
  return (
    <div className="flex flex-col gap-6">
      <BackLink href={`/recruiter/postings/${review.postingId}`}>
        {review.postingTitle} · {review.stage} stage
      </BackLink>
      <div className="flex flex-wrap items-center gap-3">
        <PageTitle>{review.applicantName}</PageTitle>
        <StageBadge stage={review.stage} />
      </div>
      {actions && <div className="flex flex-wrap gap-3 lg:hidden">{actions}</div>}
      {actionError && (
        <div role="alert" className="alert alert-error">
          <span>{actionError}</span>
        </div>
      )}
      {dialog === "advance" && next && (
        <AdvanceApplicationDialog
          applicantName={review.applicantName}
          nextStage={next}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={advance}
        />
      )}
      {dialog === "interview" && (
        <RecordInterviewDialog
          roundNumber={review.interviews.length + 1}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={arrange}
        />
      )}
      {dialog === "outcome" && awaiting && (
        <RecordOutcomeDialog
          roundNumber={awaiting.roundNumber}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={record}
        />
      )}
      {dialog === "reject" && (
        <RejectApplicationDialog
          applicantName={review.applicantName}
          atOffer={review.stage === "Offer"}
          busy={busy}
          onCancel={() => setDialog(null)}
          onConfirm={reject}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex flex-col gap-6">
          <section className={card}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-xl font-semibold">Resume sent with this application</h2>
              {resume.downloadable && (
                <button type="button" onClick={() => download(resume.fileName)} className="link link-primary text-sm font-semibold">
                  Download {resume.fileName}
                </button>
              )}
            </div>
            <p>
              {resume.fileName} <span className="text-sm text-muted">· {fileSize(resume.fileSize)}</span>
            </p>
            {!resume.downloadable && <p className="text-sm text-muted">The file of this copy was not kept.</p>}
            {downloadError && (
              <div role="alert" className="alert alert-error">
                <span>{downloadError}</span>
              </div>
            )}
          </section>
          <section className={card}>
            <h2 className="font-display text-xl font-semibold">Profile</h2>
            <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
              {details.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted">{label}</dt>
                  <dd className={value ? "" : "text-muted"}>{value ?? "Not given"}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          {actions && (
            <section className={`${card} hidden lg:flex`}>
              <h2 className="font-semibold">Next step</h2>
              {actions}
            </section>
          )}
          {review.interviews.map((round) => (
            <section key={round.interviewId} className={card}>
              <h2 className="font-semibold">Interview, round {round.roundNumber}</h2>
              <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-muted">When</dt>
                <dd>{formatDateTime(round.scheduledTime)}</dd>
                <dt className="text-muted">Format</dt>
                <dd>{round.format}</dd>
                <dt className="text-muted">Location or meeting link</dt>
                <dd className="break-words">{round.location}</dd>
                <dt className="text-muted">Interviewers</dt>
                <dd className={round.interviewers ? "" : "text-muted"}>{round.interviewers ?? "Not given"}</dd>
                <dt className="text-muted">Outcome</dt>
                <dd className={round.outcome ? "" : "text-muted"}>{round.outcome ?? "Not recorded yet"}</dd>
                {round.notes && (
                  <>
                    <dt className="text-muted">Notes</dt>
                    <dd className="break-words">{round.notes}</dd>
                  </>
                )}
              </dl>
            </section>
          ))}
          <section className={card}>
            <h2 className="font-semibold">Stage history</h2>
            <StageTimeline entries={review.history} />
          </section>
        </aside>
      </div>
    </div>
  );
}
