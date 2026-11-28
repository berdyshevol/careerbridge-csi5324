package baylor.csi5324.careerbridge.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;

import java.time.LocalDate;

@Embeddable
public class StatusHistoryEntry {

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private ApplicationStatus status;

    @Column(name = "entry_date", nullable = false)
    private LocalDate date;

    @Column(length = 1000)
    private String reason;

    // Who moved the application, and the internal note they left. Only the recruiters of the posting's
    // organization may see either (NFR-UC14.3); the first entry, made by the applicant, has neither.
    @ManyToOne
    @JoinColumn(name = "recruiter_id")
    private Recruiter recruiter;

    public static final int NOTE_LIMIT = 1000;

    @Column(length = NOTE_LIMIT)
    private String note;

    public StatusHistoryEntry() {
    }

    public StatusHistoryEntry(ApplicationStatus status, LocalDate date) {
        this(status, date, null);
    }

    public StatusHistoryEntry(ApplicationStatus status, LocalDate date, String reason) {
        this.status = status;
        this.date = date;
        this.reason = reason;
    }

    public static StatusHistoryEntry advancedBy(ApplicationStatus status, LocalDate date, Recruiter recruiter,
                                                String note) {
        StatusHistoryEntry entry = new StatusHistoryEntry(status, date);
        entry.recruiter = recruiter;
        entry.note = note;
        return entry;
    }

    public ApplicationStatus getStatus() {
        return status;
    }

    public LocalDate getDate() {
        return date;
    }

    public String getReason() {
        return reason;
    }

    public Recruiter getRecruiter() {
        return recruiter;
    }

    public String getNote() {
        return note;
    }
}
