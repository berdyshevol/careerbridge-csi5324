package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.AuditEntry;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.AuditTarget;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.MembershipRequestType;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.OrganizationMembership;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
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
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

// FR-UC14.8, CO-14.2 (extension 5d). Not @Transactional: every application is advanced in a transaction of its
// own, and a refusal is logged in another, so the data is committed and removed again in tearDown. It shares the
// context of RecruiterAuditLogTest: every context holds a pool of connections open on the one PostgreSQL of CI,
// which refuses clients past 100.
@SpringBootTest(properties = "careerbridge.recruiter-organization=Review Test Org")
class BatchAdvanceServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";

    @Autowired
    private BatchAdvance batchAdvance;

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

    private Organization ours;
    private OrganizationMembership membership;
    private JobPosting posting;
    private Application first;
    private Application second;
    private Organization theirs;
    private JobPosting theirPosting;
    private Application foreign;
    // Other tests leave committed rows for -1, so this one asks for an id of its own
    private final Long unknown = -System.nanoTime();

    @BeforeEach
    void commitAPostingWithTwoApplications() {
        ours = organizationRepository.save(new Organization("Review Test Org"));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membership = membershipRepository.save(new OrganizationMembership(riley, ours, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.EPOCH));
        posting = posting(ours);
        first = application(posting, ApplicationStatus.APPLIED);
        second = application(posting, ApplicationStatus.APPLIED);
        theirs = organizationRepository.save(new Organization("Batch Other Org " + System.nanoTime()));
        theirPosting = posting(theirs);
        foreign = application(theirPosting, ApplicationStatus.APPLIED);
    }

    @AfterEach
    void tearDown() {
        auditEntries.deleteAll(entriesOf(unknown));
        for (Application application : List.of(first, second, foreign)) {
            auditEntries.deleteAll(entriesOf(application.getApplicationId()));
            applicationRepository.deleteById(application.getApplicationId());
            // The notices the advance sent point at the applicant
            notificationRepository.deleteAll(notificationRepository.findByRecipientOrderByNotificationIdAsc(
                    application.getApplicant()));
            applicantRepository.deleteById(application.getApplicant().getUserId());
        }
        jobPostingRepository.deleteAll(List.of(posting, theirPosting));
        membershipRepository.delete(membership);
        organizationRepository.deleteAll(List.of(ours, theirs));
    }

    @Test
    void severalApplicationsAtTheSameStageAllMoveToTheNextOne() {
        List<BatchAdvance.Result> results = batchAdvance.advance(RECRUITER, List.of(
                new BatchAdvance.Item(first.getApplicationId(), ApplicationStatus.APPLIED),
                new BatchAdvance.Item(second.getApplicationId(), ApplicationStatus.APPLIED)));

        assertEquals(List.of(first.getApplicationId(), second.getApplicationId()),
                results.stream().map(BatchAdvance.Result::applicationId).toList());
        assertTrue(results.stream().allMatch(BatchAdvance.Result::moved));
        assertEquals(List.of(ApplicationStatus.SCREENING, ApplicationStatus.SCREENING),
                results.stream().map(BatchAdvance.Result::stage).toList());
        for (Application application : List.of(first, second)) {
            assertEquals(ApplicationStatus.SCREENING,
                    applicationRepository.findById(application.getApplicationId()).orElseThrow()
                            .getApplicationStatus());
            assertEquals(1, notificationRepository
                    .findByRecipientOrderByNotificationIdAsc(application.getApplicant()).size());
        }
    }

    @Test
    void anApplicationThatMovedOnIsReportedAtItsCurrentStageAndTheOthersStillMove() {
        batchAdvance.advance(RECRUITER, List.of(
                new BatchAdvance.Item(first.getApplicationId(), ApplicationStatus.APPLIED)));

        List<BatchAdvance.Result> results = batchAdvance.advance(RECRUITER, List.of(
                new BatchAdvance.Item(first.getApplicationId(), ApplicationStatus.APPLIED),
                new BatchAdvance.Item(second.getApplicationId(), ApplicationStatus.APPLIED)));

        BatchAdvance.Result stale = results.get(0);
        assertFalse(stale.moved());
        assertEquals(ApplicationStatus.SCREENING, stale.stage());
        assertEquals("This application is no longer at the Applied stage. It is at Screening.", stale.reason());
        assertTrue(results.get(1).moved());
        assertEquals(ApplicationStatus.SCREENING,
                applicationRepository.findById(second.getApplicationId()).orElseThrow().getApplicationStatus());
        assertEquals(List.of(AuditOutcome.DONE, AuditOutcome.STALE_STAGE),
                entriesOf(first.getApplicationId()).stream().map(AuditEntry::getOutcome).toList());
    }

    @Test
    void anApplicationThatCannotBeMovedFromItsStageIsReportedAndStaysWhereItIs() {
        Application interviewing = application(posting, ApplicationStatus.INTERVIEW);
        try {
            List<BatchAdvance.Result> results = batchAdvance.advance(RECRUITER, List.of(
                    new BatchAdvance.Item(interviewing.getApplicationId(), ApplicationStatus.INTERVIEW),
                    new BatchAdvance.Item(first.getApplicationId(), ApplicationStatus.APPLIED)));

            assertFalse(results.get(0).moved());
            assertEquals(ApplicationStatus.INTERVIEW, results.get(0).stage());
            assertTrue(results.get(1).moved());
            assertEquals(ApplicationStatus.INTERVIEW, applicationRepository
                    .findById(interviewing.getApplicationId()).orElseThrow().getApplicationStatus());
        } finally {
            auditEntries.deleteAll(entriesOf(interviewing.getApplicationId()));
            applicationRepository.deleteById(interviewing.getApplicationId());
            applicantRepository.deleteById(interviewing.getApplicant().getUserId());
        }
    }

    @Test
    void anApplicationOfAnotherOrganizationIsReportedLikeAnUnknownOneAndTheAttemptsAreLogged() {
        List<BatchAdvance.Result> results = batchAdvance.advance(RECRUITER, List.of(
                new BatchAdvance.Item(foreign.getApplicationId(), ApplicationStatus.APPLIED),
                new BatchAdvance.Item(unknown, ApplicationStatus.APPLIED),
                new BatchAdvance.Item(first.getApplicationId(), ApplicationStatus.APPLIED)));

        assertFalse(results.get(0).moved());
        assertFalse(results.get(1).moved());
        assertNull(results.get(0).stage());
        assertNull(results.get(1).stage());
        assertEquals(results.get(1).reason(), results.get(0).reason());
        assertTrue(results.get(2).moved());
        assertEquals(ApplicationStatus.APPLIED,
                applicationRepository.findById(foreign.getApplicationId()).orElseThrow().getApplicationStatus());
        assertEquals(List.of(AuditOutcome.NOT_FOUND),
                entriesOf(foreign.getApplicationId()).stream().map(AuditEntry::getOutcome).toList());
        assertEquals(List.of(AuditOutcome.NOT_FOUND),
                entriesOf(unknown).stream().map(AuditEntry::getOutcome).toList());
    }

    private List<AuditEntry> entriesOf(Long applicationId) {
        return auditEntries.findAll().stream()
                .filter(entry -> entry.getTargetType() == AuditTarget.APPLICATION
                        && applicationId.equals(entry.getTargetId()))
                .toList();
    }

    private JobPosting posting(Organization owner) {
        JobPosting created = new JobPosting();
        created.setOrganization(owner);
        created.setTitle("Batch " + System.nanoTime());
        created.setNumberOfOpenings(2);
        created.setDatePosted(LocalDate.now());
        created.setApplicationDeadline(LocalDate.now().plusDays(30));
        created.setPostStatus(PostStatus.PUBLISHED);
        return jobPostingRepository.save(created);
    }

    private Application application(JobPosting forPosting, ApplicationStatus status) {
        Applicant applicant = new Applicant();
        applicant.setFirstName("Batch");
        applicant.setLastName("Applicant");
        applicant.setEmail("batch-" + System.nanoTime() + "@example.com");
        applicant.setAccountStatus(AccountStatus.ACTIVE);
        Application created = new Application(applicantRepository.save(applicant), forPosting,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1L), LocalDate.now());
        created.setApplicationStatus(status);
        return applicationRepository.save(created);
    }
}
