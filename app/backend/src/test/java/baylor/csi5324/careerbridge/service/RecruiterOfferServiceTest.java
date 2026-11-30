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
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferStatus;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

// CO-15.1 extendOffer, CO-15.2 reviseOffer and the query behind UC-15 steps 1-3: extensions 1a, 1b, 2a, 2b, 5a,
// 5b, 7a; FR-UC15.*
@SpringBootTest(properties = "careerbridge.recruiter-organization=Offer Test Org")
@Transactional
class RecruiterOfferServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";

    @Autowired
    private RecruiterOfferService service;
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
    private AuditEntryRepository auditEntryRepository;
    @Autowired
    private Clock clock;

    private Organization organization;
    private JobPosting analyst;

    @BeforeEach
    void replaceSampleData() {
        applicationRepository.deleteAll();
        jobPostingRepository.deleteAll();
        auditEntryRepository.deleteAll();
        organization = organizationRepository.save(new Organization("Offer Test Org"));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membershipRepository.save(new OrganizationMembership(riley, organization, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.now()));
        analyst = posting(organization, 2);
    }

    // ---- startOffer

    @Test
    void startOfferForAnInterviewedApplicationShowsTheFormWithTheDefaultDeadlineAndNoCurrentTerms() {
        Application application = interviewedWithPassedRound();

        OfferStart start = service.startOffer(RECRUITER, application.getApplicationId());

        assertEquals(OfferStart.Mode.EXTEND, start.mode());
        assertEquals("Data Analyst", start.jobTitle());
        assertEquals(2, start.openings());
        assertEquals(0, start.acceptedOffers());
        assertEquals(0, start.outstandingOffers());
        assertTrue(start.warnings().isEmpty());
        assertNull(start.currentTerms());
        assertEquals(today().plusDays(7), start.defaultResponseDeadline());
    }

    @Test
    void startOfferWarnsWhenNoInterviewRoundWasPassed() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        OfferStart start = service.startOffer(RECRUITER, application.getApplicationId());

        assertEquals(List.of(OfferStart.Warning.NO_PASSED_INTERVIEW), start.warnings());
    }

    @Test
    void startOfferCountsAcceptedAndOutstandingOffersAndWarnsWhenThePostingWouldFill() {
        applicationAt(ApplicationStatus.HIRED);
        applicationWithOffer(OfferStatus.PENDING, 1);
        Application application = interviewedWithPassedRound();

        OfferStart start = service.startOffer(RECRUITER, application.getApplicationId());

        assertEquals(1, start.acceptedOffers());
        assertEquals(1, start.outstandingOffers());
        assertEquals(List.of(OfferStart.Warning.POSTING_WOULD_FILL), start.warnings());
    }

    @Test
    void startOfferOfAnUnansweredOfferIsReviseModeWithTheCurrentTerms() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 3);

        OfferStart start = service.startOffer(RECRUITER, application.getApplicationId());

        assertEquals(OfferStart.Mode.REVISE, start.mode());
        assertEquals(new OfferStart.CurrentTerms(today().plusDays(40), "90000 USD / year", "Remote",
                today().plusDays(10), 3), start.currentTerms());
        assertTrue(start.warnings().isEmpty());
    }

    @Test
    void startOfferIsRefusedOutsideTheInterviewStageAndWhenTheOfferIsAnswered() {
        ApplicationActionRefusedException early = assertThrows(ApplicationActionRefusedException.class,
                () -> service.startOffer(RECRUITER, applicationAt(ApplicationStatus.SCREENING).getApplicationId()));
        assertEquals(ApplicationStatus.SCREENING, early.getCurrentStage());

        Application hired = applicationWithOffer(OfferStatus.ACCEPTED, 1);
        hired.setApplicationStatus(ApplicationStatus.HIRED);
        assertThrows(ApplicationActionRefusedException.class,
                () -> service.startOffer(RECRUITER, hired.getApplicationId()));
    }

    @Test
    void startOfferAnswersNotFoundForAnotherOrganizationAndAnUnknownId() {
        Organization other = organizationRepository.save(new Organization("Other Org"));
        Application foreign = applicationIn(posting(other, 1), ApplicationStatus.INTERVIEW);

        assertThrows(ApplicationNotFoundException.class,
                () -> service.startOffer(RECRUITER, foreign.getApplicationId()));
        assertThrows(ApplicationNotFoundException.class, () -> service.startOffer(RECRUITER, -1L));
    }

    // ---- fixtures

    private LocalDate today() {
        return LocalDate.now(clock);
    }

    private JobPosting posting(Organization owner, int openings) {
        JobPosting posting = new JobPosting();
        posting.setOrganization(owner);
        posting.setTitle("Data Analyst");
        posting.setNumberOfOpenings(openings);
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
        return applicationIn(analyst, status);
    }

    private Application applicationIn(JobPosting posting, ApplicationStatus status) {
        Application application = new Application(applicant(), posting,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now());
        application.setApplicationStatus(status);
        return applicationRepository.save(application);
    }

    private Application interviewedWithPassedRound() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Interview round = new Interview(application, 1, LocalDateTime.now().minusDays(1), "Video", "Zoom", null);
        round.setOutcome(InterviewOutcome.PASSED);
        application.getInterviews().add(round);
        return applicationRepository.save(application);
    }

    private Application applicationWithOffer(OfferStatus offerStatus, int revision) {
        Application application = applicationAt(ApplicationStatus.OFFER);
        Offer offer = new Offer(application, today().minusDays(1), today().plusDays(40), "90000 USD / year",
                "Remote", today().plusDays(10), null);
        offer.setStatus(offerStatus);
        offer.setRevision(revision);
        application.setOffer(offer);
        return applicationRepository.save(application);
    }
}
