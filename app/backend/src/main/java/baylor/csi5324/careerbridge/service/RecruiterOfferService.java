package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.AuditAction;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.AuditTarget;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferLetter;
import baylor.csi5324.careerbridge.model.OfferStatus;
import baylor.csi5324.careerbridge.model.NotificationType;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.OfferLetterRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Optional;

// UC-15 Extend Job Offer: the query behind steps 1-3, CO-15.1 extendOffer and CO-15.2 reviseOffer. Like the other
// recruiter operations, an application of another organization is "not found" (BR-15) and every attempt and
// change is written to the audit log (NFR-UC14.4). An offer may carry a letter, a PDF that is added, replaced or
// removed with the terms (FR-UC15.2, FR-UC15.7).
@Service
public class RecruiterOfferService {

    // A14
    private static final int DEFAULT_DEADLINE_DAYS = 7;

    // Extension 5a: the refusals of an offer letter; the message is for the recruiter
    private static final String LETTER_ACCEPTED = " Choose a PDF file of at most 5 MB.";
    static final String LETTER_EMPTY = "The offer letter is empty." + LETTER_ACCEPTED;
    static final String LETTER_TOO_LARGE = "The offer letter is larger than 5 MB." + LETTER_ACCEPTED;
    static final String LETTER_WRONG_TYPE = "The offer letter is not a PDF." + LETTER_ACCEPTED;
    private static final int LETTER_NAME_LIMIT = 255;
    static final String LETTER_NAME_TOO_LONG = "The offer letter's file name is longer than " + LETTER_NAME_LIMIT
            + " characters. Rename the file and upload it again.";

    // The history entry of a revision has the stage Offer again; the note is how it is told from the extension
    static final String REVISION_NOTE = "Offer revised";

    private final RecruiterOrganization recruiterOrganization;
    private final ApplicationRepository applicationRepository;
    private final JobPostingRepository jobPostingRepository;
    private final RecruiterRepository recruiterRepository;
    private final OfferLetterRepository offerLetterRepository;
    private final NotificationService notificationService;
    private final AuditLog auditLog;
    private final Clock clock;

    public RecruiterOfferService(RecruiterOrganization recruiterOrganization,
                                 ApplicationRepository applicationRepository,
                                 JobPostingRepository jobPostingRepository, RecruiterRepository recruiterRepository,
                                 OfferLetterRepository offerLetterRepository, NotificationService notificationService,
                                 AuditLog auditLog, Clock clock) {
        this.recruiterOrganization = recruiterOrganization;
        this.applicationRepository = applicationRepository;
        this.jobPostingRepository = jobPostingRepository;
        this.recruiterRepository = recruiterRepository;
        this.offerLetterRepository = offerLetterRepository;
        this.notificationService = notificationService;
        this.auditLog = auditLog;
        this.clock = clock;
    }

    // Changes nothing, so it has no contract. Extension 1a: neither at Interview nor holding an unanswered offer.
    @Transactional(readOnly = true)
    public OfferStart startOffer(String recruiterEmail, Long applicationId) {
        Application application = applicationRepository.findWithDetailsByApplicationId(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> notFound(recruiterEmail, AuditAction.START_OFFER, applicationId));
        applicationRepository.withInterviews(application);
        ApplicationStatus stage = application.getApplicationStatus();
        JobPosting posting = application.getJobPosting();
        boolean revising = holdsUnansweredOffer(application);
        if (!revising && stage != ApplicationStatus.INTERVIEW) {
            throw staleStage(recruiterEmail, AuditAction.START_OFFER, applicationId, new ApplicationActionRefusedException(
                    stage, "This application is at the " + stage.getLabel()
                    + " stage. An offer is extended at the Interview stage."));
        }

        long accepted = applicationRepository.countByJobPostingAndApplicationStatus(posting, ApplicationStatus.HIRED);
        long outstanding = applicationRepository.countByJobPostingAndApplicationStatus(posting, ApplicationStatus.OFFER);
        List<OfferStart.Warning> warnings = new ArrayList<>();
        if (!revising) {
            if (application.getInterviews().stream().noneMatch(round -> round.getOutcome() == InterviewOutcome.PASSED)) {
                warnings.add(OfferStart.Warning.NO_PASSED_INTERVIEW);
            }
            if (accepted + outstanding + 1 >= posting.getNumberOfOpenings()) {
                warnings.add(OfferStart.Warning.POSTING_WOULD_FILL);
            }
        }
        Offer offer = application.getOffer();
        OfferStart.CurrentTerms current = revising ? new OfferStart.CurrentTerms(offer.getStartDate(),
                offer.getSalary(), offer.getTerms(), offer.getExpirationDate(), offer.getRevision(),
                offer.getOfferLetterFileName() == null ? null
                        : new OfferStart.CurrentLetter(offer.getOfferLetterFileName(), offer.getOfferLetterFileSize())) : null;
        return new OfferStart(applicationId, revising ? OfferStart.Mode.REVISE : OfferStart.Mode.EXTEND,
                posting.getTitle(), posting.getOrganization().getName(), posting.getNumberOfOpenings(), accepted, outstanding, List.copyOf(warnings),
                current, today(posting.getOrganization()).plusDays(DEFAULT_DEADLINE_DAYS));
    }

    // CO-15.1. The row is locked before the stage is read, as the other recruiter actions do, so an extension
    // and a withdrawal at once are decided one after the other (extension 5b).
    @Transactional
    public OfferedApplication extendOffer(String recruiterEmail, Long applicationId, OfferTerms terms) {
        return extendOffer(recruiterEmail, applicationId, terms, LetterChange.keep());
    }

    @Transactional
    public OfferedApplication extendOffer(String recruiterEmail, Long applicationId, OfferTerms terms,
                                          LetterChange letter) {
        Application application = lockOwnApplication(recruiterEmail, applicationId, AuditAction.EXTEND_OFFER);
        ApplicationStatus stage = application.getApplicationStatus();
        if (stage != ApplicationStatus.INTERVIEW) {
            throw staleStage(recruiterEmail, AuditAction.EXTEND_OFFER, applicationId,
                    new ApplicationActionRefusedException(stage, "This application is at the " + stage.getLabel()
                            + " stage. An offer is extended at the Interview stage."));
        }
        JobPosting posting = application.getJobPosting();
        requireOpening(recruiterEmail, AuditAction.EXTEND_OFFER, application);
        CleanTerms clean = clean(terms, today(posting.getOrganization()));
        CleanLetter cleanLetter = cleanLetter(letter);

        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, posting.getOrganization().getZoneId());
        Offer offer = new Offer(application, today, clean.startDate(), clean.salary(), clean.otherTerms(),
                clean.deadline());
        application.setOffer(offer);
        if (cleanLetter != null) {
            // The letter refers to the offer's id, so the offer is written first
            applicationRepository.flush();
            offerLetterRepository.save(new OfferLetter(offer, cleanLetter.fileName(), letter.content()));
        }
        application.setApplicationStatus(ApplicationStatus.OFFER);
        application.getStatusHistory().add(StatusHistoryEntry.advancedBy(ApplicationStatus.OFFER, today, now, recruiter, null));
        auditLog.done(recruiterEmail, AuditAction.EXTEND_OFFER, AuditTarget.APPLICATION, applicationId,
                clean.salary() + ", respond by " + clean.deadline());
        notificationService.notify(application.getApplicant(), NotificationType.OFFER,
                "You have an offer for " + posting.getTitle() + " at " + posting.getOrganization().getName() + ": "
                        + clean.salary() + ", starting " + clean.startDate() + ". Respond by " + clean.deadline() + ".");
        return offered(application);
    }

    // CO-15.2. expectedRevision is the revision of the terms the recruiter was editing; if a colleague revised the
    // offer since, it is refused so one revision does not silently replace another.
    @Transactional
    public OfferedApplication reviseOffer(String recruiterEmail, Long applicationId, OfferTerms terms,
                                          Integer expectedRevision) {
        return reviseOffer(recruiterEmail, applicationId, terms, expectedRevision, LetterChange.keep());
    }

    @Transactional
    public OfferedApplication reviseOffer(String recruiterEmail, Long applicationId, OfferTerms terms,
                                          Integer expectedRevision, LetterChange letter) {
        Application application = lockOwnApplication(recruiterEmail, applicationId, AuditAction.REVISE_OFFER);
        ApplicationStatus stage = application.getApplicationStatus();
        if (!holdsUnansweredOffer(application)) {
            throw staleStage(recruiterEmail, AuditAction.REVISE_OFFER, applicationId,
                    new ApplicationActionRefusedException(stage, "This application is at the " + stage.getLabel()
                            + " stage and holds no unanswered offer."));
        }
        JobPosting posting = application.getJobPosting();
        if (posting.getPostStatus() == PostStatus.CLOSED) {
            throw staleStage(recruiterEmail, AuditAction.REVISE_OFFER, applicationId,
                    new ApplicationActionRefusedException(stage, "This posting is closed and its offers can no longer "
                            + "be revised."));
        }
        Offer offer = application.getOffer();
        if (expectedRevision == null || expectedRevision != offer.getRevision()) {
            throw staleStage(recruiterEmail, AuditAction.REVISE_OFFER, applicationId,
                    new ApplicationActionRefusedException(stage, "The offer was revised since you opened it. "
                            + "Reopen it to see the current terms."));
        }
        Instant now = clock.instant();
        LocalDate today = LocalDate.ofInstant(now, posting.getOrganization().getZoneId());
        CleanTerms clean = clean(terms, today);
        CleanLetter cleanLetter = cleanLetter(letter);

        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow();
        String letterChange = changeLetter(offer, letter, cleanLetter);
        offer.setStartDate(clean.startDate());
        offer.setSalary(clean.salary());
        offer.setTerms(clean.otherTerms());
        offer.setExpirationDate(clean.deadline());
        offer.setRevision(offer.getRevision() + 1);
        application.getStatusHistory().add(StatusHistoryEntry.advancedBy(ApplicationStatus.OFFER, today, now, recruiter,
                REVISION_NOTE));
        auditLog.done(recruiterEmail, AuditAction.REVISE_OFFER, AuditTarget.APPLICATION, applicationId,
                "Revision " + offer.getRevision() + ": " + clean.salary() + ", respond by " + clean.deadline()
                        + (letterChange == null ? "" : ", letter " + letterChange));
        notificationService.notify(application.getApplicant(), NotificationType.OFFER_REVISED,
                "The offer for " + posting.getTitle() + " at " + posting.getOrganization().getName()
                        + " was revised: " + clean.salary() + ", starting " + clean.startDate() + ". Respond by "
                        + clean.deadline() + "."
                        + (letterChange == null ? "" : " The offer letter was " + letterChange + "."));
        return offered(application);
    }

    // The recruiters of the history are read here, while the session is open: the response is written after it
    private OfferedApplication offered(Application application) {
        applicationRepository.withHistoryRecruiters(application);
        applicationRepository.withInterviews(application);
        return new OfferedApplication(new ApplicationReview(application.getApplicationId(),
                application.getJobPosting().getJobPostId(), application.getJobPosting().getTitle(),
                application.getApplicant().getFirstName() + " " + application.getApplicant().getLastName(),
                application.getApplicationStatus(), application.getApplicant(), application.getResumeSnapshot(),
                List.copyOf(application.getStatusHistory()), List.copyOf(application.getInterviews())),
                application.getOffer());
    }

    // Extension 5b: the posting closed or filled since the form was shown. Offers still waiting for an answer do
    // not count: one of them may be declined.
    private void requireOpening(String recruiterEmail, AuditAction action, Application application) {
        JobPosting posting = application.getJobPosting();
        long accepted = applicationRepository.countByJobPostingAndApplicationStatus(posting, ApplicationStatus.HIRED);
        if (posting.getPostStatus() == PostStatus.CLOSED || accepted >= posting.getNumberOfOpenings()) {
            throw staleStage(recruiterEmail, action, application.getApplicationId(),
                    new ApplicationActionRefusedException(application.getApplicationStatus(),
                            "This posting is " + (posting.getPostStatus() == PostStatus.CLOSED ? "closed" : "filled")
                                    + " and takes no more offers."));
        }
    }

    // Extension 5a
    private static CleanTerms clean(OfferTerms terms, LocalDate today) {
        if (terms == null || terms.startDate() == null) {
            throw new OfferTermsInvalidException("Give the start date.");
        }
        OfferTerms.Compensation pay = terms.compensation();
        if (pay == null || pay.amount() == null || pay.amount().signum() <= 0) {
            throw new OfferTermsInvalidException("Give the compensation as an amount above zero.");
        }
        if (pay.currency() == null || pay.currency().isBlank()) {
            throw new OfferTermsInvalidException("Give the currency of the compensation.");
        }
        if (pay.period() == null) {
            throw new OfferTermsInvalidException("Choose whether the compensation is yearly, monthly or hourly.");
        }
        if (terms.responseDeadline() == null) {
            throw new OfferTermsInvalidException("Give the response deadline.");
        }
        if (!terms.responseDeadline().isAfter(today)) {
            throw new OfferTermsInvalidException("The response deadline must be a future date.");
        }
        if (!terms.startDate().isAfter(terms.responseDeadline())) {
            throw new OfferTermsInvalidException("The start date must be after the response deadline.");
        }
        String other = terms.otherTerms() == null || terms.otherTerms().isBlank() ? null : terms.otherTerms().strip();
        if (other != null && other.length() > Offer.TERMS_LIMIT) {
            throw new OfferTermsInvalidException("The other terms are longer than " + Offer.TERMS_LIMIT + " characters.");
        }
        String amount = pay.amount().stripTrailingZeros().scale() < 0 ? pay.amount().toBigInteger().toString()
                : pay.amount().toPlainString();
        String salary = amount + " " + pay.currency().strip().toUpperCase(Locale.ROOT) + " / " + pay.period().getUnit();
        return new CleanTerms(terms.startDate(), salary, other, terms.responseDeadline());
    }

    // FR-UC15.7: the old file is not kept, and an offer has one letter at most, so the old row goes first. Returns
    // what happened, for the notice and the audit log, or null when the letter is as it was.
    private String changeLetter(Offer offer, LetterChange letter, CleanLetter cleanLetter) {
        if (letter == null || letter.action() == LetterChange.Action.KEEP) {
            return null;
        }
        Optional<OfferLetter> old = offerLetterRepository.findByOfferOfferId(offer.getOfferId());
        old.ifPresent(offerLetterRepository::delete);
        if (cleanLetter == null) {
            return old.isPresent() ? "removed" : null;
        }
        offerLetterRepository.flush();
        offerLetterRepository.save(new OfferLetter(offer, cleanLetter.fileName(), letter.content()));
        return old.isPresent() ? "replaced" : "added";
    }

    // Extension 5a: the same check as a resume (DocumentFormat), for a PDF only. Null when no letter is attached.
    private static CleanLetter cleanLetter(LetterChange letter) {
        if (letter == null || letter.action() != LetterChange.Action.ATTACH) {
            return null;
        }
        if (letter.content() == null || letter.content().length == 0) {
            throw new OfferTermsInvalidException(LETTER_EMPTY);
        }
        if (letter.content().length > OfferLetter.MAX_FILE_SIZE) {
            throw new OfferTermsInvalidException(LETTER_TOO_LARGE);
        }
        // Some browsers send the whole path; only the name is the recruiter's
        String fileName = letter.fileName() == null ? "" : letter.fileName().strip().replaceAll(".*[/\\\\]", "");
        if (fileName.length() > LETTER_NAME_LIMIT) {
            throw new OfferTermsInvalidException(LETTER_NAME_TOO_LONG);
        }
        if (!DocumentFormat.PDF.matches(fileName, letter.contentType(), letter.content())) {
            throw new OfferTermsInvalidException(LETTER_WRONG_TYPE);
        }
        return new CleanLetter(fileName);
    }

    private record CleanLetter(String fileName) {
    }

    private record CleanTerms(LocalDate startDate, String salary, String otherTerms, LocalDate deadline) {
    }

    // The posting is locked before the application, the order of ApplicationService.acceptOffer: the opening check
    // and the posting status are then read under the lock that an acceptance or a close takes, and the two
    // transactions cannot wait on each other. Reversing the order would deadlock.
    private Application lockOwnApplication(String recruiterEmail, Long applicationId, AuditAction action) {
        Long postingId = applicationRepository.findJobPostIdByApplicationId(applicationId)
                .orElseThrow(() -> notFound(recruiterEmail, action, applicationId));
        jobPostingRepository.findByIdForUpdate(postingId)
                .orElseThrow(() -> notFound(recruiterEmail, action, applicationId));
        return applicationRepository.findByIdForUpdate(applicationId)
                .filter(found -> actsFor(recruiterEmail, found.getJobPosting().getOrganization()))
                .orElseThrow(() -> notFound(recruiterEmail, action, applicationId));
    }

    private static boolean holdsUnansweredOffer(Application application) {
        return application.getApplicationStatus() == ApplicationStatus.OFFER && application.getOffer() != null
                && application.getOffer().getStatus() == OfferStatus.PENDING;
    }

    // A14: the deadline and the dates of the form are days of the organization's time zone
    private LocalDate today(Organization organization) {
        return LocalDate.ofInstant(clock.instant(), organization.getZoneId());
    }

    private boolean actsFor(String recruiterEmail, Organization organization) {
        return recruiterOrganization.activeOrganizationOf(recruiterEmail)
                .map(acting -> acting.getOrganizationId().equals(organization.getOrganizationId()))
                .orElse(false);
    }

    // FR-UC14.9: written before the exception leaves, so the attempt is on record whatever the caller does with it
    private ApplicationNotFoundException notFound(String recruiterEmail, AuditAction action, Long applicationId) {
        auditLog.refused(recruiterEmail, action, AuditOutcome.NOT_FOUND, AuditTarget.APPLICATION, applicationId, null);
        return new ApplicationNotFoundException(applicationId);
    }

    // FR-UC14.10
    private ApplicationActionRefusedException staleStage(String recruiterEmail, AuditAction action, Long applicationId,
                                                         ApplicationActionRefusedException refusal) {
        auditLog.refused(recruiterEmail, action, AuditOutcome.STALE_STAGE, AuditTarget.APPLICATION, applicationId,
                "At " + refusal.getCurrentStage().getLabel());
        return refusal;
    }
}
