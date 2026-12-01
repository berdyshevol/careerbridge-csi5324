package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.AuditAction;
import baylor.csi5324.careerbridge.model.AuditEntry;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.AuditTarget;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.MembershipRequestType;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.OrganizationMembership;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.AuditEntryRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.NotificationRepository;
import baylor.csi5324.careerbridge.repository.OrganizationMembershipRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;

// NFR-UC14.4, FR-UC14.9, FR-UC14.10. Not @Transactional: a refusal is logged in a transaction of its own, which
// cannot see rows a test has not committed, so the data is committed and removed again in tearDown. It shares the
// context of RecruiterApplicationsServiceTest: every context holds a pool of connections open on the one
// PostgreSQL of CI, which refuses clients past 100.
@SpringBootTest
class RecruiterAuditLogTest {

    private static final String RECRUITER = "riley.chen@example.com";

    @Autowired
    private RecruiterApplicationsService service;

    @Autowired
    private OfferLetterService offerLetterService;

    @Autowired
    private AuditEntryRepository auditEntries;

    @Autowired
    private ApplicationRepository applicationRepository;

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private OrganizationRepository organizationRepository;

    @Autowired
    private OrganizationMembershipRepository membershipRepository;

    @Autowired
    private ApplicantRepository applicantRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private RecruiterRepository recruiterRepository;

    // Other tests leave committed rows for -1, so each test asks for an id of its own
    private final Long unknown = -System.nanoTime();

    private Organization ours;
    private Recruiter outsider;
    private Organization theirs;
    private OrganizationMembership membership;
    private Recruiter colleague;
    private OrganizationMembership colleagueMembership;
    private JobPosting ourPosting;
    private JobPosting theirPosting;
    private Application ourApplication;
    private Application theirApplication;

    @BeforeEach
    void commitTwoOrganizations() {
        ours = organizationRepository.save(new Organization("Review Test Org"));
        theirs = organizationRepository.save(new Organization("Audit Other Org " + System.nanoTime()));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membership = membershipRepository.save(new OrganizationMembership(riley, ours, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.EPOCH));
        colleague = new Recruiter();
        colleague.setFirstName("Casey");
        colleague.setLastName("Colleague");
        colleague.setEmail("casey-" + System.nanoTime() + "@example.com");
        colleague.setAccountStatus(AccountStatus.ACTIVE);
        recruiterRepository.save(colleague);
        colleagueMembership = membershipRepository.save(new OrganizationMembership(colleague, ours,
                MembershipStatus.ACTIVE, MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.now()));
        ourPosting = posting(ours, "Ours");
        theirPosting = posting(theirs, "Theirs");
        ourApplication = application(ourPosting, ApplicationStatus.APPLIED);
        theirApplication = application(theirPosting, ApplicationStatus.APPLIED);
    }

    @AfterEach
    void tearDown() {
        for (Long id : List.of(ourApplication.getApplicationId(), theirApplication.getApplicationId(), unknown)) {
            auditEntries.deleteAll(entriesOf(AuditTarget.APPLICATION, id));
        }
        for (Long id : List.of(ourPosting.getJobPostId(), theirPosting.getJobPostId(), unknown)) {
            auditEntries.deleteAll(entriesOf(AuditTarget.POSTING, id));
        }
        for (Application application : List.of(ourApplication, theirApplication)) {
            applicationRepository.deleteById(application.getApplicationId());
            // The notices the recruiter's actions sent point at the applicant
            notificationRepository.deleteAll(notificationRepository.findByRecipientOrderByNotificationIdAsc(
                    application.getApplicant()));
            applicantRepository.deleteById(application.getApplicant().getUserId());
        }
        jobPostingRepository.deleteAll(List.of(ourPosting, theirPosting));
        membershipRepository.deleteAll(List.of(membership, colleagueMembership));
        recruiterRepository.delete(colleague);
        if (outsider != null) {
            recruiterRepository.delete(outsider);
        }
        organizationRepository.deleteAll(List.of(ours, theirs));
    }

    @Test
    void aPostingOfAnotherOrganizationIsNotFoundAndTheAttemptIsLogged() {
        Long id = theirPosting.getJobPostId();

        assertThrows(PostingNotFoundException.class, () -> service.viewPosting(RECRUITER, id));

        AuditEntry entry = onlyEntry(AuditTarget.POSTING, id);
        assertEquals(AuditOutcome.NOT_FOUND, entry.getOutcome());
        assertEquals(AuditAction.VIEW_POSTING, entry.getAction());
        assertEquals(RECRUITER, entry.getRecruiter().getEmail());
        assertEquals(ours.getOrganizationId(), entry.getOrganization().getOrganizationId());
        assertNotNull(entry.getOccurredAt());
    }

    @Test
    void anApplicationOfAnotherOrganizationIsNotFoundForEveryOperationAndEachAttemptIsLogged() {
        Long id = theirApplication.getApplicationId();

        assertThrows(ApplicationNotFoundException.class, () -> service.reviewApplication(RECRUITER, id));
        assertThrows(ApplicationNotFoundException.class, () -> service.resumeOf(RECRUITER, id));
        assertThrows(ApplicationNotFoundException.class,
                () -> service.advanceApplication(RECRUITER, id, ApplicationStatus.APPLIED, null));
        assertThrows(ApplicationNotFoundException.class,
                () -> service.rejectApplication(RECRUITER, id, ApplicationStatus.APPLIED, "Other", null));
        assertThrows(ApplicationNotFoundException.class, () -> service.recordInterview(RECRUITER, id,
                new InterviewDetails(LocalDateTime.now().plusDays(3), "Video", "Zoom", null)));
        assertThrows(ApplicationNotFoundException.class,
                () -> service.recordInterview(RECRUITER, id, 1L, InterviewOutcome.PASSED, null));

        List<AuditEntry> entries = entriesOf(AuditTarget.APPLICATION, id);
        assertEquals(List.of(AuditAction.REVIEW_APPLICATION, AuditAction.DOWNLOAD_RESUME, AuditAction.ADVANCE,
                AuditAction.REJECT, AuditAction.RECORD_INTERVIEW, AuditAction.RECORD_OUTCOME),
                entries.stream().map(AuditEntry::getAction).toList());
        assertEquals(List.of(AuditOutcome.NOT_FOUND), entries.stream().map(AuditEntry::getOutcome).distinct().toList());
        assertEquals(ApplicationStatus.APPLIED,
                applicationRepository.findById(id).orElseThrow().getApplicationStatus());
    }

    @Test
    void theOfferLetterOfAnApplicationOfAnotherOrganizationIsNotFoundAndTheAttemptIsLogged() {
        Long id = theirApplication.getApplicationId();

        assertThrows(ApplicationNotFoundException.class, () -> offerLetterService.forRecruiter(RECRUITER, id));

        AuditEntry entry = onlyEntry(AuditTarget.APPLICATION, id);
        assertEquals(AuditAction.DOWNLOAD_OFFER_LETTER, entry.getAction());
        assertEquals(AuditOutcome.NOT_FOUND, entry.getOutcome());
        assertEquals(RECRUITER, entry.getRecruiter().getEmail());
        assertEquals(ours.getOrganizationId(), entry.getOrganization().getOrganizationId());
    }

    @Test
    void anUnknownIdIsLoggedLikeAForeignOne() {
        assertThrows(PostingNotFoundException.class, () -> service.viewPosting(RECRUITER, unknown));
        assertThrows(ApplicationNotFoundException.class, () -> service.reviewApplication(RECRUITER, unknown));

        assertEquals(AuditOutcome.NOT_FOUND, onlyEntry(AuditTarget.POSTING, unknown).getOutcome());
        assertEquals(AuditOutcome.NOT_FOUND, onlyEntry(AuditTarget.APPLICATION, unknown).getOutcome());
    }

    @Test
    void theOfferLetterOfAnUnknownApplicationIsLoggedLikeAForeignOne() {
        assertThrows(ApplicationNotFoundException.class, () -> offerLetterService.forRecruiter(RECRUITER, unknown));

        AuditEntry entry = onlyEntry(AuditTarget.APPLICATION, unknown);
        assertEquals(AuditAction.DOWNLOAD_OFFER_LETTER, entry.getAction());
        assertEquals(AuditOutcome.NOT_FOUND, entry.getOutcome());
    }

    @Test
    void advancingIsLoggedAndAStaleAdvanceChangesNothingReportsTheCurrentStageAndIsLogged() {
        Long id = ourApplication.getApplicationId();

        service.advanceApplication(RECRUITER, id, ApplicationStatus.APPLIED, "Strong resume");
        ApplicationActionRefusedException stale = assertThrows(ApplicationActionRefusedException.class,
                () -> service.advanceApplication(RECRUITER, id, ApplicationStatus.APPLIED, null));

        assertEquals(ApplicationStatus.SCREENING, stale.getCurrentStage());
        assertEquals(ApplicationStatus.SCREENING,
                applicationRepository.findById(id).orElseThrow().getApplicationStatus());
        List<AuditEntry> entries = entriesOf(AuditTarget.APPLICATION, id);
        assertEquals(List.of(AuditOutcome.DONE, AuditOutcome.STALE_STAGE),
                entries.stream().map(AuditEntry::getOutcome).toList());
        assertEquals("Applied to Screening", entries.get(0).getDetail());
        assertEquals("At Screening", entries.get(1).getDetail());
        assertEquals(RECRUITER, entries.get(0).getRecruiter().getEmail());
        assertEquals(ours.getOrganizationId(), entries.get(0).getOrganization().getOrganizationId());
        assertNotNull(entries.get(0).getOccurredAt());
    }

    @Test
    void rejectingIsLoggedAndRejectingAWithdrawnApplicationIsLoggedAsStale() {
        Long id = ourApplication.getApplicationId();

        service.rejectApplication(RECRUITER, id, ApplicationStatus.APPLIED, "Other", "Thanks for applying");
        assertThrows(ApplicationActionRefusedException.class,
                () -> service.rejectApplication(RECRUITER, id, ApplicationStatus.APPLIED, "Other", null));

        List<AuditEntry> entries = entriesOf(AuditTarget.APPLICATION, id);
        assertEquals(List.of(AuditOutcome.DONE, AuditOutcome.STALE_STAGE),
                entries.stream().map(AuditEntry::getOutcome).toList());
        assertEquals(AuditAction.REJECT, entries.get(0).getAction());
        assertEquals("Other", entries.get(0).getDetail());
    }

    @Test
    void recordingAnInterviewAndItsOutcomeIsLogged() {
        Long id = ourApplication.getApplicationId();
        ourApplication.setApplicationStatus(ApplicationStatus.INTERVIEW);
        applicationRepository.save(ourApplication);

        service.recordInterview(RECRUITER, id, new InterviewDetails(LocalDateTime.now().plusDays(3), "Video", "Zoom", null));
        Long interviewId = service.reviewApplication(RECRUITER, id).interviews().get(0).getInterviewId();
        service.recordInterview(RECRUITER, id, interviewId, InterviewOutcome.PASSED, "Good fit");

        List<AuditEntry> entries = entriesOf(AuditTarget.APPLICATION, id);
        assertEquals(List.of(AuditAction.RECORD_INTERVIEW, AuditAction.RECORD_OUTCOME),
                entries.stream().map(AuditEntry::getAction).toList());
        assertEquals(List.of(AuditOutcome.DONE), entries.stream().map(AuditEntry::getOutcome).distinct().toList());
        assertEquals("Round 1", entries.get(0).getDetail());
        assertEquals("Round 1: Passed", entries.get(1).getDetail());
    }

    // NFR-UC14.4 with FR-UC14.10: of two recruiters who take up the same application, one moves it and the other
    // is told it has moved; both attempts are on record
    @Test
    void twoRecruitersAdvancingTheSameApplicationAtOnceMoveItOnceAndBothAreLogged() throws Exception {
        Long id = ourApplication.getApplicationId();
        CyclicBarrier startTogether = new CyclicBarrier(2);
        AtomicInteger moved = new AtomicInteger();
        AtomicInteger told = new AtomicInteger();
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            List<Callable<Void>> attempts = List.of(RECRUITER, colleague.getEmail()).stream()
                    .<Callable<Void>>map(email -> () -> {
                        startTogether.await();
                        try {
                            service.advanceApplication(email, id, ApplicationStatus.APPLIED, null);
                            moved.incrementAndGet();
                        } catch (ApplicationActionRefusedException expected) {
                            told.incrementAndGet();
                        }
                        return null;
                    }).toList();
            for (Future<Void> attempt : pool.invokeAll(attempts)) {
                attempt.get();
            }
        } finally {
            pool.shutdownNow();
        }

        assertEquals(1, moved.get());
        assertEquals(1, told.get());
        assertEquals(ApplicationStatus.SCREENING,
                applicationRepository.findById(id).orElseThrow().getApplicationStatus());
        List<AuditEntry> entries = entriesOf(AuditTarget.APPLICATION, id);
        assertEquals(List.of(AuditOutcome.DONE, AuditOutcome.STALE_STAGE), entries.stream()
                .map(AuditEntry::getOutcome).sorted().toList());
        assertNotEquals(entries.get(0).getRecruiter().getUserId(), entries.get(1).getRecruiter().getUserId());
    }

    @Test
    void aRecruiterWithNoActiveMembershipFindsNothingAndTheAttemptIsLoggedWithNoOrganization() {
        Recruiter newcomer = new Recruiter();
        newcomer.setFirstName("Noor");
        newcomer.setLastName("Haddad");
        newcomer.setEmail("noor-" + System.nanoTime() + "@example.com");
        newcomer.setAccountStatus(AccountStatus.ACTIVE);
        outsider = recruiterRepository.save(newcomer);
        Long postingId = ourPosting.getJobPostId();
        Long applicationId = ourApplication.getApplicationId();

        assertThrows(PostingNotFoundException.class, () -> service.viewPosting(outsider.getEmail(), postingId));
        assertThrows(ApplicationNotFoundException.class,
                () -> service.reviewApplication(outsider.getEmail(), applicationId));

        AuditEntry entry = onlyEntry(AuditTarget.POSTING, postingId);
        assertEquals(AuditOutcome.NOT_FOUND, entry.getOutcome());
        assertEquals(outsider.getEmail(), entry.getRecruiter().getEmail());
        assertNull(entry.getOrganization());
    }

    @Test
    void recordingAnInterviewOrAnOutcomeOnAnApplicationNotAtInterviewIsLoggedAsStale() {
        Long id = ourApplication.getApplicationId();

        ApplicationActionRefusedException arranging = assertThrows(ApplicationActionRefusedException.class,
                () -> service.recordInterview(RECRUITER, id,
                        new InterviewDetails(LocalDateTime.now().plusDays(3), "Video", "Zoom", null)));
        assertThrows(ApplicationActionRefusedException.class,
                () -> service.recordInterview(RECRUITER, id, 1L, InterviewOutcome.PASSED, null));

        assertEquals(ApplicationStatus.APPLIED, arranging.getCurrentStage());
        List<AuditEntry> entries = entriesOf(AuditTarget.APPLICATION, id);
        assertEquals(List.of(AuditAction.RECORD_INTERVIEW, AuditAction.RECORD_OUTCOME),
                entries.stream().map(AuditEntry::getAction).toList());
        assertEquals(List.of(AuditOutcome.STALE_STAGE),
                entries.stream().map(AuditEntry::getOutcome).distinct().toList());
        assertEquals("At Applied", entries.get(0).getDetail());
    }

    // SCRUM-291: a refused advance is on record too, though it is not a stale one (the recruiter saw the stage)
    @Test
    void advancingFromAStageWithNoNextStageIsRefusedAndLogged() {
        Long id = ourApplication.getApplicationId();
        ourApplication.setApplicationStatus(ApplicationStatus.INTERVIEW);
        applicationRepository.save(ourApplication);

        assertThrows(ApplicationActionRefusedException.class,
                () -> service.advanceApplication(RECRUITER, id, ApplicationStatus.INTERVIEW, null));

        AuditEntry entry = onlyEntry(AuditTarget.APPLICATION, id);
        assertEquals(AuditAction.ADVANCE, entry.getAction());
        assertEquals(AuditOutcome.REFUSED, entry.getOutcome());
        assertEquals("Cannot advance from Interview", entry.getDetail());
        assertEquals(RECRUITER, entry.getRecruiter().getEmail());
        assertEquals(ApplicationStatus.INTERVIEW,
                applicationRepository.findById(id).orElseThrow().getApplicationStatus());
    }

    @Test
    void advancingWithANoteThatIsTooLongIsRefusedAndLoggedWithoutTheNote() {
        Long id = ourApplication.getApplicationId();
        String note = "x".repeat(StatusHistoryEntry.NOTE_LIMIT + 1);

        assertThrows(StageNoteTooLongException.class,
                () -> service.advanceApplication(RECRUITER, id, ApplicationStatus.APPLIED, note));

        AuditEntry entry = onlyEntry(AuditTarget.APPLICATION, id);
        assertEquals(AuditAction.ADVANCE, entry.getAction());
        assertEquals(AuditOutcome.REFUSED, entry.getOutcome());
        assertEquals("Cannot advance from Applied: the note is longer than " + StatusHistoryEntry.NOTE_LIMIT
                + " characters", entry.getDetail());
        assertFalse(entry.getDetail().contains(note));
        assertEquals(ApplicationStatus.APPLIED,
                applicationRepository.findById(id).orElseThrow().getApplicationStatus());
    }

    private List<AuditEntry> entriesOf(AuditTarget type, Long id) {
        return auditEntries.findByTargetTypeAndTargetIdOrderByAuditEntryIdAsc(type, id);
    }

    private AuditEntry onlyEntry(AuditTarget type, Long id) {
        List<AuditEntry> entries = entriesOf(type, id);
        assertEquals(1, entries.size());
        return entries.get(0);
    }

    private JobPosting posting(Organization owner, String title) {
        JobPosting posting = new JobPosting();
        posting.setOrganization(owner);
        posting.setTitle(title);
        posting.setNumberOfOpenings(1);
        posting.setDatePosted(LocalDate.now());
        posting.setApplicationDeadline(LocalDate.now().plusDays(30));
        posting.setPostStatus(PostStatus.PUBLISHED);
        return jobPostingRepository.save(posting);
    }

    private Application application(JobPosting posting, ApplicationStatus status) {
        Applicant applicant = new Applicant();
        applicant.setFirstName("Audit");
        applicant.setLastName("Applicant");
        applicant.setEmail("audit-" + System.nanoTime() + "@example.com");
        applicant.setAccountStatus(AccountStatus.ACTIVE);
        Application application = new Application(applicantRepository.save(applicant), posting,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1L), LocalDate.now());
        application.setApplicationStatus(status);
        return applicationRepository.save(application);
    }
}
