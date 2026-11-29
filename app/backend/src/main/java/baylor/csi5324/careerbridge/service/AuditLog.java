package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AuditAction;
import baylor.csi5324.careerbridge.model.AuditEntry;
import baylor.csi5324.careerbridge.model.AuditOutcome;
import baylor.csi5324.careerbridge.model.AuditTarget;
import baylor.csi5324.careerbridge.repository.AuditEntryRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;

// The recruiter audit log (NFR-UC14.4, FR-UC14.9, ADR-0017). A bean of its own, because Spring starts the
// transaction of a method only when another bean calls it.
@Service
public class AuditLog {

    private final AuditEntryRepository entries;
    private final RecruiterRepository recruiterRepository;
    private final RecruiterOrganization recruiterOrganization;
    private final Clock clock;

    public AuditLog(AuditEntryRepository entries, RecruiterRepository recruiterRepository,
                    RecruiterOrganization recruiterOrganization, Clock clock) {
        this.entries = entries;
        this.recruiterRepository = recruiterRepository;
        this.recruiterOrganization = recruiterOrganization;
        this.clock = clock;
    }

    // A change joins the caller's transaction: the change and its entry are saved together or not at all
    @Transactional
    public void done(String recruiterEmail, AuditAction action, AuditTarget targetType, Long targetId,
                     String detail) {
        write(recruiterEmail, action, AuditOutcome.DONE, targetType, targetId, detail);
    }

    // A refusal is thrown from the caller, which rolls its transaction back. The entry has a transaction of its
    // own, or it would be rolled back with it.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void refused(String recruiterEmail, AuditAction action, AuditOutcome outcome, AuditTarget targetType,
                        Long targetId, String detail) {
        write(recruiterEmail, action, outcome, targetType, targetId, detail);
    }

    private void write(String recruiterEmail, AuditAction action, AuditOutcome outcome, AuditTarget targetType,
                       Long targetId, String detail) {
        entries.save(new AuditEntry(recruiterRepository.findByEmailIgnoreCase(recruiterEmail).orElseThrow(),
                recruiterOrganization.activeOrganizationOf(recruiterEmail).orElse(null), Instant.now(clock),
                action, outcome, targetType, targetId, detail));
    }
}
