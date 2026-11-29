package baylor.csi5324.careerbridge.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

import java.time.Instant;

// One line of the recruiter audit log (NFR-UC14.4, FR-UC14.9, ADR-0017). Never changed or deleted once written.
@Entity
@Table(name = "audit_entries")
public class AuditEntry {

    public static final int DETAIL_LIMIT = 500;

    @Id
    @GeneratedValue(strategy = GenerationType.AUTO)
    private Long auditEntryId;

    @ManyToOne(optional = false)
    @JoinColumn(name = "recruiter_id")
    private Recruiter recruiter;

    // The organization the recruiter was acting for; empty when they had no Active membership
    @ManyToOne
    @JoinColumn(name = "organization_id")
    private Organization organization;

    @Column(nullable = false)
    private Instant occurredAt;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AuditAction action;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AuditOutcome outcome;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AuditTarget targetType;

    // Not a foreign key: a refused request may name an id that does not exist
    @Column(nullable = false)
    private Long targetId;

    @Column(length = DETAIL_LIMIT)
    private String detail;

    protected AuditEntry() {
    }

    public AuditEntry(Recruiter recruiter, Organization organization, Instant occurredAt, AuditAction action,
                      AuditOutcome outcome, AuditTarget targetType, Long targetId, String detail) {
        this.recruiter = recruiter;
        this.organization = organization;
        this.occurredAt = occurredAt;
        this.action = action;
        this.outcome = outcome;
        this.targetType = targetType;
        this.targetId = targetId;
        this.detail = detail;
    }

    public Long getAuditEntryId() {
        return auditEntryId;
    }

    public Recruiter getRecruiter() {
        return recruiter;
    }

    public Organization getOrganization() {
        return organization;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public AuditAction getAction() {
        return action;
    }

    public AuditOutcome getOutcome() {
        return outcome;
    }

    public AuditTarget getTargetType() {
        return targetType;
    }

    public Long getTargetId() {
        return targetId;
    }

    public String getDetail() {
        return detail;
    }
}
