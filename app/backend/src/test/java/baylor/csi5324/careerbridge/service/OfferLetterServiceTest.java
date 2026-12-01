package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.MembershipRequestType;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferLetter;
import baylor.csi5324.careerbridge.model.OfferStatus;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.OrganizationMembership;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.OfferLetterRepository;
import baylor.csi5324.careerbridge.repository.OrganizationMembershipRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

// Downloading the offer letter of an application (UC-07 and UC-15; FR-UC07.12, NFR-UC15.2)
@SpringBootTest
@Transactional
class OfferLetterServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";

    @Autowired
    private OfferLetterService service;
    @Autowired
    private ApplicationRepository applicationRepository;
    @Autowired
    private OfferLetterRepository offerLetterRepository;
    @Autowired
    private JobPostingRepository jobPostingRepository;
    @Autowired
    private OrganizationRepository organizationRepository;
    @Autowired
    private ApplicantRepository applicantRepository;
    @Autowired
    private RecruiterRepository recruiterRepository;
    @Autowired
    private OrganizationMembershipRepository membershipRepository;
    @Autowired
    private Clock clock;

    private JobPosting analyst;

    @BeforeEach
    void replaceSampleData() {
        applicationRepository.deleteAll();
        jobPostingRepository.deleteAll();
        Organization organization = organizationRepository.save(new Organization("Letter Test Org"));
        Recruiter riley = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        membershipRepository.save(new OrganizationMembership(riley, organization, MembershipStatus.ACTIVE,
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.EPOCH));
        analyst = posting(organization);
    }

    // ---- forApplicant

    @Test
    void theApplicantWhoOwnsTheApplicationGetsTheLetterOfItsOffer() {
        Application application = applicationWithOffer(OfferStatus.PENDING);
        OfferLetter stored = withLetter(application, "offer.pdf");

        OfferLetter letter = service.forApplicant(application.getApplicant().getEmail(), application.getApplicationId());

        assertEquals(stored.getOfferLetterId(), letter.getOfferLetterId());
        assertEquals("offer.pdf", letter.getFileName());
        assertArrayEquals(pdf(), letter.getContent());
    }

    @Test
    void anotherApplicantIsToldTheApplicationDoesNotExist() {
        Application application = applicationWithOffer(OfferStatus.PENDING);
        withLetter(application, "offer.pdf");
        Applicant other = applicant();

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forApplicant(other.getEmail(), application.getApplicationId()));
    }

    @Test
    void anApplicationWithoutAnOfferHasNoLetterToRead() {
        Application application = applicationWithoutOffer();

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forApplicant(application.getApplicant().getEmail(), application.getApplicationId()));
    }

    @Test
    void anOfferWithoutALetterHasNoLetterToRead() {
        Application application = applicationWithOffer(OfferStatus.PENDING);

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forApplicant(application.getApplicant().getEmail(), application.getApplicationId()));
    }

    @ParameterizedTest
    @CsvSource({"ACCEPTED,HIRED", "DECLINED,OFFER_DECLINED", "EXPIRED,OFFER", "RESCINDED,REJECTED"})
    void theLetterStaysReadableAfterTheOfferIsSettled(OfferStatus offerStatus, ApplicationStatus stage) {
        Application application = applicationWithOffer(offerStatus, stage);
        OfferLetter stored = withLetter(application, "offer.pdf");

        OfferLetter letter = service.forApplicant(application.getApplicant().getEmail(), application.getApplicationId());

        assertEquals(stored.getOfferLetterId(), letter.getOfferLetterId());
    }

    // ---- forAdministrator

    @Test
    void anAdministratorGetsTheLetterOfAnyApplication() {
        Application application = applicationWithOffer(OfferStatus.PENDING);
        OfferLetter stored = withLetter(application, "offer.pdf");

        OfferLetter letter = service.forAdministrator(application.getApplicationId());

        assertEquals(stored.getOfferLetterId(), letter.getOfferLetterId());
    }

    @Test
    void anAdministratorIsToldWhenTheApplicationHasNoLetter() {
        Application application = applicationWithoutOffer();

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forAdministrator(application.getApplicationId()));
    }

    // ---- forRecruiter

    @Test
    void aRecruiterOfTheOrganizationGetsTheLetterOfItsOffer() {
        Application application = applicationWithOffer(OfferStatus.PENDING);
        OfferLetter stored = withLetter(application, "offer.pdf");

        OfferLetter letter = service.forRecruiter(RECRUITER, application.getApplicationId());

        assertEquals(stored.getOfferLetterId(), letter.getOfferLetterId());
    }

    @Test
    void aRecruiterOfAnotherOrganizationIsToldTheApplicationDoesNotExist() {
        analyst = posting(organizationRepository.save(new Organization("Other Letter Test Org")));
        Application application = applicationWithOffer(OfferStatus.PENDING);
        withLetter(application, "offer.pdf");

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forRecruiter(RECRUITER, application.getApplicationId()));
    }

    @Test
    void aRecruiterIsToldWhenTheApplicationHasNoOffer() {
        Application application = applicationWithoutOffer();

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forRecruiter(RECRUITER, application.getApplicationId()));
    }

    @Test
    void aRecruiterIsToldWhenTheOfferHasNoLetter() {
        Application application = applicationWithOffer(OfferStatus.PENDING);

        assertThrows(ApplicationNotFoundException.class,
                () -> service.forRecruiter(RECRUITER, application.getApplicationId()));
    }

    // ---- fixtures

    private static byte[] pdf() {
        return "%PDF-1.4\nan offer letter".getBytes(StandardCharsets.ISO_8859_1);
    }

    private JobPosting posting(Organization owner) {
        JobPosting posting = new JobPosting();
        posting.setOrganization(owner);
        posting.setTitle("Data Analyst");
        posting.setNumberOfOpenings(2);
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

    private Application applicationWithoutOffer() {
        Application application = new Application(applicant(), analyst,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), LocalDate.now(clock));
        return applicationRepository.save(application);
    }

    private Application applicationWithOffer(OfferStatus offerStatus) {
        return applicationWithOffer(offerStatus, ApplicationStatus.OFFER);
    }

    private Application applicationWithOffer(OfferStatus offerStatus, ApplicationStatus stage) {
        LocalDate today = LocalDate.now(clock);
        Application application = new Application(applicant(), analyst,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1024L), today);
        application.setApplicationStatus(stage);
        Offer offer = new Offer(application, today.minusDays(1), today.plusDays(40), "90000 USD / year",
                "Remote", today.plusDays(10));
        offer.setStatus(offerStatus);
        application.setOffer(offer);
        return applicationRepository.save(application);
    }

    private OfferLetter withLetter(Application application, String fileName) {
        applicationRepository.flush();
        return offerLetterRepository.saveAndFlush(new OfferLetter(application.getOffer(), fileName, pdf()));
    }
}
