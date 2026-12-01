package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.AuditAction;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.MembershipRequestType;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.NotificationStatus;
import baylor.csi5324.careerbridge.model.NotificationType;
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
import baylor.csi5324.careerbridge.repository.AuditEntryRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.OfferLetterRepository;
import baylor.csi5324.careerbridge.repository.NotificationRepository;
import baylor.csi5324.careerbridge.repository.OrganizationMembershipRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.mockito.InOrder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.inOrder;

// CO-15.1 extendOffer, CO-15.2 reviseOffer and the query behind UC-15 steps 1-3: extensions 1a, 1b, 2a, 2b, 5a,
// 5b, 7a; FR-UC15.*
@SpringBootTest
@Transactional
class RecruiterOfferServiceTest {

    private static final String RECRUITER = "riley.chen@example.com";

    @Autowired
    private RecruiterOfferService service;
    @MockitoSpyBean
    private JobPostingRepository jobPostingRepository;
    @MockitoSpyBean
    private ApplicationRepository applicationRepository;
    @Autowired
    private OfferLetterRepository offerLetterRepository;
    @Autowired
    private jakarta.persistence.EntityManager entityManager;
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
                MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.EPOCH));
        analyst = posting(organization, 2);
    }

    // ---- startOffer

    @Test
    void startOfferForAnInterviewedApplicationShowsTheFormWithTheDefaultDeadlineAndNoCurrentTerms() {
        Application application = interviewedWithPassedRound();

        OfferStart start = service.startOffer(RECRUITER, application.getApplicationId());

        assertEquals(OfferStart.Mode.EXTEND, start.mode());
        assertEquals("Data Analyst", start.jobTitle());
        assertEquals(organization.getName(), start.organizationName());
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
                today().plusDays(10), 3, null), start.currentTerms());
        assertTrue(start.warnings().isEmpty());
    }

    @Test
    void startOfferOfARevisionNamesTheCurrentLetterWithItsSize() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        OfferLetter letter = withLetter(application, "Offer.pdf");
        // The offer's file columns are formulas; a request starts with the offer read afresh
        entityManager.clear();

        OfferStart start = service.startOffer(RECRUITER, application.getApplicationId());

        assertEquals(new OfferStart.CurrentLetter("Offer.pdf", letter.getFileSize()), start.currentTerms().letter());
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


    // ---- extendOffer

    @Test
    void extendOfferWritesTheOfferMovesTheApplicationAndRecordsTheEntry() {
        Application application = interviewedWithPassedRound();
        Instant before = StageTime.before();

        OfferedApplication result = service.extendOffer(RECRUITER, application.getApplicationId(), terms());

        Offer offer = applicationRepository.findById(application.getApplicationId()).orElseThrow().getOffer();
        assertEquals(OfferStatus.PENDING, offer.getStatus());
        assertEquals(today(), offer.getDateExtended());
        assertEquals("95000 USD / year", offer.getSalary());
        assertEquals("Hybrid", offer.getTerms());
        assertEquals(today().plusDays(7), offer.getExpirationDate());
        assertEquals(today().plusDays(30), offer.getStartDate());
        assertEquals(1, offer.getRevision());
        assertNull(offer.getOfferLetterFileName());
        assertEquals(ApplicationStatus.OFFER, result.review().stage());
        assertEquals(offer, result.offer());
        var entry = result.review().history().get(result.review().history().size() - 1);
        assertEquals(ApplicationStatus.OFFER, entry.getStatus());
        assertEquals(today(), entry.getDate());
        StageTime.assertRecordedSince(before, entry);
        assertEquals("Riley", entry.getRecruiter().getFirstName());
    }

    @Test
    void extendOfferFormatsTheCompensationByPeriod() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        OfferedApplication result = service.extendOffer(RECRUITER, application.getApplicationId(),
                new OfferTerms(today().plusDays(30), new OfferTerms.Compensation(new BigDecimal("42.50"), "usd",
                        OfferTerms.Period.HOURLY), "  ", today().plusDays(7)));

        assertEquals("42.50 USD / hour", result.offer().getSalary());
        assertNull(result.offer().getTerms());
    }

    @Test
    void extendOfferWithALetterStoresThePdfForTheOffer() {
        Application application = interviewedWithPassedRound();
        byte[] pdf = pdf();

        OfferedApplication result = service.extendOffer(RECRUITER, application.getApplicationId(), terms(),
                LetterChange.attach("Offer.pdf", "application/pdf", pdf));

        OfferLetter letter = offerLetterRepository.findByOfferOfferId(result.offer().getOfferId()).orElseThrow();
        assertEquals("Offer.pdf", letter.getFileName());
        assertEquals(pdf.length, letter.getFileSize());
        assertArrayEquals(pdf, letter.getContent());
    }

    @Test
    void extendOfferRefusesALetterThatIsNotAPdfOrIsTooLargeAndSavesNothing() {
        Application application = interviewedWithPassedRound();
        Long id = application.getApplicationId();
        byte[] docx = {'P', 'K', 3, 4, 1, 2};
        List<LetterChange> bad = List.of(
                LetterChange.attach("Offer.pdf", "application/pdf", new byte[0]),
                LetterChange.attach("Offer.pdf", "application/pdf", docx),
                LetterChange.attach("Offer.docx", "application/pdf", pdf()),
                LetterChange.attach("Offer.pdf", "image/png", pdf()),
                LetterChange.attach("Offer.pdf", "application/pdf", oversizedPdf()));
        for (LetterChange letter : bad) {
            assertThrows(OfferTermsInvalidException.class, () -> service.extendOffer(RECRUITER, id, terms(), letter),
                    letter.fileName() + " " + letter.contentType() + " " + letter.content().length);
        }
        assertNull(application.getOffer());
        assertEquals(ApplicationStatus.INTERVIEW, application.getApplicationStatus());
        assertEquals(0, offerLetterRepository.count());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant()).isEmpty());
    }

    @Test
    void extendOfferHandsTheApplicantAPendingOfferNoticeAndAuditsIt() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);

        service.extendOffer(RECRUITER, application.getApplicationId(), terms());

        var notices = notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertEquals(1, notices.size());
        assertEquals(NotificationType.OFFER, notices.get(0).getType());
        assertEquals(NotificationStatus.PENDING, notices.get(0).getStatus());
        assertTrue(notices.get(0).getMessage().contains("Data Analyst"));
        assertAudit(AuditAction.EXTEND_OFFER, AuditOutcome.DONE, application);
    }

    @Test
    void extendOfferIsRefusedOutsideTheInterviewStageAndChangesNothing() {
        for (ApplicationStatus stage : List.of(ApplicationStatus.SCREENING, ApplicationStatus.WITHDRAWN,
                ApplicationStatus.REJECTED)) {
            Application application = applicationAt(stage);

            ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                    () -> service.extendOffer(RECRUITER, application.getApplicationId(), terms()));

            assertEquals(stage, refused.getCurrentStage());
            assertNull(application.getOffer());
            assertEquals(stage, application.getApplicationStatus());
            assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant())
                    .isEmpty());
        }
    }

    @Test
    void extendOfferIsRefusedWhenTheApplicationAlreadyHoldsAnOffer() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);

        assertThrows(ApplicationActionRefusedException.class,
                () -> service.extendOffer(RECRUITER, application.getApplicationId(), terms()));
    }

    @Test
    void extendOfferIsRefusedWhenThePostingIsFilledOrClosed() {
        JobPosting single = posting(organization, 1);
        applicationIn(single, ApplicationStatus.HIRED);
        Application filled = applicationIn(single, ApplicationStatus.INTERVIEW);
        assertThrows(ApplicationActionRefusedException.class,
                () -> service.extendOffer(RECRUITER, filled.getApplicationId(), terms()));

        JobPosting closed = posting(organization, 3);
        closed.setPostStatus(PostStatus.CLOSED);
        Application late = applicationIn(closed, ApplicationStatus.INTERVIEW);
        assertThrows(ApplicationActionRefusedException.class,
                () -> service.extendOffer(RECRUITER, late.getApplicationId(), terms()));
        assertNull(late.getOffer());
    }

    @Test
    void extendOfferRejectsMissingOrInvalidFieldsAndChangesNothing() {
        Application application = applicationAt(ApplicationStatus.INTERVIEW);
        Long id = application.getApplicationId();
        OfferTerms.Compensation pay = terms().compensation();
        LocalDate deadline = today().plusDays(7);
        LocalDate start = today().plusDays(30);
        List<OfferTerms> bad = List.of(
                new OfferTerms(null, pay, null, deadline),
                new OfferTerms(start, null, null, deadline),
                new OfferTerms(start, new OfferTerms.Compensation(null, "USD", OfferTerms.Period.YEARLY), null, deadline),
                new OfferTerms(start, new OfferTerms.Compensation(BigDecimal.ZERO, "USD", OfferTerms.Period.YEARLY),
                        null, deadline),
                new OfferTerms(start, new OfferTerms.Compensation(new BigDecimal("1"), " ", OfferTerms.Period.YEARLY),
                        null, deadline),
                new OfferTerms(start, new OfferTerms.Compensation(new BigDecimal("1"), "USD", null), null, deadline),
                new OfferTerms(start, pay, null, null),
                new OfferTerms(start, pay, null, today()),
                new OfferTerms(start, pay, null, today().minusDays(1)),
                new OfferTerms(deadline, pay, null, deadline),
                new OfferTerms(start, pay, "x".repeat(Offer.TERMS_LIMIT + 1), deadline));
        for (OfferTerms terms : bad) {
            assertThrows(OfferTermsInvalidException.class, () -> service.extendOffer(RECRUITER, id, terms), terms.toString());
        }
        assertNull(application.getOffer());
        assertEquals(ApplicationStatus.INTERVIEW, application.getApplicationStatus());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant()).isEmpty());
    }

    @Test
    void extendOfferAnswersNotFoundForAnotherOrganization() {
        Organization other = organizationRepository.save(new Organization("Other Org"));
        Application foreign = applicationIn(posting(other, 1), ApplicationStatus.INTERVIEW);

        assertThrows(ApplicationNotFoundException.class,
                () -> service.extendOffer(RECRUITER, foreign.getApplicationId(), terms()));
        assertNull(foreign.getOffer());
        assertEquals(1, auditEntryRepository.findAll().stream()
                .filter(entry -> entry.getOutcome() == AuditOutcome.NOT_FOUND).count());
    }

    @Test
    void extendOfferRefusalIsAuditedAsStaleStage() {
        Application application = applicationAt(ApplicationStatus.REJECTED);

        assertThrows(ApplicationActionRefusedException.class,
                () -> service.extendOffer(RECRUITER, application.getApplicationId(), terms()));

        assertAudit(AuditAction.EXTEND_OFFER, AuditOutcome.STALE_STAGE, application);
    }


    // ---- reviseOffer

    @Test
    void reviseOfferReplacesTheTermsRaisesTheRevisionAndRecordsTheEntry() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        int entries = application.getStatusHistory().size();
        Instant before = StageTime.before();

        OfferedApplication result = service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1);

        Offer offer = result.offer();
        assertEquals("95000 USD / year", offer.getSalary());
        assertEquals("Hybrid", offer.getTerms());
        assertEquals(today().plusDays(7), offer.getExpirationDate());
        assertEquals(today().plusDays(30), offer.getStartDate());
        assertEquals(2, offer.getRevision());
        assertEquals(OfferStatus.PENDING, offer.getStatus());
        assertEquals(ApplicationStatus.OFFER, result.review().stage());
        assertEquals(entries + 1, result.review().history().size());
        var entry = result.review().history().get(entries);
        assertEquals(ApplicationStatus.OFFER, entry.getStatus());
        assertEquals(today(), entry.getDate());
        assertEquals("Riley", entry.getRecruiter().getFirstName());
        assertEquals("Offer revised", entry.getNote());
        StageTime.assertRecordedSince(before, entry);
    }

    @Test
    void reviseOfferWithALetterAttachesItToAnOfferWithoutOne() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        byte[] pdf = pdf();

        OfferedApplication result = service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1,
                LetterChange.attach("Offer.pdf", "application/pdf", pdf));

        OfferLetter letter = offerLetterRepository.findByOfferOfferId(result.offer().getOfferId()).orElseThrow();
        assertEquals("Offer.pdf", letter.getFileName());
        assertArrayEquals(pdf, letter.getContent());
        assertEquals(2, result.offer().getRevision());
    }

    @Test
    void reviseOfferWithANewLetterReplacesTheOldOneAndDiscardsIt() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        withLetter(application, "Old.pdf");
        byte[] replacement = "%PDF-1.7\nthe revised letter".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1);

        OfferedApplication result = service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1,
                LetterChange.attach("Revised.pdf", "application/pdf", replacement));

        List<OfferLetter> letters = offerLetterRepository.findAll();
        assertEquals(1, letters.size());
        assertEquals("Revised.pdf", letters.get(0).getFileName());
        assertArrayEquals(replacement, letters.get(0).getContent());
        assertEquals(result.offer().getOfferId(), letters.get(0).getOffer().getOfferId());
    }

    @Test
    void reviseOfferCanRemoveTheLetterAndKeepsItWhenAskedNotToChangeIt() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        withLetter(application, "Old.pdf");

        service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1, LetterChange.keep());
        assertEquals(1, offerLetterRepository.count());
        assertEquals("Old.pdf", offerLetterRepository.findAll().get(0).getFileName());

        service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 2, LetterChange.remove());
        assertEquals(0, offerLetterRepository.count());
    }

    @Test
    void reviseOfferNamesTheLetterChangeInTheNoticeAndTheAuditEntry() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        Long id = application.getApplicationId();

        service.reviseOffer(RECRUITER, id, terms(), 1, LetterChange.attach("A.pdf", "application/pdf", pdf()));
        assertEquals("added", lastLetterWord(application));
        service.reviseOffer(RECRUITER, id, terms(), 2, LetterChange.attach("B.pdf", "application/pdf", pdf()));
        assertEquals("replaced", lastLetterWord(application));
        service.reviseOffer(RECRUITER, id, terms(), 3, LetterChange.remove());
        assertEquals("removed", lastLetterWord(application));
        service.reviseOffer(RECRUITER, id, terms(), 4, LetterChange.keep());
        var notices = notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertTrue(!notices.get(notices.size() - 1).getMessage().contains("offer letter"));

        var details = auditEntryRepository.findAll().stream()
                .filter(entry -> entry.getAction() == AuditAction.REVISE_OFFER).map(entry -> entry.getDetail()).toList();
        assertEquals(1, details.stream().filter(detail -> detail.contains("letter added")).count());
        assertEquals(1, details.stream().filter(detail -> detail.contains("letter replaced")).count());
        assertEquals(1, details.stream().filter(detail -> detail.contains("letter removed")).count());
    }

    @Test
    void reviseOfferRefusesABadLetterAndChangesNothing() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        OfferLetter old = withLetter(application, "Old.pdf");

        assertThrows(OfferTermsInvalidException.class, () -> service.reviseOffer(RECRUITER,
                application.getApplicationId(), terms(), 1,
                LetterChange.attach("Notes.docx", "application/pdf", pdf())));

        assertEquals(1, application.getOffer().getRevision());
        assertEquals(old.getOfferLetterId(), offerLetterRepository.findAll().get(0).getOfferLetterId());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant()).isEmpty());
    }

    @Test
    void reviseOfferHandsTheApplicantAPendingOfferRevisedNoticeAndAuditsIt() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);

        service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1);

        var notices = notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        assertEquals(1, notices.size());
        assertEquals(NotificationType.OFFER_REVISED, notices.get(0).getType());
        assertEquals(NotificationStatus.PENDING, notices.get(0).getStatus());
        assertAudit(AuditAction.REVISE_OFFER, AuditOutcome.DONE, application);
    }

    @Test
    void reviseOfferIsRefusedWhenTheOfferIsGoneOrAnswered() {
        Application withdrawn = applicationWithOffer(OfferStatus.PENDING, 1);
        withdrawn.setApplicationStatus(ApplicationStatus.WITHDRAWN);
        Application rejected = applicationWithOffer(OfferStatus.RESCINDED, 1);
        rejected.setApplicationStatus(ApplicationStatus.REJECTED);
        Application hired = applicationWithOffer(OfferStatus.ACCEPTED, 1);
        hired.setApplicationStatus(ApplicationStatus.HIRED);
        Application declined = applicationWithOffer(OfferStatus.DECLINED, 1);
        declined.setApplicationStatus(ApplicationStatus.OFFER_DECLINED);
        Application interview = applicationAt(ApplicationStatus.INTERVIEW);

        for (Application application : List.of(withdrawn, rejected, hired, declined, interview)) {
            ApplicationActionRefusedException refused = assertThrows(ApplicationActionRefusedException.class,
                    () -> service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1));
            assertEquals(application.getApplicationStatus(), refused.getCurrentStage());
        }
        assertEquals("90000 USD / year", hired.getOffer().getSalary());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(hired.getApplicant()).isEmpty());
    }

    // A transaction-bound test cannot interleave two recruiters, so the lock is checked by its order: the posting
    // before the application, as acceptOffer takes them, so the two never wait on each other.
    @Test
    void extendOfferLocksThePostingBeforeTheApplication() {
        Application application = interviewedWithPassedRound();

        service.extendOffer(RECRUITER, application.getApplicationId(), terms());

        InOrder order = inOrder(jobPostingRepository, applicationRepository);
        order.verify(jobPostingRepository).findByIdForUpdate(analyst.getJobPostId());
        order.verify(applicationRepository).findByIdForUpdate(application.getApplicationId());
    }

    @Test
    void reviseOfferLocksThePostingBeforeTheApplication() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);

        service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1);

        InOrder order = inOrder(jobPostingRepository, applicationRepository);
        order.verify(jobPostingRepository).findByIdForUpdate(analyst.getJobPostId());
        order.verify(applicationRepository).findByIdForUpdate(application.getApplicationId());
    }

    @Test
    void reviseOfferStillWorksWhenTheOtherOpeningsAreFilled() {
        JobPosting single = posting(organization, 1);
        applicationIn(single, ApplicationStatus.HIRED);
        Application held = applicationIn(single, ApplicationStatus.OFFER);
        Offer offer = new Offer(held, today().minusDays(1), today().plusDays(40), "90000 USD / year", "Remote",
                today().plusDays(10));
        held.setOffer(offer);
        applicationRepository.save(held);

        OfferedApplication result = service.reviseOffer(RECRUITER, held.getApplicationId(), terms(), 1);

        assertEquals(2, result.offer().getRevision());
    }

    @Test
    void reviseOfferIsRefusedWhenThePostingIsClosed() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        analyst.setPostStatus(PostStatus.CLOSED);

        assertThrows(ApplicationActionRefusedException.class,
                () -> service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1));
        assertEquals(1, application.getOffer().getRevision());
    }

    @Test
    void reviseOfferIsRefusedWhenTheRevisionShownIsNotTheCurrentOne() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 2);

        assertThrows(ApplicationActionRefusedException.class,
                () -> service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), 1));
        assertThrows(ApplicationActionRefusedException.class,
                () -> service.reviseOffer(RECRUITER, application.getApplicationId(), terms(), null));
        assertEquals(2, application.getOffer().getRevision());
        assertEquals("90000 USD / year", application.getOffer().getSalary());
    }

    @Test
    void reviseOfferRejectsAnInvalidDeadlineAndChangesNothing() {
        Application application = applicationWithOffer(OfferStatus.PENDING, 1);
        OfferTerms past = new OfferTerms(today().plusDays(30), terms().compensation(), null, today().minusDays(1));

        assertThrows(OfferTermsInvalidException.class,
                () -> service.reviseOffer(RECRUITER, application.getApplicationId(), past, 1));
        assertEquals(1, application.getOffer().getRevision());
        assertTrue(notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant()).isEmpty());
    }

    @Test
    void reviseOfferAnswersNotFoundForAnotherOrganization() {
        Organization other = organizationRepository.save(new Organization("Other Org"));
        Application foreign = applicationIn(posting(other, 1), ApplicationStatus.OFFER);

        assertThrows(ApplicationNotFoundException.class,
                () -> service.reviseOffer(RECRUITER, foreign.getApplicationId(), terms(), 1));
    }

    // ---- fixtures

    private static byte[] pdf() {
        return "%PDF-1.4\nan offer letter".getBytes(java.nio.charset.StandardCharsets.ISO_8859_1);
    }

    private static byte[] oversizedPdf() {
        byte[] content = new byte[OfferLetter.MAX_FILE_SIZE + 1];
        System.arraycopy(pdf(), 0, content, 0, pdf().length);
        return content;
    }

    private OfferTerms terms() {
        return new OfferTerms(today().plusDays(30), new OfferTerms.Compensation(new BigDecimal("95000"), "USD",
                OfferTerms.Period.YEARLY), "Hybrid", today().plusDays(7));
    }

    private void assertAudit(AuditAction action, AuditOutcome outcome, Application application) {
        assertTrue(auditEntryRepository.findAll().stream().anyMatch(entry -> entry.getAction() == action
                && entry.getOutcome() == outcome && entry.getTargetId().equals(application.getApplicationId())),
                "audit " + action + " " + outcome);
    }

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

    // "added", "replaced" or "removed": the word after "The offer letter was" in the last notice
    private String lastLetterWord(Application application) {
        var notices = notificationRepository.findByRecipientOrderByNotificationIdAsc(application.getApplicant());
        String message = notices.get(notices.size() - 1).getMessage();
        java.util.regex.Matcher found = java.util.regex.Pattern.compile("offer letter was (\\w+)").matcher(message);
        assertTrue(found.find(), message);
        return found.group(1);
    }

    private OfferLetter withLetter(Application application, String fileName) {
        applicationRepository.flush();
        return offerLetterRepository.saveAndFlush(new OfferLetter(application.getOffer(), fileName, pdf()));
    }

    private Application applicationWithOffer(OfferStatus offerStatus, int revision) {
        Application application = applicationAt(ApplicationStatus.OFFER);
        Offer offer = new Offer(application, today().minusDays(1), today().plusDays(40), "90000 USD / year",
                "Remote", today().plusDays(10));
        offer.setStatus(offerStatus);
        offer.setRevision(revision);
        application.setOffer(offer);
        return applicationRepository.save(application);
    }
}
