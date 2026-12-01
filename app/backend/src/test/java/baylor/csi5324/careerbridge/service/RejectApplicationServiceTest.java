package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.MembershipRequestType;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.Notification;
import baylor.csi5324.careerbridge.model.NotificationStatus;
import baylor.csi5324.careerbridge.model.NotificationType;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferStatus;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.OrganizationMembership;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.NotificationRepository;
import baylor.csi5324.careerbridge.repository.OrganizationMembershipRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

// CO-14.3 rejectApplication: UC-14 extensions 5a, 6a, 7a; FR-UC14.6, A18
@SpringBootTest
@Transactional
class RejectApplicationServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";
    private static final String REASON = "Another candidate was selected";

    @Autowired
    private RecruiterApplicationsService service;
    @Autowired
    private JobPostingRepository jobPostingRepository;
    @Autowired
    private ApplicationRepository applicationRepository;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private ApplicantRepository applicantRepository;
    @Autowired
    private RecruiterRepository recruiterRepository;
    @Autowired
    private OrganizationMembershipRepository membershipRepository;
    @Autowired
    private NotificationRepository notificationRepository;
    @Autowired
    private Clock clock;

    private Organization organization;
    private JobPosting analyst;

    @BeforeEach
    void replaceSampleData() {
        applicationRepository.deleteAll();
        jobPostingRepository.deleteAll();
        organization = organizationRepository.save(new Organization("Reject Test Org"));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membershipRepository.save(new OrganizationMembership(riley, organization, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.EPOCH));
        analyst = posting(organization);
    }

    @Test
    void rejectsAnApplicationAtEachActiveStageAndRecordsReasonDateRecruiterAndComment() {
        for (ApplicationStatus stage : List.of(ApplicationStatus.APPLIED, ApplicationStatus.SCREENING,
                ApplicationStatus.INTERVIEW, ApplicationStatus.OFFER)) {
            Application application = applicationAt(stage);
            Instant before = StageTime.before();

            ApplicationReview review = service.rejectApplication(RECRUITER, application.getApplicationId(),
                    stage, REASON, "  Thank you for your time.  ");

            assertEquals(ApplicationStatus.REJECTED, review.stage());
            Application saved = applicationRepository.findById(application.getApplicationId()).orElseThrow();
            assertEquals(ApplicationStatus.REJECTED, saved.getApplicationStatus());
            assertEquals(REASON, saved.getRejectionReason());
            assertEquals(stage, saved.getRejectedAtStage());
            var entry = review.history().get(review.history().size() - 1);
            assertEquals(ApplicationStatus.REJECTED, entry.getStatus());
            assertEquals(LocalDate.now(clock), entry.getDate());
            StageTime.assertRecordedSince(before, entry);
            assertEquals("Riley", entry.getRecruiter().getFirstName());
            assertEquals("Thank you for your time.", entry.getNote());
        }
    }

    @Test
    void rejectsWithoutAComment() {
        Application application = applicationAt(ApplicationStatus.APPLIED);

        ApplicationReview review = service.rejectApplication(RECRUITER, application.getApplicationId(),
                ApplicationStatus.APPLIED, "Other", "   ");

        assertNull(review.history().get(review.history().size() - 1).getNote());
    }

    @Test
    void freesTheApplicantsSlot() {
        Application application = applicationAt(ApplicationStatus.SCREENING);
        long before = applicationRepository.countByApplicantAndApplicationStatusIn(application.getApplicant(),
                ApplicationStatus.ACTIVE);

        service.rejectApplication(RECRUITER, application.getApplicationId(), ApplicationStatus.SCREENING,
                REASON, null);

        assertEquals(before - 1, applicationRepository.countByApplicantAndApplicationStatusIn(
                application.getApplicant(), ApplicationStatus.ACTIVE));
    }

    @Test
    void rescindsThePendingOfferWhenRejectingAtTheOfferStage() {
        Application application = applicationAt(ApplicationStatus.OFFER);
        Offer offer = new Offer(application, LocalDate.now(), LocalDate.now().plusDays(30), "$90,000", "Terms",
                LocalDate.now().plusDays(7));
        application.setOffer(offer);
        applicationRepository.save(application);

        service.rejectApplication(RECRUITER, application.getApplicationId(), ApplicationStatus.OFFER, REASON,
                null);

        assertEquals(OfferStatus.RESCINDED, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getOffer().getStatus());
    }

    @Test
    void handsTheApplicantAPendingRejectionNoticeWithTheReasonAndTheComment() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        service.rejectApplication(RECRUITER, application.getApplicationId(), ApplicationStatus.INTERVIEW, REASON,
                "Thank you for your time.");

        List<Notification> notices = notificationRepository
                .findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertEquals(1, notices.size());
        assertEquals(NotificationType.REJECTION, notices.get(0).getType());
        assertEquals(NotificationStatus.PENDING, notices.get(0).getStatus());
        assertTrue(notices.get(0).getMessage().contains("Data Analyst"));
        assertTrue(notices.get(0).getMessage().contains(REASON));
        assertTrue(notices.get(0).getMessage().contains("Thank you for your time."));
    }

    @Test
    void refusesAReasonOutsideTheFixedListAndChangesNothing() {
        Application application = applicationAt(ApplicationStatus.APPLIED);

        assertThrows(RejectionReasonInvalidException.class, () -> service.rejectApplication(RECRUITER,
                application.getApplicationId(), ApplicationStatus.APPLIED, "Posting closed", null));
        assertThrows(RejectionReasonInvalidException.class, () -> service.rejectApplication(RECRUITER,
                application.getApplicationId(), ApplicationStatus.APPLIED, null, null));
        assertEquals(ApplicationStatus.APPLIED, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getApplicationStatus());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant())
                .isEmpty());
    }

    @Test
    void refusesACommentLongerThanTheLimit() {
        Application application = applicationAt(ApplicationStatus.APPLIED);

        assertThrows(StageNoteTooLongException.class, () -> service.rejectApplication(RECRUITER,
                application.getApplicationId(), ApplicationStatus.APPLIED, REASON, "x".repeat(1001)));
    }

    @Test
    void refusesAScreenThatHasGoneStaleAndLeavesTheApplicationWhereItIs() {
        Application application = applicationAt(ApplicationStatus.SCREENING);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.rejectApplication(RECRUITER, application.getApplicationId(),
                        ApplicationStatus.APPLIED, REASON, null));

        assertEquals(ApplicationStatus.SCREENING, refused.getCurrentStage());
        assertEquals(ApplicationStatus.SCREENING, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getApplicationStatus());
    }

    @Test
    void refusesAnApplicationThatIsAlreadyRejectedBecauseTheRejectionIsFinal() {
        Application application = applicationAt(ApplicationStatus.REJECTED);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.rejectApplication(RECRUITER, application.getApplicationId(),
                        ApplicationStatus.REJECTED, REASON, null));

        assertEquals(ApplicationStatus.REJECTED, refused.getCurrentStage());
    }

    @Test
    void anotherOrganizationsApplicationOrAnUnknownOneIsNotFoundAndStaysWhereItIs() {
        Organization other = organizationRepository.save(new Organization("Someone Else"));
        Application application = applicationRepository.save(new Application(applicant(), posting(other),
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now()));

        assertThrows(ApplicationNotFoundException.class, () -> service.rejectApplication(RECRUITER,
                application.getApplicationId(), ApplicationStatus.APPLIED, REASON, null));
        assertThrows(ApplicationNotFoundException.class, () -> service.rejectApplication(RECRUITER,
                999_999_999L, ApplicationStatus.APPLIED, REASON, null));
        assertEquals(ApplicationStatus.APPLIED, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getApplicationStatus());
    }

    private JobPosting posting(Organization owner) {
        JobPosting posting = new JobPosting();
        posting.setOrganization(owner);
        posting.setTitle("Data Analyst");
        posting.setNumberOfOpenings(1);
        posting.setDatePosted(LocalDate.now());
        posting.setApplicationDeadline(LocalDate.now().plusDays(30));
        posting.setPostStatus(PostStatus.PUBLISHED);
        return jobPostingRepository.save(posting);
    }

    private Applicant applicant() {
        Applicant applicant = new Applicant();
        applicant.setFirstName("Jordan");
        applicant.setLastName("Lee");
        applicant.setEmail("jordan" + System.nanoTime() + "@example.com");
        applicant.setAccountStatus(AccountStatus.ACTIVE);
        return applicantRepository.save(applicant);
    }

    private Application applicationAt(ApplicationStatus status) {
        Application application = new Application(applicant(), analyst,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now());
        application.setApplicationStatus(status);
        // The history a real application has: one entry for each pipeline stage it passed through
        for (ApplicationStatus stage : List.of(ApplicationStatus.SCREENING, ApplicationStatus.INTERVIEW,
                ApplicationStatus.OFFER)) {
            if (status.ordinal() >= stage.ordinal() && status.isActive()) {
                application.getStatusHistory().add(new StatusHistoryEntry(stage, LocalDate.now(clock)));
            }
        }
        return applicationRepository.save(application);
    }
}
