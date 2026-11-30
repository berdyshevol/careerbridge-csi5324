package baylor.csi5324.careerbridge.repository;

import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.Organization;
import jakarta.persistence.LockModeType;
import org.hibernate.Hibernate;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface ApplicationRepository extends JpaRepository<Application, Long> {

    // Fetches the posting, its organization and stage history with each row; the list shows all three (CO-05.1)
    @EntityGraph(attributePaths = {"jobPosting", "jobPosting.organization", "statusHistory", "offer"})
    List<Application> findByApplicant(Applicant applicant);

    @EntityGraph(attributePaths = {"applicant", "jobPosting", "jobPosting.organization", "statusHistory", "offer"})
    Optional<Application> findWithDetailsByApplicationId(Long applicationId);

    // The answers of UC-05 to UC-07 show the interviews. They are not in the graphs above: Hibernate
    // cannot fetch two lists (statusHistory and interviews) in one query, and a locked read fetches none
    default Application withInterviews(Application application) {
        Hibernate.initialize(application.getInterviews());
        return application;
    }

    // The recruiter's review names who made each stage change after the read has ended; a graph cannot reach
    // the recruiter through the history, which is a collection of embeddables
    default Application withHistoryRecruiters(Application application) {
        application.getStatusHistory().forEach(entry -> Hibernate.initialize(entry.getRecruiter()));
        return application;
    }

    // Row lock without outer-join fetch so PostgreSQL accepts FOR UPDATE during state transitions (CO-06.2, CO-07.2)
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Application a WHERE a.applicationId = :applicationId")
    Optional<Application> findByIdForUpdate(@Param("applicationId") Long applicationId);

    // Non-locking posting lookup so acceptOffer locks JobPosting before Application to prevent deadlocks (FR-UC07.10)
    @Query("SELECT a.jobPosting.jobPostId FROM Application a WHERE a.applicationId = :applicationId")
    Optional<Long> findJobPostIdByApplicationId(@Param("applicationId") Long applicationId);

    // Locks in ascending id so every transaction that locks several applications waits in the same order (SCRUM-287).
    // No fetch graph: PostgreSQL rejects FOR UPDATE on the nullable side of an outer join
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Application a WHERE a.jobPosting = :posting AND a.applicationStatus IN :statuses "
            + "ORDER BY a.applicationId")
    List<Application> findByJobPostingAndApplicationStatusInForUpdate(@Param("posting") JobPosting posting,
                                                                       @Param("statuses") Collection<ApplicationStatus> statuses);

    long countByJobPostingAndApplicationStatus(JobPosting jobPosting, ApplicationStatus status);

    // The applicant comes with each row: the recruiter's list of a posting shows their names
    @EntityGraph(attributePaths = "applicant")
    List<Application> findByJobPostingAndApplicationStatusIn(JobPosting jobPosting,
                                                             Collection<ApplicationStatus> statuses);

    @EntityGraph(attributePaths = {"jobPosting", "jobPosting.organization", "statusHistory"})
    List<Application> findByApplicantAndApplicationStatusIn(Applicant applicant,
                                                            Collection<ApplicationStatus> statuses);

    long countByApplicantAndApplicationStatusIn(Applicant applicant,
                                                Collection<ApplicationStatus> statuses);

    default long countActiveByApplicant(Applicant applicant) {
        return countByApplicantAndApplicationStatusIn(applicant, ApplicationStatus.ACTIVE);
    }

    // One grouped query for the whole organization, so a long list of postings costs one read (NFR-UC14.1)
    @Query("SELECT new baylor.csi5324.careerbridge.repository.StageCount("
            + "a.jobPosting.jobPostId, a.applicationStatus, COUNT(a)) "
            + "FROM Application a WHERE a.jobPosting.organization = :organization "
            + "AND a.applicationStatus IN :statuses "
            + "GROUP BY a.jobPosting.jobPostId, a.applicationStatus")
    List<StageCount> countByPostingAndStage(@Param("organization") Organization organization,
                                            @Param("statuses") Collection<ApplicationStatus> statuses);

    // Any status counts, so a withdrawn application still blocks applying again (A5)
    boolean existsByApplicantAndJobPosting(Applicant applicant, JobPosting jobPosting);
}
