package baylor.csi5324.careerbridge.repository;

import baylor.csi5324.careerbridge.model.AuditEntry;
import baylor.csi5324.careerbridge.model.AuditTarget;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AuditEntryRepository extends JpaRepository<AuditEntry, Long> {

    List<AuditEntry> findByTargetTypeAndTargetIdOrderByAuditEntryIdAsc(AuditTarget targetType, Long targetId);
}
