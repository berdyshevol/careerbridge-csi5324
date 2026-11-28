"use client";

import { useEffect, useState } from "react";
import {
  ApplicationActionRefused,
  RecruiterNotFound,
  SessionEnded,
  advanceApplication,
  downloadApplicationResume,
  rejectApplication,
  reviewApplication,
  type ApplicationReview,
} from "@/lib/api";
import AccessNotice from "./AccessNotice";
import AdvanceApplicationDialog from "./AdvanceApplicationDialog";
import BackLink from "./BackLink";
import EmptyState from "./EmptyState";
import Loading from "./Loading";
import PageTitle from "./PageTitle";
import RejectApplicationDialog from "./RejectApplicationDialog";
import StageTimeline from "./StageTimeline";
import { StageBadge } from "./StageBadge";
import { STAGES } from "@/lib/stages";

function fileSize(bytes: number): string {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const isActiveStage = (stage: ApplicationReview["stage"]) => (STAGES as readonly string[]).includes(stage);

const card = "flex flex-col gap-3 rounded-2xl border border-base-300 bg-base-100 p-5";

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
  const [advancing, setAdvancing] = useState(false);
  const [rejecting, setRejecting] = useState(false);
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
      const url = URL.createObjectURL(await downloadApplicationResume(token, applicationId));
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else {
        setDownloadError("The resume could not be downloaded. Try again in a moment.");
      }
    }
  }

  async function advance(note: string) {
    if (!review) {
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      setReview(await advanceApplication(token, applicationId, review.stage, note));
      setAdvancing(false);
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else if (err instanceof RecruiterNotFound) {
        setMissing(true);
      } else if (err instanceof ApplicationActionRefused) {
        // Someone moved it since this page loaded (extension 6a): show where it is now
        setActionError(err.message);
        setAdvancing(false);
        setReview(await reviewApplication(token, applicationId).catch(() => review));
      } else {
        setActionError("The application could not be moved. Try again in a moment.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function reject(reason: string, comment: string) {
    if (!review) {
      return;
    }
    setBusy(true);
    setActionError("");
    try {
      setReview(await rejectApplication(token, applicationId, review.stage, reason, comment));
      setRejecting(false);
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else if (err instanceof RecruiterNotFound) {
        setMissing(true);
      } else if (err instanceof ApplicationActionRefused) {
        // Someone moved or rejected it since this page loaded (extension 6a): show where it is now
        setActionError(err.message);
        setRejecting(false);
        setReview(await reviewApplication(token, applicationId).catch(() => review));
      } else {
        setActionError("The application could not be rejected. Try again in a moment.");
      }
    } finally {
      setBusy(false);
    }
  }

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
  // Hidden while the dialog is open, so the dialog's button is the one main action
  const moveButton = next && !advancing && !rejecting && (
    <button
      type="button"
      className="btn btn-primary"
      onClick={() => {
        setActionError("");
        setAdvancing(true);
      }}
    >
      Move to {next}
    </button>
  );
  // Offered at every active stage (FR-UC14.6); a rejection is final, so nothing is offered after one (A8)
  const rejectButton = isActiveStage(review.stage) && !advancing && !rejecting && (
    <button
      type="button"
      className="btn btn-outline btn-error"
      onClick={() => {
        setActionError("");
        setRejecting(true);
      }}
    >
      Reject
    </button>
  );
  const actions = (moveButton || rejectButton) && (
    <>
      {moveButton}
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
        {actions && <div className="ml-auto flex flex-wrap gap-3 lg:hidden">{actions}</div>}
      </div>
      {actionError && (
        <div role="alert" className="alert alert-error">
          <span>{actionError}</span>
        </div>
      )}
      {advancing && next && (
        <AdvanceApplicationDialog
          applicantName={review.applicantName}
          nextStage={next}
          busy={busy}
          onCancel={() => setAdvancing(false)}
          onConfirm={advance}
        />
      )}
      {rejecting && (
        <RejectApplicationDialog
          applicantName={review.applicantName}
          atOffer={review.stage === "Offer"}
          busy={busy}
          onCancel={() => setRejecting(false)}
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
          <section className={card}>
            <h2 className="font-semibold">Stage history</h2>
            <StageTimeline entries={review.history} />
          </section>
        </aside>
      </div>
    </div>
  );
}
