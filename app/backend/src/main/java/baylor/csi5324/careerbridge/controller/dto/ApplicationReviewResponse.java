package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.service.ApplicationReview;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

// The profile lists the details the review screen draws; the applicant's skills, education and work
// experience stay out, since the resume copy is what the application was judged on (A6).
public record ApplicationReviewResponse(Long applicationId, Long postingId, String postingTitle,
                                        String applicantName, ApplicationStatus stage, Resume resume,
                                        Profile profile, List<Entry> history, List<Round> interviews) {

    // downloadable is false for a snapshot taken before uploads existed: it has a name but no file
    public record Resume(String fileName, String fileType, long fileSize, boolean downloadable) {
    }

    public record Profile(String email, String phone, String location, String headline) {
    }

    // recruiter and note stay null on the entry the applicant made. Only this recruiter-side response carries
    // them: the applicant's history response is a different record (NFR-UC14.3).
    public record Entry(ApplicationStatus stage, LocalDate date, Instant changedAt, String recruiter, String note) {
    }

    // The recruiter's view of a round, outcome and notes included. The applicant's is InterviewSummaryResponse,
    // which has neither (A12, NFR-UC14.3).
    public record Round(Long interviewId, int roundNumber, LocalDateTime scheduledTime, String format,
                        String location, String interviewers, InterviewOutcome outcome, String notes) {
    }

    public static ApplicationReviewResponse from(ApplicationReview review) {
        ResumeSnapshot snapshot = review.resume();
        return new ApplicationReviewResponse(review.applicationId(), review.postingId(), review.postingTitle(),
                review.applicantName(), review.stage(),
                new Resume(snapshot.getFileName(), snapshot.getFileType(), snapshot.getFileSize(),
                        snapshot.getContent() != null),
                new Profile(review.applicant().getEmail(), review.applicant().getPhone(),
                        review.applicant().getLocation(), review.applicant().getHeadline()),
                review.history().stream().map(ApplicationReviewResponse::entryOf).toList(),
                review.interviews().stream().map(ApplicationReviewResponse::roundOf).toList());
    }

    private static Round roundOf(Interview round) {
        return new Round(round.getInterviewId(), round.getRoundNumber(), round.getScheduledTime(),
                round.getFormat(), round.getLocation(), round.getInterviewers(), round.getOutcome(),
                round.getNotes());
    }

    private static Entry entryOf(StatusHistoryEntry entry) {
        Recruiter by = entry.getRecruiter();
        return new Entry(entry.getStatus(), entry.getDate(), entry.getChangedAt(),
                by == null ? null : by.getFirstName() + " " + by.getLastName(), entry.getNote());
    }
}
