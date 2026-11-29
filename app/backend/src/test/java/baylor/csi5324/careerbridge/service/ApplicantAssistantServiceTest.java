package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@Transactional
class ApplicantAssistantServiceTest {

    private static final Instant NOW = Instant.parse("2026-10-30T15:00:00Z");
    private static final String EMAIL = "assistant.tester@example.com";

    @Autowired
    private ApplicantRepository applicantRepository;

    @Autowired
    private ApplicationRepository applicationRepository;

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private OrganizationRepository organizationRepository;

    @Autowired
    private ApplicationService applicationService;

    private Applicant applicant;
    private Application offerApplication;

    @BeforeEach
    void setUp() {
        Organization org = organizationRepository.save(new Organization("Brazos Health " + System.nanoTime()));
        JobPosting interviewPosting = new JobPosting();
        interviewPosting.setOrganization(org);
        interviewPosting.setTitle("Backend Developer");
        interviewPosting.setLocation("Remote");
        interviewPosting.setEmploymentType("Full-time");
        interviewPosting.setNumberOfOpenings(1);
        interviewPosting.setDatePosted(LocalDate.of(2026, 10, 1));
        interviewPosting.setApplicationDeadline(LocalDate.of(2026, 12, 1));
        interviewPosting.setPostStatus(PostStatus.PUBLISHED);
        interviewPosting = jobPostingRepository.save(interviewPosting);

        JobPosting offerPosting = new JobPosting();
        offerPosting.setOrganization(org);
        offerPosting.setTitle("Data Analyst");
        offerPosting.setLocation("On-site");
        offerPosting.setEmploymentType("Full-time");
        offerPosting.setNumberOfOpenings(1);
        offerPosting.setDatePosted(LocalDate.of(2026, 10, 1));
        offerPosting.setApplicationDeadline(LocalDate.of(2026, 12, 1));
        offerPosting.setPostStatus(PostStatus.PUBLISHED);
        offerPosting = jobPostingRepository.save(offerPosting);

        applicant = new Applicant();
        applicant.setFirstName("Maya");
        applicant.setLastName("Patel");
        applicant.setEmail(EMAIL);
        applicant.setAccountStatus(AccountStatus.ACTIVE);
        applicant = applicantRepository.save(applicant);

        Application interviewApp = new Application(
                applicant,
                interviewPosting,
                new ResumeSnapshot("maya.pdf", "application/pdf", 1024L),
                LocalDate.of(2026, 10, 2));
        interviewApp.setApplicationStatus(ApplicationStatus.INTERVIEW);
        Interview interview = new Interview(
                interviewApp, 1, LocalDateTime.of(2026, 11, 2, 14, 0), "On-site", "1200 Austin Ave, Waco");
        // Recruiter-only fields must never appear in prompts or guided answers (A12)
        interview.setOutcome(InterviewOutcome.NOT_PASSED);
        interview.setNotes("TOP_SECRET_RECRUITER_NOTE");
        interviewApp.getInterviews().add(interview);
        applicationRepository.save(interviewApp);

        offerApplication = new Application(
                applicant,
                offerPosting,
                new ResumeSnapshot("maya.pdf", "application/pdf", 1024L),
                LocalDate.of(2026, 10, 1));
        offerApplication.setApplicationStatus(ApplicationStatus.OFFER);
        offerApplication.setOffer(new Offer(
                offerApplication,
                LocalDate.of(2026, 10, 28),
                LocalDate.of(2026, 12, 7),
                "$68,000 USD per year",
                "Hybrid after 90 days.",
                LocalDate.of(2026, 11, 5),
                "Offer.pdf"));
        offerApplication = applicationRepository.save(offerApplication);
    }

    @Test
    void usesBuiltInGuidedHelpWhenGeminiIsNotConfiguredAndNeverLeaksRecruiterNotes() {
        GeminiChatClient unconfigured = new GeminiChatClient() {
            @Override
            public boolean isConfigured() {
                return false;
            }

            @Override
            public Optional<String> generateReply(String systemInstruction, List<Turn> history, String userMessage) {
                return Optional.empty();
            }
        };
        ApplicantAssistantService service = new ApplicantAssistantService(
                applicantRepository, applicationRepository, applicationService, unconfigured, Clock.fixed(NOW, ZoneOffset.UTC));

        var statusReply = service.chat(EMAIL, "Summarize my applications", List.of());
        assertEquals("guided", statusReply.mode());
        assertTrue(statusReply.reply().contains("2 of 5 active application slots"));
        assertTrue(statusReply.reply().contains("Data Analyst"));
        assertTrue(statusReply.reply().contains("Backend Developer"));
        assertTrue(statusReply.links().stream().anyMatch(
                link -> link.href().equals("/applications/" + offerApplication.getApplicationId())));

        var interviewReply = service.chat(EMAIL, "When is my interview?", List.of());
        assertTrue(interviewReply.reply().contains("1200 Austin Ave, Waco"));
        assertFalse(interviewReply.reply().contains("NOT_PASSED"));
        assertFalse(interviewReply.reply().contains("TOP_SECRET_RECRUITER_NOTE"));

        var offerReply = service.chat(EMAIL, "Tell me about my offer", List.of());
        assertTrue(offerReply.reply().contains("$68,000 USD per year"));
        assertTrue(offerReply.reply().contains("Nov 5, 2026"));

        var withdrawReply = service.chat(EMAIL, "Can I withdraw?", List.of());
        assertTrue(withdrawReply.reply().contains("Backend Developer"));
        assertFalse(withdrawReply.reply().contains("Eligible to withdraw right now: Data Analyst"));
    }

    @Test
    void delegatesToGeminiWhenConfiguredAndExcludesRecruiterFieldsFromPrompt() {
        AtomicReference<String> capturedSystemPrompt = new AtomicReference<>();
        GeminiChatClient fakeGemini = new GeminiChatClient() {
            @Override
            public boolean isConfigured() {
                return true;
            }

            @Override
            public Optional<String> generateReply(String systemInstruction, List<Turn> history, String userMessage) {
                capturedSystemPrompt.set(systemInstruction);
                return Optional.of("Focus on your Data Analyst offer before Nov 5.");
            }
        };
        ApplicantAssistantService service = new ApplicantAssistantService(
                applicantRepository, applicationRepository, applicationService, fakeGemini, Clock.fixed(NOW, ZoneOffset.UTC));

        var reply = service.chat(EMAIL, "What should I do next?", List.of());
        assertEquals("gemini", reply.mode());
        assertEquals("Focus on your Data Analyst offer before Nov 5.", reply.reply());
        assertTrue(capturedSystemPrompt.get().contains("Data Analyst"));
        assertTrue(capturedSystemPrompt.get().contains("1200 Austin Ave, Waco"));
        assertFalse(capturedSystemPrompt.get().contains("NOT_PASSED"));
        assertFalse(capturedSystemPrompt.get().contains("TOP_SECRET_RECRUITER_NOTE"));
    }

    @Test
    void fallsBackToGuidedHelpIfGeminiReturnsEmptyAndRefusesBlankMessages() {
        GeminiChatClient failingGemini = new GeminiChatClient() {
            @Override
            public boolean isConfigured() {
                return true;
            }

            @Override
            public Optional<String> generateReply(String systemInstruction, List<Turn> history, String userMessage) {
                return Optional.empty();
            }
        };
        ApplicantAssistantService service = new ApplicantAssistantService(
                applicantRepository, applicationRepository, applicationService, failingGemini, Clock.fixed(NOW, ZoneOffset.UTC));

        var fallback = service.chat(EMAIL, "Summarize my applications", List.of());
        assertEquals("guided", fallback.mode());
        assertTrue(fallback.reply().contains("2 of 5 active application slots"));

        assertThrows(AssistantRefusedException.class, () -> service.chat(EMAIL, "   ", List.of()));
    }
}

