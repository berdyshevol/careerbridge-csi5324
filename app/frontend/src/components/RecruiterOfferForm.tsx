"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ApplicationActionRefused,
  OFFER_CURRENCIES,
  OFFER_PERIODS,
  OfferInvalid,
  RecruiterNotFound,
  SessionEnded,
  extendOffer,
  fetchOfferForm,
  formatDate,
  reviewApplication,
  reviseOffer,
  type ApplicationReview,
  type OfferForm,
  type OfferLetterChange,
  type OfferTerms,
  type OfferWarning,
} from "@/lib/api";
import AccessNotice from "./AccessNotice";
import BackLink from "./BackLink";
import DialogShell from "./DialogShell";
import EmptyState from "./EmptyState";
import FileDrop from "./FileDrop";
import FormField, { SelectField, TextAreaField } from "./FormField";
import { fileSize } from "@/lib/fileSize";
import Loading from "./Loading";
import PageTitle from "./PageTitle";

const card = "flex flex-col gap-4 rounded-2xl border border-base-300 bg-base-100 p-5";

function warningText(warning: OfferWarning) {
  return warning === "NO_PASSED_INTERVIEW" ? (
    <span>
      <b>No interview with the outcome Passed is recorded.</b> You can still send the offer.
    </span>
  ) : (
    <span>
      <b>This offer would bring accepted plus outstanding offers up to the openings.</b> If the posting fills, the remaining offers
      will be rejected automatically with the reason &quot;Posting closed&quot;. You can still send the offer.
    </span>
  );
}

// The refusals of RecruiterOfferService, so a file is turned down before it travels
const LETTER_MAX_BYTES = 5 * 1024 * 1024;
const LETTER_ACCEPTED = " Choose a PDF file of at most 5 MB.";

function letterRefusal(file: File) {
  if (file.size === 0) return `The offer letter is empty.${LETTER_ACCEPTED}`;
  if (file.size > LETTER_MAX_BYTES) return `The offer letter is larger than 5 MB.${LETTER_ACCEPTED}`;
  // A browser that does not know the type declares none; the backend checks the first bytes as well
  const typeOk = file.type === "" || file.type === "application/pdf" || file.type === "application/octet-stream";
  return file.name.toLowerCase().endsWith(".pdf") && typeOk ? null : `The offer letter is not a PDF.${LETTER_ACCEPTED}`;
}

function periodLabel(period: string) {
  return OFFER_PERIODS.find(([wire]) => wire === period)?.[1] ?? period;
}

function pay(terms: OfferTerms) {
  const { amount, currency, period } = terms.compensation;
  return `${amount.toLocaleString("en-US")} ${currency} ${periodLabel(period)}`;
}

// UC-15: extending an offer (steps 1-6) or revising one that is still unanswered (CO-15.2)
export default function RecruiterOfferForm({ token, applicationId }: { token: string; applicationId: number }) {
  const [form, setForm] = useState<OfferForm | null>(null);
  const [review, setReview] = useState<ApplicationReview | null>(null);
  const [ended, setEnded] = useState(false);
  const [missing, setMissing] = useState(false);
  const [refused, setRefused] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchOfferForm(token, applicationId), reviewApplication(token, applicationId)])
      .then(([loadedForm, loadedReview]) => {
        if (!cancelled) {
          setForm(loadedForm);
          setReview(loadedReview);
        }
      })
      .catch((err) => {
        if (cancelled) {
          return;
        }
        if (err instanceof SessionEnded) {
          setEnded(true);
        } else if (err instanceof RecruiterNotFound) {
          setMissing(true);
        } else if (err instanceof ApplicationActionRefused) {
          setRefused(err.message);
        } else {
          setError("The offer form could not be loaded. Try again in a moment.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [token, applicationId]);

  const back = `/recruiter/applications/${applicationId}`;
  if (ended) {
    return (
      <AccessNotice title="Your session has ended" logInTo={`${back}/offer`} ended>
        Log in again as a recruiter to make the offer.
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
  if (refused || error) {
    return (
      <div className="flex flex-col gap-6">
        <BackLink href={back}>Application</BackLink>
        <div role="alert" className="alert alert-error">
          <span>
            {refused || error}{" "}
            {refused && (
              <Link href="/recruiter/postings" className="link font-semibold">
                Screen applications
              </Link>
            )}
          </span>
        </div>
      </div>
    );
  }
  if (!form || !review) {
    return <Loading label="Loading the offer form…" />;
  }
  return <OfferEditor token={token} form={form} review={review} backHref={back} onEnded={() => setEnded(true)} onMissing={() => setMissing(true)} />;
}

function OfferEditor({
  token,
  form,
  review,
  backHref,
  onEnded,
  onMissing,
}: {
  token: string;
  form: OfferForm;
  review: ApplicationReview;
  backHref: string;
  onEnded: () => void;
  onMissing: () => void;
}) {
  const current = form.currentTerms;
  const revising = form.mode === "REVISE" && current !== null;
  // Warnings 2a and 2b hold the form back until the recruiter chooses to go on
  const [acknowledged, setAcknowledged] = useState(form.warnings.length === 0);
  const [startDate, setStartDate] = useState(current?.startDate ?? "");
  const [deadline, setDeadline] = useState(current?.responseDeadline ?? form.defaultResponseDeadline);
  const [amount, setAmount] = useState(current ? String(current.compensation?.amount ?? "") : "");
  const [currency, setCurrency] = useState(current?.compensation?.currency ?? "USD");
  const [period, setPeriod] = useState<string>(current?.compensation?.period ?? "YEARLY");
  const [otherTerms, setOtherTerms] = useState(current?.otherTerms ?? "");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [sentStage, setSentStage] = useState<string | null>(null);
  // chosen replaces or adds the letter; removing applies to the letter the offer holds now. Choosing a file
  // clears a removal, so the two are never sent together.
  const [chosen, setChosen] = useState<File | null>(null);
  const [removeCurrent, setRemoveCurrent] = useState(false);
  const [letterError, setLetterError] = useState("");

  const parsed = Number(amount);
  const terms: OfferTerms = {
    startDate,
    compensation: { amount: parsed, currency, period: period as OfferTerms["compensation"]["period"] },
    otherTerms: otherTerms.trim() || null,
    responseDeadline: deadline,
  };
  // The offer's pay could not be read back into amount, currency and period, so the recruiter enters it again
  const unreadablePay = revising && current?.compensation === null && !!current.compensationText;
  const name = review.applicantName;
  const verb = revising ? "Revise" : "Extend";
  const currentLetter = revising ? (current?.letter ?? null) : null;
  const letterChange: OfferLetterChange = chosen ?? (removeCurrent ? "remove" : undefined);
  // What the applicant will find on the offer once this is sent
  const previewLetter = chosen
    ? `${chosen.name} (${fileSize(chosen.size)})`
    : currentLetter && !removeCurrent
      ? `${currentLetter.fileName} (${fileSize(currentLetter.fileSize)})`
      : null;

  function chooseLetter(file: File) {
    const refusal = letterRefusal(file);
    setLetterError(refusal ?? "");
    if (!refusal) {
      setChosen(file);
      setRemoveCurrent(false);
    }
  }

  function check() {
    const found: Record<string, string> = {};
    if (!startDate) found.start = "Enter the start date.";
    if (!deadline) found.deadline = "Enter the date to respond by.";
    if (!amount.trim() || !Number.isFinite(parsed) || parsed <= 0) found.amount = "Enter the amount as a number above zero.";
    setFieldErrors(found);
    return Object.keys(found).length === 0;
  }

  async function send() {
    setBusy(true);
    setActionError("");
    try {
      const answer =
        revising && current
          ? await reviseOffer(token, review.applicationId, terms, current.revision, letterChange)
          : await extendOffer(token, review.applicationId, terms, chosen ?? undefined);
      setSentStage(answer.stage);
    } catch (err) {
      setConfirming(false);
      if (err instanceof SessionEnded) {
        onEnded();
      } else if (err instanceof RecruiterNotFound) {
        onMissing();
      } else if (err instanceof ApplicationActionRefused) {
        setActionError(`${err.message} Current status: ${err.currentStage}. No offer was changed.`);
      } else if (err instanceof OfferInvalid && err.message.startsWith("The offer letter")) {
        setLetterError(err.message);
      } else if (err instanceof OfferInvalid) {
        setActionError(err.message);
      } else {
        setActionError("The offer could not be sent. Try again in a moment.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (sentStage) {
    return (
      <div className="flex flex-col gap-6">
        <BackLink href={backHref}>{name}&apos;s application</BackLink>
        <div role="status" className="alert alert-success">
          <span>{revising ? `Offer to ${name} revised.` : `Offer sent to ${name}.`}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <BackLink href={backHref}>{name}&apos;s application</BackLink>
      <PageTitle
        eyebrow={`${verb} offer`}
        subtitle={`${form.jobTitle} · ${form.openings} openings · ${form.acceptedOffers} accepted · ${form.outstandingOffers} offer waiting`}
      >
        {revising ? `Revise offer for ${name}` : `Offer for ${name}`}
      </PageTitle>
      {revising && <p className="text-sm text-muted">The current terms and response deadline are filled in for editing.</p>}

      {!acknowledged ? (
        <div className="flex flex-col gap-4">
          {form.warnings.map((warning) => (
            <div key={warning} role="alert" className="alert alert-warning">
              {warningText(warning)}
            </div>
          ))}
          <div className="flex flex-wrap gap-3">
            <Link href={backHref} className="btn">
              Cancel
            </Link>
            <button type="button" className="btn btn-primary" onClick={() => setAcknowledged(true)}>
              Continue
            </button>
          </div>
        </div>
      ) : (
        <>
          {form.warnings.map((warning) => (
            <div key={warning} className="alert alert-warning">
              {warningText(warning)}
            </div>
          ))}
          {actionError && (
            <div role="alert" className="alert alert-error">
              <span>{actionError}</span>
            </div>
          )}
          {confirming && (
            <DialogShell titleId="offer-dialog-title" busy={busy} onCancel={() => setConfirming(false)}>
              <div className="flex flex-col gap-4">
                <h2 id="offer-dialog-title" className="font-display text-lg font-semibold">
                  {revising ? `Send the revised offer to ${name}?` : `Send the offer to ${name}?`}
                </h2>
                <p className="text-sm text-muted">{name} is told at once and sees the terms shown in the preview.</p>
                <div className="flex justify-end gap-3">
                  <button type="button" className="btn" onClick={() => setConfirming(false)} disabled={busy}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-primary" onClick={send} disabled={busy}>
                    {busy ? "Sending…" : revising ? "Send revised offer" : "Send offer"}
                  </button>
                </div>
              </div>
            </DialogShell>
          )}
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
            <form
              aria-label="Offer terms"
              noValidate
              className={card}
              onSubmit={(event) => {
                event.preventDefault();
                setActionError("");
                if (check()) {
                  setConfirming(true);
                }
              }}
            >
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold">Job title</span>
                <p>{form.jobTitle}</p>
                <p className="text-sm text-muted">From the posting.</p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <FormField
                  id="offer-start"
                  label="Start date"
                  type="date"
                  value={startDate}
                  error={fieldErrors.start}
                  onChange={(event) => setStartDate(event.target.value)}
                />
                <FormField
                  id="offer-deadline"
                  label="Respond by"
                  type="date"
                  value={deadline}
                  error={fieldErrors.deadline}
                  hint="7 days from today unless you change it. The start date must come after it."
                  onChange={(event) => setDeadline(event.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_7rem_9rem]">
                <FormField
                  id="offer-amount"
                  label="Amount"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="any"
                  value={amount}
                  error={fieldErrors.amount}
                  hint={unreadablePay ? `The current pay is saved as "${current?.compensationText}". Enter it again.` : undefined}
                  onChange={(event) => setAmount(event.target.value)}
                />
                <SelectField id="offer-currency" label="Currency" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                  {OFFER_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </SelectField>
                <SelectField id="offer-period" label="Period" value={period} onChange={(event) => setPeriod(event.target.value)}>
                  {OFFER_PERIODS.map(([wire, label]) => (
                    <option key={wire} value={wire}>
                      {label}
                    </option>
                  ))}
                </SelectField>
              </div>
              <TextAreaField
                id="offer-terms"
                label="Other terms"
                rows={4}
                maxLength={2000}
                value={otherTerms}
                onChange={(event) => setOtherTerms(event.target.value)}
              />
              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold">Offer letter, optional</span>
                {currentLetter && !chosen && (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    {removeCurrent ? (
                      <>
                        <span>The letter {currentLetter.fileName} will be removed when you send the revision.</span>
                        <button type="button" className="btn btn-sm" onClick={() => setRemoveCurrent(false)}>
                          Keep {currentLetter.fileName}
                        </button>
                      </>
                    ) : (
                      <>
                        <span data-letter="current">
                          {currentLetter.fileName} ({fileSize(currentLetter.fileSize)})
                        </span>
                        <button type="button" className="btn btn-sm" onClick={() => setRemoveCurrent(true)}>
                          Remove {currentLetter.fileName}
                        </button>
                      </>
                    )}
                  </div>
                )}
                {chosen && (
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span data-letter="chosen">
                      {chosen.name} ({fileSize(chosen.size)})
                    </span>
                    <button type="button" className="btn btn-sm" onClick={() => setChosen(null)}>
                      Remove {chosen.name}
                    </button>
                  </div>
                )}
                <FileDrop
                  id="offer-letter"
                  accept=".pdf"
                  hint={currentLetter && !removeCurrent ? "PDF, up to 5 MB. It replaces the letter above." : "PDF, up to 5 MB."}
                  errorId={letterError ? "offer-letter-refusal" : undefined}
                  onFile={chooseLetter}
                />
                {letterError && (
                  <div id="offer-letter-refusal" role="alert" className="alert alert-soft alert-error">
                    <span className="wrap-anywhere">{letterError}</span>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-3">
                <Link href={backHref} className="btn">
                  Cancel
                </Link>
                {/* Hidden while the dialog is open, so the dialog's button is the one main action */}
                {!confirming && (
                  <button type="submit" className="btn btn-primary">
                    {revising ? "Revise offer" : "Send offer"}
                  </button>
                )}
              </div>
            </form>

            <aside className="flex flex-col gap-3">
              <p className="text-sm font-semibold uppercase tracking-wider text-muted">What {name} will see</p>
              <section aria-label="Offer preview" className="flex flex-col gap-3 rounded-2xl bg-warning p-5 text-warning-content">
                <p className="text-xs font-semibold uppercase tracking-wider">
                  Offer · respond by {deadline ? formatDate(deadline) : "…"}
                </p>
                <p className="font-display text-xl font-semibold text-base-content">{form.organizationName} offers you the {form.jobTitle} position</p>
                <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm text-base-content">
                  <dt>Start date</dt>
                  <dd>{startDate ? formatDate(startDate) : "Not set"}</dd>
                  <dt>Compensation</dt>
                  <dd>{Number.isFinite(parsed) && parsed > 0 ? pay(terms) : "Not set"}</dd>
                  <dt>Other terms</dt>
                  <dd className="break-words">{otherTerms.trim() || "None"}</dd>
                  <dt>Offer letter</dt>
                  <dd className="break-words">{previewLetter ?? "None"}</dd>
                </dl>
              </section>
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
