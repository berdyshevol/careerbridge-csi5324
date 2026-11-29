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
import jakarta.persistence.EntityManager;
import org.hibernate.Hibernate;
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

// CO-14.2 advanceApplication: UC-14 steps 5-7, extensions 5b, 6a, 7a; FR-UC14.3 to FR-UC14.5
@SpringBootTest(properties = "careerbridge.recruiter-organization=Advance Test Org")
@Transactional
class AdvanceApplicationServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";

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
    @Autowired
    private EntityManager entityManager;

    private Organization organization;
    private JobPosting analyst;

    @BeforeEach
    void replaceSampleData() {
        applicationRepository.deleteAll();
        jobPostingRepository.deleteAll();
        organization = organizationRepository.save(new Organization("Advance Test Org"));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membershipRepository.save(new OrganizationMembership(riley, organization, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.now()));
        analyst = posting(organization);
    }

    @Test
    void movesAnAppliedApplicationToScreeningAndRecordsTheStageDateRecruiterAndNote() {
        Application application = applicationAt(ApplicationStatus.APPLIED);

        ApplicationReview review = service.advanceApplication(RECRUITER, application.getApplicationId(),
                ApplicationStatus.APPLIED, "  Strong SQL test.  ");

        assertEquals(ApplicationStatus.SCREENING, review.stage());
        assertEquals(ApplicationStatus.SCREENING, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getApplicationStatus());
        var entry = review.history().get(review.history().size() - 1);
        assertEquals(ApplicationStatus.SCREENING, entry.getStatus());
        assertEquals(LocalDate.now(clock), entry.getDate());
        assertEquals("Riley", entry.getRecruiter().getFirstName());
        assertEquals("Strong SQL test.", entry.getNote());
    }

    @Test
    void movesAScreeningApplicationToInterviewWithoutANote() {
        Application application = applicationAt(ApplicationStatus.SCREENING);

        ApplicationReview review = service.advanceApplication(RECRUITER, application.getApplicationId(),
                ApplicationStatus.SCREENING, "   ");

        assertEquals(ApplicationStatus.INTERVIEW, review.stage());
        assertNull(review.history().get(review.history().size() - 1).getNote());
    }

    @Test
    void handsTheApplicantAPendingStageChangeNoticeWithoutTheNote() {
        Application application = applicationAt(ApplicationStatus.APPLIED);

        service.advanceApplication(RECRUITER, application.getApplicationId(), ApplicationStatus.APPLIED,
                "Internal only");

        List<Notification> notices = notificationRepository
                .findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertEquals(1, notices.size());
        assertEquals(NotificationType.STAGE_CHANGE, notices.get(0).getType());
        assertEquals(NotificationStatus.PENDING, notices.get(0).getStatus());
        assertEquals("Your application for Data Analyst moved to Screening.", notices.get(0).getMessage());
    }

    @Test
    void refusesToMoveAnInterviewApplicationBecauseItsNextStepIsAnOfferOrARejection() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.advanceApplication(RECRUITER, application.getApplicationId(),
                        ApplicationStatus.INTERVIEW, null));

        assertEquals(ApplicationStatus.INTERVIEW, refused.getCurrentStage());
        assertTrue(refused.getMessage().contains("pipeline is fixed and stage changes are final"));
        assertEquals(ApplicationStatus.INTERVIEW, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getApplicationStatus());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant())
                .isEmpty());
    }

    @Test
    void refusesAnApplicationThatIsNoLongerActiveAndSaysWhereItIs() {
        Application application = applicationAt(ApplicationStatus.REJECTED);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.advanceApplication(RECRUITER, application.getApplicationId(),
                        ApplicationStatus.REJECTED, null));

        assertEquals(ApplicationStatus.REJECTED, refused.getCurrentStage());
    }

    @Test
    void refusesAScreenThatHasGoneStaleAndLeavesTheApplicationWhereItIs() {
        Application application = applicationAt(ApplicationStatus.SCREENING);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.advanceApplication(RECRUITER, application.getApplicationId(),
                        ApplicationStatus.APPLIED, null));

        assertEquals(ApplicationStatus.SCREENING, refused.getCurrentStage());
        assertEquals(ApplicationStatus.SCREENING, applicationRepository.findById(application.getApplicationId())
                .orElseThrow().getApplicationStatus());
    }

    @Test
    void refusesANoteLongerThanTheLimit() {
        Application application = applicationAt(ApplicationStatus.APPLIED);

        assertThrows(StageNoteTooLongException.class, () -> service.advanceApplication(RECRUITER,
                application.getApplicationId(), ApplicationStatus.APPLIED, "x".repeat(1001)));
    }

    @Test
    void anotherOrganizationsApplicationOrAnUnknownOneIsNotFoundAndStaysWhereItIs() {
        Organization other = organizationRepository.save(new Organization("Someone Else"));
        JobPosting theirs = posting(other);
        Application application = applicationRepository.save(new Application(applicant(), theirs,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now()));

        assertThrows(ApplicationNotFoundException.class, () -> service.advanceApplication(RECRUITER,
                application.getApplicationId(), ApplicationStatus.APPLIED, null));
        assertThrows(ApplicationNotFoundException.class, () -> service.advanceApplication(RECRUITER,
                999_999_999L, ApplicationStatus.APPLIED, null));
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

    // The review is read after the service call has ended, so the recruiter of each stage change must come with it
    @Test
    void aReviewCarriesTheColleagueWhoMovedTheApplicationWithoutAnotherQuery() {
        Application application = applicationAt(ApplicationStatus.SCREENING);
        Recruiter casey = recruiterRepository.findByEmailIgnoreCase("recruiter1@example.com").orElseThrow();
        application.getStatusHistory().add(StatusHistoryEntry.advancedBy(ApplicationStatus.SCREENING,
                LocalDate.now(clock), casey, null));
        entityManager.flush();
        entityManager.clear();

        ApplicationReview review = service.reviewApplication(RECRUITER, application.getApplicationId());

        var entry = review.history().get(review.history().size() - 1);
        assertTrue(Hibernate.isInitialized(entry.getRecruiter()));
        assertEquals("Recruiter", entry.getRecruiter().getFirstName());
    }

    @Test
    void theAnswerToAMoveCarriesTheColleaguesEarlierChangesToo() {
        Application application = applicationAt(ApplicationStatus.SCREENING);
        Recruiter casey = recruiterRepository.findByEmailIgnoreCase("recruiter1@example.com").orElseThrow();
        application.getStatusHistory().add(StatusHistoryEntry.advancedBy(ApplicationStatus.SCREENING,
                LocalDate.now(clock), casey, null));
        entityManager.flush();
        entityManager.clear();

        ApplicationReview review = service.advanceApplication(RECRUITER, application.getApplicationId(),
                ApplicationStatus.SCREENING, null);

        review.history().forEach(entry -> assertTrue(Hibernate.isInitialized(entry.getRecruiter())));
    }

    private Application applicationAt(ApplicationStatus status) {
        Application application = new Application(applicant(), analyst,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now());
        application.setApplicationStatus(status);
        return applicationRepository.save(application);
    }
}
