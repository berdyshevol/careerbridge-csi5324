package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.OfferStatus;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

// ADR-0016: read-only applicant assistant grounded strictly in the logged-in applicant's own non-private data
@Service
public class ApplicantAssistantService {

    public static final int MAX_MESSAGE_LENGTH = 1000;
    private static final int MAX_HISTORY_TURNS = 8;
    private static final DateTimeFormatter DATE_FORMAT = DateTimeFormatter.ofPattern("MMM d, yyyy", Locale.US);
    private static final DateTimeFormatter DATE_TIME_FORMAT =
            DateTimeFormatter.ofPattern("EEE, MMM d 'at' HH:mm", Locale.US);

    public record AssistantLink(String label, String href) {
    }

    public record AssistantReply(String reply, String mode, List<AssistantLink> links) {
    }

    private final ApplicantRepository applicantRepository;
    private final ApplicationRepository applicationRepository;
    private final ApplicationService applicationService;
    private final GeminiChatClient geminiChatClient;
    private final Clock clock;

    public ApplicantAssistantService(ApplicantRepository applicantRepository,
                                     ApplicationRepository applicationRepository,
                                     ApplicationService applicationService,
                                     GeminiChatClient geminiChatClient,
                                     Clock clock) {
        this.applicantRepository = applicantRepository;
        this.applicationRepository = applicationRepository;
        this.applicationService = applicationService;
        this.geminiChatClient = geminiChatClient;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public AssistantReply chat(String applicantEmail, String rawMessage, List<GeminiChatClient.Turn> rawHistory) {
        String message = rawMessage == null ? "" : rawMessage.trim();
        if (message.isEmpty()) {
            throw new AssistantRefusedException("Enter a question for the assistant.");
        }
        if (message.length() > MAX_MESSAGE_LENGTH) {
            message = message.substring(0, MAX_MESSAGE_LENGTH);
        }

        Applicant applicant = applicantRepository.findByEmailIgnoreCase(applicantEmail)
                .orElseThrow(() -> new AccountGoneException(applicantEmail));
        ApplicantApplications applications = applicationService.viewApplications(applicantEmail);
        // Fetch interviews through the repository; recruiter outcomes and notes are never read (A12)
        for (Application application : applications.applications()) {
            applicationRepository.withInterviews(application);
        }

        Instant now = clock.instant();
        List<GeminiChatClient.Turn> history = sanitizeHistory(rawHistory);
        List<AssistantLink> links = suggestedLinks(applicant, applications, now);

        if (geminiChatClient.isConfigured()) {
            String systemInstruction = buildSystemInstruction(applicant, applications, now);
            var aiReply = geminiChatClient.generateReply(systemInstruction, history, message);
            if (aiReply.isPresent()) {
                return new AssistantReply(aiReply.get(), "gemini", links);
            }
        }

        return new AssistantReply(builtInReply(applicant, applications, message, now), "guided", links);
    }

    private static List<GeminiChatClient.Turn> sanitizeHistory(List<GeminiChatClient.Turn> rawHistory) {
        if (rawHistory == null || rawHistory.isEmpty()) {
            return List.of();
        }
        List<GeminiChatClient.Turn> cleaned = new ArrayList<>();
        for (GeminiChatClient.Turn turn : rawHistory) {
            if (turn == null || turn.content() == null || turn.content().isBlank()) {
                continue;
            }
            String role = "assistant".equalsIgnoreCase(turn.role()) ? "assistant" : "user";
            String content = turn.content().trim();
            if (content.length() > MAX_MESSAGE_LENGTH) {
                content = content.substring(0, MAX_MESSAGE_LENGTH);
            }
            cleaned.add(new GeminiChatClient.Turn(role, content));
        }
        if (cleaned.size() <= MAX_HISTORY_TURNS) {
            return cleaned;
        }
        return cleaned.subList(cleaned.size() - MAX_HISTORY_TURNS, cleaned.size());
    }

    private String buildSystemInstruction(Applicant applicant, ApplicantApplications apps, Instant now) {
        StringBuilder sb = new StringBuilder();
        sb.append("You are the CareerBridge Applicant Help Assistant. Give concise, friendly, accurate help ")
                .append("based ONLY on CareerBridge's rules and the logged-in applicant's context below.\n")
                .append("Rules:\n")
                .append("- Fixed pipeline (BR-8): Applied -> Screening -> Interview -> Offer -> Hired.\n")
                .append("- Active application limit (BR-4): at most 5 active applications (Applied, Screening, Interview, Offer).\n")
                .append("- Submitted applications cannot be edited (BR-5); applicants may withdraw only in Applied, Screening, or Interview.\n")
                .append("- Withdrawing is final, frees one active slot, and blocks reapplying to the same posting (A5).\n")
                .append("- At the Offer stage, applicants cannot withdraw; they use Accept offer or Decline on the application page (UC-07). Both choices are final.\n")
                .append("- Never fabricate application data, never claim you performed an action, and always guide the applicant to use the page buttons.\n\n")
                .append("Applicant context:\n")
                .append("- Name: ").append(applicant.getFirstName()).append("\n")
                .append("- Resume on file: ").append(applicant.getResume() != null
                        ? applicant.getResume().getFileName() : "None yet (required to apply)").append("\n")
                .append("- Active applications: ").append(apps.activeApplicationCount())
                .append(" of ").append(apps.applicationLimit()).append("\n");

        if (apps.applications().isEmpty()) {
            sb.append("- Applications: none submitted yet.\n");
        } else {
            sb.append("- Applications:\n");
            for (Application app : apps.applications()) {
                var posting = app.getJobPosting();
                sb.append("  * ").append(posting.getTitle())
                        .append(" at ").append(posting.getOrganization().getName())
                        .append(" | Stage: ").append(app.getApplicationStatus().getLabel())
                        .append(" | Applied: ").append(DATE_FORMAT.format(app.getDateApplied()));
                if (app.getRejectionReason() != null) {
                    sb.append(" | Rejection reason: ").append(app.getRejectionReason());
                }
                for (Interview interview : app.getInterviews()) {
                    sb.append(" | Interview round ").append(interview.getRoundNumber())
                            .append(": ").append(DATE_TIME_FORMAT.format(interview.getScheduledTime()))
                            .append(" (").append(interview.getFormat()).append(", ")
                            .append(interview.getLocation()).append(")");
                }
                Offer offer = app.getOffer();
                if (offer != null && app.getApplicationStatus() == ApplicationStatus.OFFER) {
                    boolean expired = offer.isExpired(now, posting.getOrganization().getZoneId());
                    sb.append(" | Offer: ").append(offer.getSalary())
                            .append(", starts ").append(DATE_FORMAT.format(offer.getStartDate()))
                            .append(", respond by ").append(DATE_FORMAT.format(offer.getExpirationDate()))
                            .append(expired ? " (EXPIRED)" : " (OPEN)");
                }
                sb.append("\n");
            }
        }
        return sb.toString();
    }

    private String builtInReply(Applicant applicant, ApplicantApplications apps, String message, Instant now) {
        String q = message.toLowerCase(Locale.US);

        if (containsAny(q, "offer", "accept", "decline", "salary", "compensation", "deadline")) {
            return offerGuidance(apps, now);
        }
        if (containsAny(q, "withdraw", "cancel", "edit", "reapply", "remove")) {
            return withdrawalGuidance(apps);
        }
        if (containsAny(q, "interview", "schedule", "meeting", "outcome", "notes")) {
            return interviewGuidance(apps);
        }
        if (containsAny(q, "resume", "cv", "profile", "upload", "apply", "how to")) {
            return profileAndApplyGuidance(applicant, apps);
        }
        if (containsAny(q, "status", "summary", "summarize", "slot", "active", "application", "track", "stage")) {
            return statusSummary(applicant, apps, now);
        }

        return "Hi " + applicant.getFirstName() + "! I can help you track your applications (you currently have "
                + apps.activeApplicationCount() + " of " + apps.applicationLimit()
                + " active slots used), check scheduled interviews, explain withdrawal rules, or review open offers. "
                + "Try asking: \"Summarize my applications\", \"When is my next interview?\", "
                + "\"How does withdrawing work?\", or \"Review my open offer\".";
    }

    private String statusSummary(Applicant applicant, ApplicantApplications apps, Instant now) {
        if (apps.applications().isEmpty()) {
            String resumeNote = applicant.getResume() == null
                    ? " Upload a PDF or DOCX resume in Profile first, then browse open jobs to apply."
                    : " Your resume (" + applicant.getResume().getFileName() + ") is ready—visit Find jobs to apply.";
            return "You haven't submitted any applications yet (0 of " + apps.applicationLimit()
                    + " active slots used)." + resumeNote;
        }
        StringBuilder sb = new StringBuilder();
        sb.append("You are using ").append(apps.activeApplicationCount())
                .append(" of ").append(apps.applicationLimit()).append(" active application slots.");
        long remaining = apps.applicationLimit() - apps.activeApplicationCount();
        sb.append(" You have ").append(remaining).append(remaining == 1 ? " slot" : " slots").append(" free.\n");
        for (Application app : apps.applications()) {
            sb.append("• ").append(app.getJobPosting().getTitle())
                    .append(" (").append(app.getJobPosting().getOrganization().getName()).append("): ")
                    .append(app.getApplicationStatus().getLabel());
            Offer offer = app.getOffer();
            if (app.getApplicationStatus() == ApplicationStatus.OFFER && offer != null) {
                boolean expired = offer.isExpired(now, app.getJobPosting().getOrganization().getZoneId());
                sb.append(expired
                        ? " — deadline passed"
                        : " — respond by " + DATE_FORMAT.format(offer.getExpirationDate()));
            }
            sb.append("\n");
        }
        return sb.toString().trim();
    }

    private String interviewGuidance(ApplicantApplications apps) {
        List<String> lines = new ArrayList<>();
        for (Application app : apps.applications()) {
            app.getInterviews().stream()
                    .sorted(Comparator.comparing(Interview::getScheduledTime))
                    .forEach(interview -> lines.add("• " + app.getJobPosting().getTitle() + " (Round "
                            + interview.getRoundNumber() + "): "
                            + DATE_TIME_FORMAT.format(interview.getScheduledTime()) + " · "
                            + interview.getFormat() + ", " + interview.getLocation()));
        }
        if (lines.isEmpty()) {
            return "You don't have any scheduled interviews recorded yet. Once a recruiter schedules one, "
                    + "its date, time, format, and location will appear in your application's Stage history "
                    + "(recruiter outcomes and internal notes stay private).";
        }
        return "Here are your recorded interview details:\n" + String.join("\n", lines)
                + "\nRecruiter interview outcomes and internal notes are kept private.";
    }

    private String withdrawalGuidance(ApplicantApplications apps) {
        List<Application> withdrawable = apps.applications().stream()
                .filter(Application::isWithdrawable)
                .toList();
        StringBuilder sb = new StringBuilder();
        sb.append("Submitted applications cannot be edited—you can only withdraw while an application is in ")
                .append("Applied, Screening, or Interview. Withdrawing is final, frees one of your 5 active slots, ")
                .append("and prevents reapplying to the same posting. At the Offer stage, use Decline instead.");
        if (withdrawable.isEmpty()) {
            sb.append("\nYou currently have no applications eligible for withdrawal.");
        } else {
            sb.append("\nEligible to withdraw right now: ")
                    .append(String.join(", ", withdrawable.stream()
                            .map(a -> a.getJobPosting().getTitle() + " (" + a.getApplicationStatus().getLabel() + ")")
                            .toList()))
                    .append(". Open the application and choose Withdraw application.");
        }
        return sb.toString();
    }

    private String offerGuidance(ApplicantApplications apps, Instant now) {
        List<Application> offers = apps.applications().stream()
                .filter(a -> a.getApplicationStatus() == ApplicationStatus.OFFER && a.getOffer() != null)
                .toList();
        if (offers.isEmpty()) {
            return "You don't have an open job offer right now. When an employer extends one, it appears directly "
                    + "on that application's page with full terms, a response deadline, and Accept or Decline buttons. "
                    + "Both choices are final, and declining frees your active slot.";
        }
        StringBuilder sb = new StringBuilder();
        for (Application app : offers) {
            Offer offer = app.getOffer();
            boolean expired = offer.isExpired(now, app.getJobPosting().getOrganization().getZoneId());
            sb.append("• ").append(app.getJobPosting().getTitle())
                    .append(" at ").append(app.getJobPosting().getOrganization().getName())
                    .append(": ").append(offer.getSalary())
                    .append(", start date ").append(DATE_FORMAT.format(offer.getStartDate()))
                    .append(expired
                            ? " (response deadline passed on " + DATE_FORMAT.format(offer.getExpirationDate())
                                    + "; this offer can no longer be accepted)."
                            : ", respond by " + DATE_FORMAT.format(offer.getExpirationDate()) + ".");
            sb.append("\n");
        }
        sb.append("Accepting moves your application to Hired (and closes the posting if it fills the last opening). ")
                .append("Declining moves it to Offer Declined and frees one active slot. Both choices are final.");
        return sb.toString().trim();
    }

    private String profileAndApplyGuidance(Applicant applicant, ApplicantApplications apps) {
        String resumeStatus = applicant.getResume() != null
                ? "Your resume (" + applicant.getResume().getFileName() + ") is on file—replacing it later only affects future applications, not ones already submitted."
                : "You don't have a resume on file yet. Upload a PDF or DOCX (up to 5 MB) on your Profile page before applying.";
        return resumeStatus + " You are currently using " + apps.activeApplicationCount()
                + " of " + apps.applicationLimit() + " active application slots.";
    }

    private static List<AssistantLink> suggestedLinks(Applicant applicant, ApplicantApplications apps, Instant now) {
        List<AssistantLink> links = new ArrayList<>();
        apps.applications().stream()
                .filter(a -> a.getApplicationStatus() == ApplicationStatus.OFFER
                        && a.getOffer() != null
                        && a.getOffer().getStatus() == OfferStatus.PENDING
                        && !a.getOffer().isExpired(now, a.getJobPosting().getOrganization().getZoneId()))
                .findFirst()
                .ifPresent(offerApp -> links.add(new AssistantLink(
                        "Review " + offerApp.getJobPosting().getTitle() + " offer",
                        "/applications/" + offerApp.getApplicationId())));

        if (applicant.getResume() == null) {
            links.add(new AssistantLink("Upload resume", "/profile"));
        }
        links.add(new AssistantLink("View applications", "/applications"));
        if (apps.activeApplicationCount() < apps.applicationLimit()) {
            links.add(new AssistantLink("Find open jobs", "/jobs"));
        }
        return links;
    }

    private static boolean containsAny(String text, String... keywords) {
        for (String keyword : keywords) {
            if (text.contains(keyword)) {
                return true;
            }
        }
        return false;
    }
}

