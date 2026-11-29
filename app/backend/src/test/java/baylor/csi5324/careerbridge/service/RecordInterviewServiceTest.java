package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

// CO-14.4 recordInterview: UC-14 extensions 5c, 6a, 7a; FR-UC14.7, A12, A13
@SpringBootTest(properties = "careerbridge.recruiter-organization=Interview Test Org")
@Transactional
class RecordInterviewServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";
    private static final LocalDateTime WHEN = LocalDateTime.of(2026, 12, 3, 10, 0);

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
        organization = organizationRepository.save(new Organization("Interview Test Org"));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membershipRepository.save(new OrganizationMembership(riley, organization, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.now()));
        analyst = posting(organization);
    }

    @Test
    void recordsTheFirstRoundWithItsDateFormatLocationAndInterviewers() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        ApplicationReview review = service.recordInterview(RECRUITER, application.getApplicationId(),
                new InterviewDetails(WHEN, "Video call", "meet.example.com/jl", "Sam Ortiz, Dr. Lena Hart"));

        assertEquals(1, review.interviews().size());
        Interview round = review.interviews().get(0);
        assertEquals(1, round.getRoundNumber());
        assertEquals(WHEN, round.getScheduledTime());
        assertEquals("Video call", round.getFormat());
        assertEquals("meet.example.com/jl", round.getLocation());
        assertEquals("Sam Ortiz, Dr. Lena Hart", round.getInterviewers());
    }

    @Test
    void refusesAnApplicationThatIsNotAtTheInterviewStageAndShowsWhereItIs() {
        Application application = applicationAt(ApplicationStatus.SCREENING);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.recordInterview(RECRUITER, application.getApplicationId(), details()));

        assertEquals(ApplicationStatus.SCREENING, refused.getCurrentStage());
        assertTrue(applicationRepository.findById(application.getApplicationId()).orElseThrow()
                .getInterviews().isEmpty());
    }

    @Test
    void recordsASecondRoundAndRefusesAThirdBecauseAnApplicationHasAtMostTwo() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        service.recordInterview(RECRUITER, application.getApplicationId(), details());

        ApplicationReview second = service.recordInterview(RECRUITER, application.getApplicationId(), details());

        assertEquals(List.of(1, 2), second.interviews().stream().map(Interview::getRoundNumber).toList());
        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.recordInterview(RECRUITER, application.getApplicationId(), details()));
        assertEquals(ApplicationStatus.INTERVIEW, refused.getCurrentStage());
        assertEquals(2, applicationRepository.findById(application.getApplicationId()).orElseThrow()
                .getInterviews().size());
    }

    @Test
    void refusesAMissingOrTooLongFieldAndRecordsNothing() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        List<InterviewDetails> invalid = List.of(
                new InterviewDetails(null, "Video call", "meet.example.com/jl", "Sam Ortiz"),
                new InterviewDetails(WHEN, "  ", "meet.example.com/jl", "Sam Ortiz"),
                new InterviewDetails(WHEN, null, "meet.example.com/jl", "Sam Ortiz"),
                new InterviewDetails(WHEN, "Video call", " ", "Sam Ortiz"),
                new InterviewDetails(WHEN, "x".repeat(51), "meet.example.com/jl", "Sam Ortiz"),
                new InterviewDetails(WHEN, "Video call", "x".repeat(501), "Sam Ortiz"),
                new InterviewDetails(WHEN, "Video call", "meet.example.com/jl", "x".repeat(501)));

        for (InterviewDetails details : invalid) {
            assertThrows(InterviewDetailsInvalidException.class,
                    () -> service.recordInterview(RECRUITER, application.getApplicationId(), details));
        }
        assertTrue(applicationRepository.findById(application.getApplicationId()).orElseThrow()
                .getInterviews().isEmpty());
    }

    @Test
    void recordsARoundWithoutInterviewersBecauseTheyAreOptional() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        ApplicationReview review = service.recordInterview(RECRUITER, application.getApplicationId(),
                new InterviewDetails(WHEN, "Phone call", "+1 555 0100", "   "));

        assertNull(review.interviews().get(0).getInterviewers());
    }

    @Test
    void acceptsEachFieldAtExactlyItsLimit() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        service.recordInterview(RECRUITER, application.getApplicationId(),
                new InterviewDetails(WHEN, "f".repeat(50), "l".repeat(500), "i".repeat(500)));
        applicationRepository.flush();
        Interview arranged = applicationRepository.findById(application.getApplicationId()).orElseThrow()
                .getInterviews().get(0);
        service.recordInterview(RECRUITER, application.getApplicationId(), arranged.getInterviewId(),
                InterviewOutcome.PASSED, "n".repeat(2000));

        Interview round = applicationRepository.findById(application.getApplicationId()).orElseThrow()
                .getInterviews().get(0);
        assertEquals(50, round.getFormat().length());
        assertEquals(500, round.getLocation().length());
        assertEquals(500, round.getInterviewers().length());
        assertEquals(2000, round.getNotes().length());
    }

    @Test
    void handsTheApplicantAPendingNoticeWithWhenAndWhereButNotWhoInterviews() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        service.recordInterview(RECRUITER, application.getApplicationId(),
                new InterviewDetails(WHEN, "Video call", "meet.example.com/jl", "Sam Ortiz, Dr. Lena Hart"));

        List<Notification> notices = notificationRepository
                .findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertEquals(1, notices.size());
        assertEquals(NotificationType.INTERVIEW_DETAILS, notices.get(0).getType());
        assertEquals(NotificationStatus.PENDING, notices.get(0).getStatus());
        String message = notices.get(0).getMessage();
        for (String shown : List.of("Data Analyst", "round 1", "December 3, 2026", "10:00", "Video call",
                "meet.example.com/jl")) {
            assertTrue(message.contains(shown), shown + " is missing from: " + message);
        }
        assertFalse(message.contains("Ortiz"));
    }

    @Test
    void sendsNoNoticeWhenTheRecordIsRefused() {
        Application application = applicationAt(ApplicationStatus.SCREENING);

        assertThrows(ApplicationActionRefusedException.class,
                () -> service.recordInterview(RECRUITER, application.getApplicationId(), details()));

        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant())
                .isEmpty());
    }

    @Test
    void recordsTheOutcomeAndNotesOfARound() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Interview round = arrange(application);

        ApplicationReview review = service.recordInterview(RECRUITER, application.getApplicationId(),
                round.getInterviewId(), InterviewOutcome.PASSED, "  Strong SQL test.  ");

        Interview recorded = review.interviews().get(0);
        assertEquals(InterviewOutcome.PASSED, recorded.getOutcome());
        assertEquals("Strong SQL test.", recorded.getNotes());
    }

    @Test
    void sendsNoNoticeForAnOutcomeBecauseItIsForTheOrganizationOnly() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Interview round = arrange(application);

        service.recordInterview(RECRUITER, application.getApplicationId(), round.getInterviewId(),
                InterviewOutcome.NOT_PASSED, "Weak on SQL.");

        List<Notification> notices = notificationRepository
                .findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertEquals(1, notices.size());
        assertEquals(NotificationType.INTERVIEW_DETAILS, notices.get(0).getType());
        assertFalse(notices.get(0).getMessage().contains("Weak on SQL"));
    }

    @Test
    void refusesASecondOutcomeForTheSameRound() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Interview round = arrange(application);
        service.recordInterview(RECRUITER, application.getApplicationId(), round.getInterviewId(),
                InterviewOutcome.PASSED, null);

        assertThrows(ApplicationActionRefusedException.class, () -> service.recordInterview(RECRUITER,
                application.getApplicationId(), round.getInterviewId(), InterviewOutcome.NOT_PASSED, null));

        assertEquals(InterviewOutcome.PASSED, round.getOutcome());
    }

    @Test
    void refusesAMissingOutcomeOrNotesLongerThanTheLimit() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Interview round = arrange(application);

        assertThrows(InterviewDetailsInvalidException.class, () -> service.recordInterview(RECRUITER,
                application.getApplicationId(), round.getInterviewId(), null, null));
        assertThrows(InterviewDetailsInvalidException.class, () -> service.recordInterview(RECRUITER,
                application.getApplicationId(), round.getInterviewId(), InterviewOutcome.PASSED, "x".repeat(2001)));
        assertNull(round.getOutcome());
    }

    @Test
    void anInterviewOfAnotherApplicationIsNotFound() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Application other = applicationAt(ApplicationStatus.INTERVIEW);
        Interview othersRound = arrange(other);

        assertThrows(InterviewNotFoundException.class, () -> service.recordInterview(RECRUITER,
                application.getApplicationId(), othersRound.getInterviewId(), InterviewOutcome.PASSED, null));
        assertThrows(InterviewNotFoundException.class, () -> service.recordInterview(RECRUITER,
                application.getApplicationId(), 999_999_999L, InterviewOutcome.PASSED, null));
        assertNull(othersRound.getOutcome());
    }

    @Test
    void refusesAnOutcomeOnceTheApplicationHasLeftTheInterviewStage() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Interview round = arrange(application);
        application.setApplicationStatus(ApplicationStatus.OFFER);
        applicationRepository.save(application);

        ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                () -> service.recordInterview(RECRUITER, application.getApplicationId(), round.getInterviewId(),
                        InterviewOutcome.PASSED, null));

        assertEquals(ApplicationStatus.OFFER, refused.getCurrentStage());
    }

    @Test
    void anotherOrganizationsApplicationOrAnUnknownOneIsNotFoundAndGetsNoInterview() {
        Organization other = organizationRepository.save(new Organization("Someone Else"));
        Application application = applicationRepository.save(new Application(applicant(), posting(other),
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now()));
        application.setApplicationStatus(ApplicationStatus.INTERVIEW);

        assertThrows(ApplicationNotFoundException.class,
                () -> service.recordInterview(RECRUITER, application.getApplicationId(), details()));
        assertThrows(ApplicationNotFoundException.class,
                () -> service.recordInterview(RECRUITER, 999_999_999L, details()));
        assertTrue(application.getInterviews().isEmpty());
    }

    private Interview arrange(Application application) {
        ApplicationReview review = service.recordInterview(RECRUITER, application.getApplicationId(), details());
        applicationRepository.flush();
        return review.interviews().get(review.interviews().size() - 1);
    }

    private static InterviewDetails details() {
        return new InterviewDetails(WHEN, "Video call", "meet.example.com/jl", "Sam Ortiz");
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
