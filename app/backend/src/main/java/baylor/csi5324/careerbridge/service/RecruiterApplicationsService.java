package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.AuditAction;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.AuditTarget;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.NotificationType;
import baylor.csi5324.careerbridge.model.OfferStatus;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

// UC-14 steps 3-7: a posting's applicants, CO-14.1 reviewApplication and CO-14.2 advanceApplication. Every call
// answers "not found" for a posting or application outside the organization the recruiter acts for, whether
// it exists or not (BR-15, FR-UC14.9), so a recruiter cannot learn which ids are taken, and writes the attempt,
// and every change it makes, to the audit log (NFR-UC14.4, ADR-0017).
@Service
public class RecruiterApplicationsService {

    // A13: a cancelled interview would not count, but cancelling is not built (domain-model 5.5)
    private static final int MAX_INTERVIEW_ROUNDS = 2;

    private static final DateTimeFormatter INTERVIEW_TIME =
            DateTimeFormatter.ofPattern("MMMM d, yyyy 'at' HH:mm", Locale.ENGLISH);

    private final RecruiterOrganization recruiterOrganization;
    private final JobPostingRepository jobPostingRepository;
    private final ApplicationRepository applicationRepository;
    private final RecruiterRepository recruiterRepository;
    private final NotificationService notificationService;
    private final AuditLog auditLog;
    private final Clock clock;

    public RecruiterApplicationsService(RecruiterOrganization recruiterOrganization,
                                        JobPostingRepository jobPostingRepository,
                                        ApplicationRepository applicationRepository,
                                        RecruiterRepository recruiterRepository,
                                        NotificationService notificationService, AuditLog auditLog,
                                        Clock clock) {
        this.recruiterOrganization = recruiterOrganization;
        this.jobPostingRepository = jobPostingRepository;
        this.applicationRepository = applicationRepository;
        this.recruiterRepository = recruiterRepository;
        this.notificationService = notificationService;
        this.auditLog = auditLog;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PostingApplicants viewPosting(String recruiterEmail, Long postingId) {
        JobPosting posting = jobPostingRepository.findById(postingId)
                .filter(found -> actsFor(recruiterEmail, found.getOrganization()))
                .orElseThrow(() -> notFound(recruiterEmail, AuditAction.VIEW_POSTING, AuditTarget.POSTING, postingId,
                        new PostingNotFoundException(postingId)));

        List<PostingApplicants.Applicant> applicants = applicationRepository
                .findByJobPostingAndApplicationStatusIn(posting, ApplicationStatus.ACTIVE).stream()
                .sorted(Comparator.comparing(Application::getApplicationStatus)
                        .thenComparing(Application::getDateApplied)
                        .thenComparing(Application::getApplicationId))
                .map(application -> new PostingApplicants.Applicant(application.getApplicationId(),
                        nameOf(application), application.getApplicationStatus()))
                .toList();
        return new PostingApplicants(posting, applicants);
    }

    @Transactional(readOnly = true)
    public ApplicationReview reviewApplication(String recruiterEmail, Long applicationId) {
        return reviewOf(ownApplication(recruiterEmail, applicationId, AuditAction.REVIEW_APPLICATION));
    }

    // The recruiters of the history are read here, while the session is open: the response is written after it
    private ApplicationReview reviewOf(Application application) {
        applicationRepository.withHistoryRecruiters(application);
        applicationRepository.withInterviews(application);
        return new ApplicationReview(application.getApplicationId(), application.getJobPosting().getJobPostId(),
                application.getJobPosting().getTitle(), nameOf(application), application.getApplicationStatus(),
                application.getApplicant(), application.getResumeSnapshot(),
                List.copyOf(application.getStatusHistory()), List.copyOf(application.getInterviews()));
    }

    // CO-14.2. fromStage is the stage the recruiter was looking at: if the application is no longer there
    // (moved, withdrawn or rejected since, extension 6a), nothing changes and the current stage comes back.
    @Transactional
    public ApplicationReview advanceApplication(String recruiterEmail, Long applicationId,
                                                ApplicationStatus fromStage, String note) {
        Application application = lockOwnApplication(recruiterEmail, applicationId, AuditAction.ADVANCE);
        ApplicationStatus current = application.getApplicationStatus();
        requireStage(recruiterEmail, AuditAction.ADVANCE, applicationId, current, fromStage);
        ApplicationStatus next;
        String trimmed;
        try {
            next = nextStage(current);
            trimmed = cleanNote(note, "note");
        } catch (ApplicationActionRefusedException | StageNoteTooLongException refusal) {
            throw refusedByRules(recruiterEmail, AuditAction.ADVANCE, applicationId, refusal,
                    refusal instanceof StageNoteTooLongException
                            ? "Cannot advance from " + current.getLabel() + ": the note is longer than "
                                    + StatusHistoryEntry.NOTE_LIMIT + " characters"
                            : "Cannot advance from " + current.getLabel());
        }

        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        application.setApplicationStatus(next);
        Instant now = clock.instant();
        application.getStatusHistory().add(StatusHistoryEntry.advancedBy(
                next, LocalDate.ofInstant(now, clock.getZone()), now, recruiter, trimmed));
        auditLog.done(recruiterEmail, AuditAction.ADVANCE, AuditTarget.APPLICATION, applicationId,
                current.getLabel() + " to " + next.getLabel());
        // The note stays out of the notice: the applicant never sees it (NFR-UC14.3)
        notificationService.notify(application.getApplicant(), NotificationType.STAGE_CHANGE,
                "Your application for " + application.getJobPosting().getTitle() + " moved to "
                        + next.getLabel() + ".");
        return reviewOf(application);
    }

    // CO-14.3. Rejecting is final (A8) and frees the applicant's slot (BR-4), so it is refused for an application
    // that is no longer active; at the Offer stage it rescinds the offer. The comment is for the applicant.
    @Transactional
    public ApplicationReview rejectApplication(String recruiterEmail, Long applicationId,
                                               ApplicationStatus fromStage, String reason, String comment) {
        Application application = lockOwnApplication(recruiterEmail, applicationId, AuditAction.REJECT);
        ApplicationStatus current = application.getApplicationStatus();
        if (!current.isActive()) {
            throw staleStage(recruiterEmail, AuditAction.REJECT, applicationId, new ApplicationActionRefusedException(
                    current, "This application is " + current.getLabel().toLowerCase() + " and cannot be rejected."));
        }
        requireStage(recruiterEmail, AuditAction.REJECT, applicationId, current, fromStage);
        if (reason == null || !RejectionReasons.ALL.contains(reason)) {
            throw new RejectionReasonInvalidException();
        }
        String trimmed = cleanNote(comment, "comment");

        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        application.setApplicationStatus(ApplicationStatus.REJECTED);
        application.setRejectionReason(reason);
        if (application.getOffer() != null && application.getOffer().getStatus() == OfferStatus.PENDING) {
            application.getOffer().setStatus(OfferStatus.RESCINDED);
        }
        Instant now = clock.instant();
        application.getStatusHistory().add(StatusHistoryEntry.advancedBy(
                ApplicationStatus.REJECTED, LocalDate.ofInstant(now, clock.getZone()), now, recruiter, trimmed));
        auditLog.done(recruiterEmail, AuditAction.REJECT, AuditTarget.APPLICATION, applicationId, reason);
        notificationService.notify(application.getApplicant(), NotificationType.REJECTION,
                "Your application for " + application.getJobPosting().getTitle() + " was not taken further. Reason: "
                        + reason + "." + (trimmed == null ? "" : " " + trimmed));
        return reviewOf(application);
    }

    // CO-14.4, a newly arranged round
    @Transactional
    public ApplicationReview recordInterview(String recruiterEmail, Long applicationId, InterviewDetails details) {
        Application application = lockOwnApplication(recruiterEmail, applicationId, AuditAction.RECORD_INTERVIEW);
        requireInterviewStage(recruiterEmail, AuditAction.RECORD_INTERVIEW, application);
        if (application.getInterviews().size() >= MAX_INTERVIEW_ROUNDS) {
            throw new ApplicationActionRefusedException(application.getApplicationStatus(),
                    "This application already has " + MAX_INTERVIEW_ROUNDS + " interview rounds.");
        }
        InterviewDetails clean = cleanInterview(details);
        application.getInterviews().add(new Interview(application, application.getInterviews().size() + 1,
                clean.scheduledTime(), clean.format(), clean.location(), clean.interviewers()));
        auditLog.done(recruiterEmail, AuditAction.RECORD_INTERVIEW, AuditTarget.APPLICATION, applicationId,
                "Round " + application.getInterviews().size());
        // The interviewers stay out of the notice: the applicant is told when and where, nothing else (A12)
        notificationService.notify(application.getApplicant(), NotificationType.INTERVIEW_DETAILS,
                "Your interview for " + application.getJobPosting().getTitle() + " is arranged: round "
                        + application.getInterviews().size() + ", "
                        + clean.scheduledTime().format(INTERVIEW_TIME) + ", " + clean.format() + ", "
                        + clean.location() + ".");
        return reviewOf(application);
    }

    private static InterviewDetails cleanInterview(InterviewDetails details) {
        if (details.scheduledTime() == null) {
            throw new InterviewDetailsInvalidException("Give the date and time of the interview.");
        }
        return new InterviewDetails(details.scheduledTime(),
                required(details.format(), "format", Interview.FORMAT_LIMIT),
                required(details.location(), "location or meeting link", Interview.LOCATION_LIMIT),
                optional(details.interviewers(), "interviewers", Interview.INTERVIEWERS_LIMIT));
    }

    private static String required(String text, String what, int limit) {
        String trimmed = optional(text, what, limit);
        if (trimmed == null) {
            throw new InterviewDetailsInvalidException("Give the " + what + " of the interview.");
        }
        return trimmed;
    }

    private static String optional(String text, String what, int limit) {
        String trimmed = text == null || text.isBlank() ? null : text.strip();
        if (trimmed != null && trimmed.length() > limit) {
            throw new InterviewDetailsInvalidException("The " + what + " is longer than " + limit + " characters.");
        }
        return trimmed;
    }

    private void requireInterviewStage(String recruiterEmail, AuditAction action, Application application) {
        ApplicationStatus current = application.getApplicationStatus();
        if (current != ApplicationStatus.INTERVIEW) {
            throw staleStage(recruiterEmail, action, application.getApplicationId(),
                    new ApplicationActionRefusedException(current, "This application is at the "
                            + current.getLabel() + " stage. Interviews are recorded at the Interview stage."));
        }
    }

    // CO-14.4, the outcome of a round that has taken place
    @Transactional
    public ApplicationReview recordInterview(String recruiterEmail, Long applicationId, Long interviewId,
                                             InterviewOutcome outcome, String notes) {
        Application application = lockOwnApplication(recruiterEmail, applicationId, AuditAction.RECORD_OUTCOME);
        requireInterviewStage(recruiterEmail, AuditAction.RECORD_OUTCOME, application);
        Interview round = application.getInterviews().stream()
                .filter(found -> found.getInterviewId().equals(interviewId)).findFirst()
                .orElseThrow(() -> new InterviewNotFoundException(interviewId));
        if (round.getOutcome() != null) {
            throw new ApplicationActionRefusedException(application.getApplicationStatus(),
                    "The outcome of this interview is recorded and cannot be changed.");
        }
        if (outcome == null) {
            throw new InterviewDetailsInvalidException("Choose the outcome of the interview.");
        }
        String cleanNotes = optional(notes, "notes", Interview.NOTES_LIMIT);
        round.setOutcome(outcome);
        round.setNotes(cleanNotes);
        auditLog.done(recruiterEmail, AuditAction.RECORD_OUTCOME, AuditTarget.APPLICATION, applicationId,
                "Round " + round.getRoundNumber() + ": " + outcome.getLabel());
        return reviewOf(application);
    }

    // The row is locked before the stage is read, as the applicant's withdraw and offer answers do, so two
    // actions at once, or an action against a withdrawal, are decided one after the other
    private Application lockOwnApplication(String recruiterEmail, Long applicationId, AuditAction action) {
        return applicationRepository.findByIdForUpdate(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> notFound(recruiterEmail, action, AuditTarget.APPLICATION, applicationId,
                        new ApplicationNotFoundException(applicationId)));
    }

    private void requireStage(String recruiterEmail, AuditAction action, Long applicationId,
                              ApplicationStatus current, ApplicationStatus fromStage) {
        if (current != fromStage) {
            throw staleStage(recruiterEmail, action, applicationId, new ApplicationActionRefusedException(current,
                    "This application is no longer at the " + fromStage.getLabel() + " stage. It is at "
                            + current.getLabel() + "."));
        }
    }

    // FR-UC14.9: written before the exception leaves, so the attempt is on record whatever the caller does with it
    private <E extends RuntimeException> E notFound(String recruiterEmail, AuditAction action, AuditTarget target,
                                                    Long targetId, E refusal) {
        auditLog.refused(recruiterEmail, action, AuditOutcome.NOT_FOUND, target, targetId, null);
        return refusal;
    }

    // FR-UC14.10
    private ApplicationActionRefusedException staleStage(String recruiterEmail, AuditAction action,
                                                         Long applicationId,
                                                         ApplicationActionRefusedException refusal) {
        auditLog.refused(recruiterEmail, action, AuditOutcome.STALE_STAGE, AuditTarget.APPLICATION, applicationId,
                "At " + refusal.getCurrentStage().getLabel());
        return refusal;
    }

    // SCRUM-291: ADR-0017 left these out as revealing nothing; the audit trail of an advance is the whole attempt
    private <E extends RuntimeException> E refusedByRules(String recruiterEmail, AuditAction action,
                                                          Long applicationId, E refusal, String detail) {
        auditLog.refused(recruiterEmail, action, AuditOutcome.REFUSED, AuditTarget.APPLICATION, applicationId, detail);
        return refusal;
    }

    private static String cleanNote(String text, String what) {
        String trimmed = text == null || text.isBlank() ? null : text.strip();
        if (trimmed != null && trimmed.length() > StatusHistoryEntry.NOTE_LIMIT) {
            throw new StageNoteTooLongException(what, StatusHistoryEntry.NOTE_LIMIT);
        }
        return trimmed;
    }

    // The pipeline is fixed and its changes are final (BR-8, A8); Interview leads to an offer or a rejection
    private static ApplicationStatus nextStage(ApplicationStatus current) {
        return switch (current) {
            case APPLIED -> ApplicationStatus.SCREENING;
            case SCREENING -> ApplicationStatus.INTERVIEW;
            default -> throw new ApplicationActionRefusedException(current, current.isActive()
                    ? "From the " + current.getLabel() + " stage the next step is an offer or a rejection. "
                    + "The pipeline is fixed and stage changes are final."
                    : "This application is " + current.getLabel().toLowerCase() + " and cannot be moved.");
        };
    }

    // The copy the applicant sent with this application (A6), for the recruiter to download
    @Transactional(readOnly = true)
    public ResumeSnapshot resumeOf(String recruiterEmail, Long applicationId) {
        return ownApplication(recruiterEmail, applicationId, AuditAction.DOWNLOAD_RESUME).getResumeSnapshot();
    }

    private Application ownApplication(String recruiterEmail, Long applicationId, AuditAction action) {
        return applicationRepository.findWithDetailsByApplicationId(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> notFound(recruiterEmail, action, AuditTarget.APPLICATION, applicationId,
                        new ApplicationNotFoundException(applicationId)));
    }

    private boolean actsFor(String recruiterEmail, Organization organization) {
        return recruiterOrganization.activeOrganizationOf(recruiterEmail)
                .map(acting -> acting.getOrganizationId().equals(organization.getOrganizationId()))
                .orElse(false);
    }

    private static String nameOf(Application application) {
        return application.getApplicant().getFirstName() + " " + application.getApplicant().getLastName();
    }
}
