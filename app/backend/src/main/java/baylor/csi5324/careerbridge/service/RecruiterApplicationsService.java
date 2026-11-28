package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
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
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;

// UC-14 steps 3-7: a posting's applicants, CO-14.1 reviewApplication and CO-14.2 advanceApplication. Every call
// answers "not found" for a posting or application outside the organization the recruiter acts for, whether
// it exists or not (BR-15, FR-UC14.9), so a recruiter cannot learn which ids are taken.
@Service
public class RecruiterApplicationsService {

    private final RecruiterOrganization recruiterOrganization;
    private final JobPostingRepository jobPostingRepository;
    private final ApplicationRepository applicationRepository;
    private final RecruiterRepository recruiterRepository;
    private final NotificationService notificationService;
    private final Clock clock;

    public RecruiterApplicationsService(RecruiterOrganization recruiterOrganization,
                                        JobPostingRepository jobPostingRepository,
                                        ApplicationRepository applicationRepository,
                                        RecruiterRepository recruiterRepository,
                                        NotificationService notificationService, Clock clock) {
        this.recruiterOrganization = recruiterOrganization;
        this.jobPostingRepository = jobPostingRepository;
        this.applicationRepository = applicationRepository;
        this.recruiterRepository = recruiterRepository;
        this.notificationService = notificationService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public PostingApplicants viewPosting(String recruiterEmail, Long postingId) {
        JobPosting posting = jobPostingRepository.findById(postingId)
                .filter(found -> actsFor(recruiterEmail, found.getOrganization()))
                .orElseThrow(() -> new PostingNotFoundException(postingId));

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
        return reviewOf(ownApplication(recruiterEmail, applicationId));
    }

    private static ApplicationReview reviewOf(Application application) {
        return new ApplicationReview(application.getApplicationId(), application.getJobPosting().getJobPostId(),
                application.getJobPosting().getTitle(), nameOf(application), application.getApplicationStatus(),
                application.getApplicant(), application.getResumeSnapshot(),
                List.copyOf(application.getStatusHistory()));
    }

    // CO-14.2. fromStage is the stage the recruiter was looking at: if the application is no longer there
    // (moved, withdrawn or rejected since, extension 6a), nothing changes and the current stage comes back.
    @Transactional
    public ApplicationReview advanceApplication(String recruiterEmail, Long applicationId,
                                                ApplicationStatus fromStage, String note) {
        // The row is locked before the stage is read, as the applicant's withdraw and offer answers do, so two
        // moves at once, or a move against a withdrawal, are decided one after the other
        Application application = applicationRepository.findByIdForUpdate(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
        ApplicationStatus current = application.getApplicationStatus();
        if (current != fromStage) {
            throw new ApplicationActionRefusedException(current, "This application is no longer at the "
                    + fromStage.getLabel() + " stage. It is at " + current.getLabel() + ".");
        }
        ApplicationStatus next = nextStage(current);
        String trimmed = note == null || note.isBlank() ? null : note.strip();
        if (trimmed != null && trimmed.length() > StatusHistoryEntry.NOTE_LIMIT) {
            throw new StageNoteTooLongException(StatusHistoryEntry.NOTE_LIMIT);
        }

        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        application.setApplicationStatus(next);
        application.getStatusHistory()
                .add(StatusHistoryEntry.advancedBy(next, LocalDate.now(clock), recruiter, trimmed));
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
        Application application = applicationRepository.findByIdForUpdate(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
        ApplicationStatus current = application.getApplicationStatus();
        if (current != fromStage || !current.isActive()) {
            throw new ApplicationActionRefusedException(current, current.isActive()
                    ? "This application is no longer at the " + fromStage.getLabel() + " stage. It is at "
                    + current.getLabel() + "."
                    : "This application is " + current.getLabel().toLowerCase() + " and cannot be rejected.");
        }
        if (reason == null || !RejectionReasons.ALL.contains(reason)) {
            throw new RejectionReasonInvalidException();
        }
        String trimmed = comment == null || comment.isBlank() ? null : comment.strip();
        if (trimmed != null && trimmed.length() > StatusHistoryEntry.NOTE_LIMIT) {
            throw new StageNoteTooLongException("comment", StatusHistoryEntry.NOTE_LIMIT);
        }

        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        application.setApplicationStatus(ApplicationStatus.REJECTED);
        application.setRejectionReason(reason);
        if (application.getOffer() != null && application.getOffer().getStatus() == OfferStatus.PENDING) {
            application.getOffer().setStatus(OfferStatus.RESCINDED);
        }
        application.getStatusHistory().add(
                StatusHistoryEntry.advancedBy(ApplicationStatus.REJECTED, LocalDate.now(clock), recruiter, trimmed));
        notificationService.notify(application.getApplicant(), NotificationType.REJECTION,
                "Your application for " + application.getJobPosting().getTitle() + " was not taken further. Reason: "
                        + reason + "." + (trimmed == null ? "" : " " + trimmed));
        return reviewOf(application);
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
        return ownApplication(recruiterEmail, applicationId).getResumeSnapshot();
    }

    private Application ownApplication(String recruiterEmail, Long applicationId) {
        return applicationRepository.findWithDetailsByApplicationId(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .map(applicationRepository::withHistoryRecruiters)
                .orElseThrow(() -> new ApplicationNotFoundException(applicationId));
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
