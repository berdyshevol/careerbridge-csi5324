"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import DialogShell from "@/components/DialogShell";
import FileDrop from "@/components/FileDrop";
import FormField, { TextAreaField } from "@/components/FormField";
import PageTitle from "@/components/PageTitle";
import {
  deleteResume,
  downloadResume,
  formatUtcDay,
  PROFILE_FIELDS,
  PROFILE_MAX_LENGTH,
  ProfileRefused,
  ResumeNotFound,
  ResumeRefused,
  SessionEnded,
  updateProfile,
  uploadResume,
  type Profile,
  type ProfileDetails,
  type ProfileField,
} from "@/lib/api";
import { saveFile } from "@/lib/saveFile";
import { readSession, sameSitePath, saveSession } from "@/lib/session";
import { useEndSession } from "@/lib/useEndSession";

const FAILURE =
  "Something went wrong. Details saved before the error are kept, and your previous resume is still on file.";
const UPLOAD_FAILURE = "Something went wrong. Your previous resume is still on file.";
const DELETE_FAILURE = "The resume could not be deleted. Try again in a moment.";
const DOWNLOAD_FAILURE = "The resume could not be downloaded. Try again in a moment.";

function detailsOf(profile: Profile): ProfileDetails {
  return Object.fromEntries(PROFILE_FIELDS.map((field) => [field, profile[field] ?? ""])) as ProfileDetails;
}

// UC-03 for the logged-in Applicant: the details and resume on file come from the backend (CO-03.1),
// the details are saved there (CO-03.2), a new resume replaces the one on file (CO-03.3), and the
// resume on file can be downloaded (step 7) or deleted (extension 5a, CO-03.4)
export default function ProfilePreview({
  profile: onFile,
  token,
  next,
}: {
  profile: Profile;
  token: string;
  next?: string;
}) {
  const router = useRouter();
  const endSession = useEndSession();
  const [details, setDetails] = useState(() => detailsOf(onFile));
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ProfileField, string>>>({});
  const [saved, setSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [resume, setResume] = useState(onFile.resume);
  const [refused, setRefused] = useState<{ file: string; reason: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  // Extension *a, each shown beside the action that failed, so a phone shows it where the applicant is
  const [failure, setFailure] = useState("");
  const [resumeFailure, setResumeFailure] = useState("");
  const resumeMessage = useRef<HTMLDivElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);

  // A screen reader hears the first reason: focus moves to the first field the backend refused
  useEffect(() => {
    const first = PROFILE_FIELDS.find((field) => fieldErrors[field]);
    if (first) {
      document.getElementById(`profile-${first}`)?.focus();
    }
  }, [fieldErrors]);

  // On a phone the confirmation and the alert under the Resume card can fall below the screen or behind the Help assistant,
  // which floats above the dock; scroll-mb-32 keeps them clear of both
  useEffect(() => {
    resumeMessage.current?.scrollIntoView({ block: "nearest" });
  }, [refused, resumeFailure, deleted, confirmingDelete]);

  function clearResumeMessages() {
    setRefused(null);
    setResumeFailure("");
    setDeleted(false);
  }

  // Choosing a file uploads it at once. The backend checks the type and size (extension 6a); the
  // screen names the refused file and gives the backend's reason.
  async function handleResume(file: File) {
    if (uploading) return;
    clearResumeMessages();
    setConfirmingDelete(false);
    setFailure("");
    setSaved(false);
    setUploading(true);
    try {
      setResume(await uploadResume(token, file));
      // UC-04 2a and 3a: back to the application the applicant came from. Another site in next
      // is ignored and the applicant stays here, as without one.
      const back = sameSitePath(next);
      if (back) {
        router.push(back);
      }
    } catch (err) {
      if (err instanceof ResumeRefused) {
        setRefused({ file: file.name, reason: err.message });
        document.getElementById("resume-file")?.focus();
      } else if (err instanceof SessionEnded) {
        endSession();
        setResumeFailure("Your session has ended. Log in again to upload your resume.");
      } else {
        setResumeFailure(resume ? UPLOAD_FAILURE : "Something went wrong.");
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(fileName: string) {
    clearResumeMessages();
    try {
      saveFile(await downloadResume(token), fileName);
    } catch (err) {
      if (err instanceof SessionEnded) {
        endSession();
        setResumeFailure("Your session has ended. Log in again to download your resume.");
      } else if (err instanceof ResumeNotFound) {
        setResumeFailure(err.message);
      } else {
        setResumeFailure(DOWNLOAD_FAILURE);
      }
    }
  }

  function handleDeleteCancelled() {
    setConfirmingDelete(false);
    deleteButton.current?.focus();
  }

  async function handleDelete() {
    clearResumeMessages();
    setDeleting(true);
    try {
      await deleteResume(token);
      setResume(null);
      setDeleted(true);
      document.getElementById("resume-file")?.focus();
    } catch (err) {
      if (err instanceof ResumeNotFound) {
        // Extension 5b
        setResume(null);
        setResumeFailure(err.message);
        document.getElementById("resume-file")?.focus();
      } else if (err instanceof SessionEnded) {
        endSession();
        setResumeFailure("Your session has ended. Log in again to delete your resume.");
      } else {
        setResumeFailure(DELETE_FAILURE);
        deleteButton.current?.focus();
      }
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setSaved(false);
    setFailure("");
    clearResumeMessages();
    setSaving(true);
    try {
      const profile = await updateProfile(token, details);
      setDetails(detailsOf(profile));
      setSaved(true);
      // The header shows the name from the session, so a new name must reach it too
      const session = readSession();
      if (session) {
        const { firstName, lastName, phone } = profile;
        saveSession({ ...session, user: { ...session.user, firstName, lastName, phone } });
        router.refresh();
      }
    } catch (err) {
      if (err instanceof ProfileRefused) {
        setFieldErrors(err.fieldErrors);
      } else if (err instanceof SessionEnded) {
        endSession();
        setFailure("Your session has ended. Log in again to save your profile.");
      } else {
        setFailure(resume ? FAILURE : "Something went wrong. Details saved before the error are kept.");
      }
    } finally {
      setSaving(false);
    }
  }

  function fieldProps(field: ProfileField) {
    return {
      id: `profile-${field}`,
      value: details[field],
      maxLength: PROFILE_MAX_LENGTH[field],
      error: fieldErrors[field],
      onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        setDetails((previous) => ({ ...previous, [field]: event.target.value }));
        setSaved(false);
      },
    };
  }

  return (
    <div className="flex w-full flex-col gap-5">
      <PageTitle>Profile and resume</PageTitle>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:gap-6">
        <form
          onSubmit={handleSave}
          aria-labelledby="details-heading"
          className="card min-w-0 flex-1 border border-base-300 bg-base-100"
          noValidate
        >
          <div className="card-body gap-4">
            <h2 id="details-heading" className="text-lg font-semibold">
              Details
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              <FormField label="First name" autoComplete="given-name" required {...fieldProps("firstName")} />
              <FormField label="Last name" autoComplete="family-name" required {...fieldProps("lastName")} />
              <FormField
                id="profile-email"
                label="Email"
                type="email"
                value={onFile.email}
                hint="Your log-in. It cannot be changed here."
                readOnly
              />
              <FormField label="Phone" type="tel" autoComplete="tel" {...fieldProps("phone")} />
              <FormField label="Location" autoComplete="address-level2" {...fieldProps("location")} />
              <FormField label="Headline" {...fieldProps("headline")} />
            </div>
            <TextAreaField label="Skills" {...fieldProps("skills")} />
            <TextAreaField label="Education" {...fieldProps("education")} />
            <TextAreaField label="Work experience" {...fieldProps("workExperience")} />
            {/* Beside the button, so a phone shows the outcome where the applicant just pressed */}
            {saved && (
              <div role="status" className="alert alert-soft alert-success">
                <span>Profile saved.</span>
              </div>
            )}
            {failure && (
              <div role="alert" className="alert alert-soft alert-error">
                <span>{failure}</span>
              </div>
            )}
            <div className="flex justify-end">
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving..." : "Save details"}
              </button>
            </div>
          </div>
        </form>

        <aside className="flex flex-col gap-4 lg:w-80 lg:shrink-0">
          <section aria-labelledby="resume-heading" className="card border border-base-300 bg-base-100">
            <div className="card-body gap-3">
              <h2 id="resume-heading" className="text-lg font-semibold">
                Resume on file
              </h2>
              {/* Step 7: a screen reader hears the new resume's name and date */}
              <div className="@container" aria-live="polite">
                {resume ? (
                  <div className="rounded-xl border border-base-300 @md:flex @md:items-center">
                    <div className="min-w-0 px-4 py-3 @md:flex-1">
                      <p title={resume.fileName} className="line-clamp-2 wrap-anywhere text-sm font-semibold">
                        {resume.fileName}
                      </p>
                      <p className="text-sm text-muted">Uploaded {formatUtcDay(resume.uploadDate)}</p>
                    </div>
                    <div className="grid grid-cols-2 border-t border-base-300 @md:flex @md:border-t-0 @md:pr-2">
                      <button
                        type="button"
                        onClick={() => handleDownload(resume.fileName)}
                        aria-label={`Download ${resume.fileName}`}
                        className="btn btn-ghost rounded-none rounded-bl-xl -outline-offset-2 text-primary @md:rounded-field"
                      >
                        Download
                      </button>
                      <button
                        ref={deleteButton}
                        type="button"
                        onClick={() => {
                          clearResumeMessages();
                          setConfirmingDelete(true);
                        }}
                        disabled={uploading}
                        aria-label={`Delete ${resume.fileName}`}
                        className="btn btn-ghost rounded-none rounded-br-xl border-l-base-300 -outline-offset-2 not-disabled:text-muted @md:rounded-field @md:border-l-transparent"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : (
                  // UC-02 step 3: a new applicant lands here and is asked for a resume
                  <p className="text-muted">No resume on file.</p>
                )}
              </div>
              {resume && confirmingDelete && (
                <div ref={resumeMessage} className="scroll-mb-32">
                  <DialogShell titleId="delete-resume-title" busy={deleting} onCancel={handleDeleteCancelled}>
                    <div className="flex flex-col gap-4">
                      <h3 id="delete-resume-title" className="wrap-anywhere font-display text-lg font-semibold">
                        Delete {resume.fileName}?
                      </h3>
                      <p className="text-sm">
                        You cannot apply for a job until you upload another. Applications you already sent keep the
                        resume they were sent with.
                      </p>
                      <div className="flex flex-wrap justify-end gap-3">
                        <button type="button" className="btn px-3" onClick={handleDeleteCancelled} disabled={deleting}>
                          Go back
                        </button>
                        <button type="button" className="btn btn-neutral px-3" onClick={handleDelete} disabled={deleting}>
                          {deleting ? "Deleting…" : "Delete resume"}
                        </button>
                      </div>
                    </div>
                  </DialogShell>
                </div>
              )}
              <FileDrop
                id="resume-file"
                accept=".pdf,.docx"
                hint={
                  uploading
                    ? "Uploading..."
                    : resume
                      ? "PDF or DOCX, up to 5 MB. It replaces the one above."
                      : "PDF or DOCX, up to 5 MB."
                }
                errorId={refused ? "resume-file-refusal" : undefined}
                onFile={handleResume}
              />
              {resume && (
                <p className="text-sm text-muted">
                  Applications you already sent keep the resume they were sent with.
                </p>
              )}
            </div>
          </section>

          {refused && (
            <div
              ref={resumeMessage}
              id="resume-file-refusal"
              role="alert"
              className="alert alert-soft alert-error scroll-mb-32"
            >
              <span className="wrap-anywhere">
                <b>{refused.file} was not uploaded.</b> {refused.reason}
                {resume && " Your current resume is still on file."}
              </span>
            </div>
          )}
          {resumeFailure && (
            <div ref={resumeMessage} role="alert" className="alert alert-soft alert-error scroll-mb-32">
              <span>{resumeFailure}</span>
            </div>
          )}
          {deleted && (
            <div ref={resumeMessage} role="status" className="alert alert-soft alert-success scroll-mb-32">
              <span>Resume deleted.</span>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
