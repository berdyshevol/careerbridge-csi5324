"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  advanceApplications,
  RecruiterNotFound,
  SessionEnded,
  viewPostingApplicants,
  type PostingApplicant,
  type PostingApplicants,
} from "@/lib/api";
import { NEXT_STAGE, STAGES, type Stage } from "@/lib/stages";
import AccessNotice from "./AccessNotice";
import BackLink from "./BackLink";
import EmptyState from "./EmptyState";
import Loading from "./Loading";
import PageTitle from "./PageTitle";
import StageBar from "./StageBar";

// The most the backend takes in one request; past it the request is refused and the page could only say "try again"
const MOST_TOGETHER = 50;

// UC-14 steps 3-4: the applicants of one posting at its active stages
export default function RecruiterPostingApplicants({ token, postingId }: { token: string; postingId: number }) {
  const [posting, setPosting] = useState<PostingApplicants | null>(null);
  // Until the recruiter picks one, the first stage that has applicants, so the page never opens on an empty list
  const [chosen, setChosen] = useState<Stage | null>(null);
  // The applications chosen to move together, all at the stage shown
  const [chosenIds, setChosenIds] = useState<number[]>([]);
  const [moving, setMoving] = useState(false);
  // The applicants the last move could not move, by name
  const [notMoved, setNotMoved] = useState<string[]>([]);
  const [ended, setEnded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    viewPostingApplicants(token, postingId)
      .then((loaded) => !cancelled && setPosting(loaded))
      .catch((err) => {
        if (cancelled) {
          return;
        }
        if (err instanceof SessionEnded) {
          setEnded(true);
        } else if (err instanceof RecruiterNotFound) {
          setMissing(true);
        } else {
          setError("The applicants could not be loaded. Try again in a moment.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, postingId]);

  if (ended) {
    return (
      <AccessNotice title="Your session has ended" logInTo={`/recruiter/postings/${postingId}`} ended>
        Log in again as a recruiter to see the applicants.
      </AccessNotice>
    );
  }

  const backToPostings = <BackLink href="/recruiter/postings">Postings</BackLink>;

  if (missing) {
    return (
      <div className="flex flex-col gap-6">
        {backToPostings}
        <EmptyState card>There is no posting at this address.</EmptyState>
      </div>
    );
  }

  const byStage = Object.fromEntries(
    STAGES.map((name) => [name, posting?.applicants.filter((applicant) => applicant.stage === name.toUpperCase()) ?? []]),
  ) as Record<Stage, PostingApplicant[]>;
  const counts = Object.fromEntries(STAGES.map((name) => [name, byStage[name].length])) as Record<Stage, number>;
  const stage = chosen ?? STAGES.find((name) => byStage[name].length > 0) ?? "Applied";
  const next = NEXT_STAGE[stage];
  const full = chosenIds.length >= MOST_TOGETHER;

  function showStage(name: Stage) {
    setChosen(name);
    setChosenIds([]);
    setNotMoved([]);
  }

  async function moveChosen() {
    if (!posting || !next) {
      return;
    }
    setMoving(true);
    setError("");
    try {
      const results = await advanceApplications(
        token,
        chosenIds.map((applicationId) => ({ applicationId, fromStage: stage })),
      );
      const names = new Map(posting.applicants.map((applicant) => [applicant.applicationId, applicant.name]));
      setNotMoved(results.filter((result) => !result.moved).map((result) => names.get(result.applicationId) ?? "an application"));
      setChosenIds([]);
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else {
        setError("The applications could not be moved. Try again in a moment.");
      }
      setMoving(false);
      return;
    }
    // Apart from the move: once it is made, a failed reload must not say it failed, or a retry finds them stale
    try {
      setPosting(await viewPostingApplicants(token, postingId));
    } catch (err) {
      if (err instanceof SessionEnded) {
        setEnded(true);
      } else {
        setError("The applications were moved, but the list could not be refreshed. Reload the page.");
      }
    } finally {
      setMoving(false);
    }
  }

  function toggle(applicationId: number) {
    setChosenIds((ids) =>
      ids.includes(applicationId) ? ids.filter((id) => id !== applicationId) : [...ids, applicationId],
    );
  }

  return (
    <div className="flex flex-col gap-6">
      {backToPostings}
      {error && (
        <div role="alert" className="alert alert-error">
          <span>{error}</span>
        </div>
      )}
      {!posting ? (
        !error && <Loading label="Loading applicants…" />
      ) : (
        <>
          <PageTitle>{posting.title}</PageTitle>
          {posting.applicants.length === 0 ? (
            <EmptyState card>No applications.</EmptyState>
          ) : (
            <section aria-label="Applicants by stage" className="flex flex-col gap-4">
              <h2 className="font-display text-xl font-semibold">Applicants</h2>
              <StageBar counts={counts} selected={stage} onSelect={showStage} />
              {next && chosenIds.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-secondary px-3.5 py-2.5 text-secondary-content">
                  {full && <span className="text-sm">At most {MOST_TOGETHER} at a time.</span>}
                  <button type="button" className="btn btn-primary btn-sm" disabled={moving} onClick={moveChosen}>
                    Move {chosenIds.length} to {next}
                  </button>
                </div>
              )}
              <ul className="flex flex-col gap-2">
                {byStage[stage].map((applicant) => (
                  <li
                    key={applicant.applicationId}
                    className="flex items-center gap-4 rounded-xl border border-base-300 bg-base-100 px-4 py-3 shadow-lift"
                  >
                    {next && (
                      <input
                        type="checkbox"
                        className="checkbox checkbox-primary checkbox-sm"
                        aria-label={`Choose ${applicant.name}`}
                        disabled={full && !chosenIds.includes(applicant.applicationId)}
                        checked={chosenIds.includes(applicant.applicationId)}
                        onChange={() => toggle(applicant.applicationId)}
                      />
                    )}
                    <p className="min-w-0 grow font-semibold">{applicant.name}</p>
                    <Link
                      href={`/recruiter/applications/${applicant.applicationId}`}
                      aria-label={`Open ${applicant.name}`}
                      className="btn btn-sm"
                    >
                      Open
                    </Link>
                  </li>
                ))}
              </ul>
              {notMoved.length > 0 && (
                <p role="status" className="alert alert-warning">
                  Could not move: {notMoved.join(", ")}.
                </p>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
