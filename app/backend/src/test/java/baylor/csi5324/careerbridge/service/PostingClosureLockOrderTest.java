package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.MembershipRequestType;
import baylor.csi5324.careerbridge.model.MembershipStatus;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.OrganizationMembership;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.Recruiter;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.AuditEntryRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.NotificationRepository;
import baylor.csi5324.careerbridge.repository.OrganizationMembershipRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import baylor.csi5324.careerbridge.repository.RecruiterRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

import javax.sql.DataSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.fail;
import static org.junit.jupiter.api.Assumptions.assumeTrue;

// SCRUM-287: closing a filled posting must lock the other applications in ascending id order, as every other
// writer does; a different order deadlocks against a transaction that locks them in id order.
// PostgreSQL only: H2 neither exposes who blocks whom nor scans in the order the old query relied on
@SpringBootTest
class PostingClosureLockOrderTest {

    private static final String RECRUITER = "riley.chen@example.com";

    @Autowired
    private ApplicationService applicationService;

    @Autowired
    private OrganizationRepository organizationRepository;

    @Autowired
    private JobPostingRepository jobPostingRepository;

    @Autowired
    private ApplicantRepository applicantRepository;

    @Autowired
    private ApplicationRepository applicationRepository;

    @Autowired
    private RecruiterOfferService recruiterOfferService;

    @Autowired
    private RecruiterRepository recruiterRepository;

    @Autowired
    private OrganizationMembershipRepository membershipRepository;

    @Autowired
    private NotificationRepository notificationRepository;

    @Autowired
    private AuditEntryRepository auditEntryRepository;

    @Autowired
    private PlatformTransactionManager transactionManager;

    @Autowired
    private JdbcTemplate jdbc;

    @Autowired
    private DataSource dataSource;

    @Test
    @Timeout(60)
    void closingFilledPostingLocksOtherApplicationsInAscendingIdOrder() throws Exception {
        assumeTrue(onPostgresql(), "needs pg_stat_activity and PostgreSQL's row order");
        String suffix = String.valueOf(System.nanoTime());
        Organization org = organizationRepository.save(new Organization("Lock Order Org " + suffix));
        JobPosting posting = savePosting(org, "Lock Order Role " + suffix);
        JobPosting otherPosting = savePosting(org, "Lock Order Other " + suffix);

        Applicant winner = saveApplicant("winner-" + suffix + "@example.com");
        // The closing query joins the applicants, so their order can set the order of the result too; creating the
        // higher application's applicant first makes both tables lead to the higher id
        Applicant high = saveApplicant("high-" + suffix + "@example.com");
        Applicant low = saveApplicant("low-" + suffix + "@example.com");
        Application winnerApp = saveApplication(winner, posting);
        Application lowApp = saveApplication(low, posting);
        Application highApp = saveApplication(high, posting);
        // Moving the lower row to another posting and back writes a new row version and a new index entry,
        // both behind the higher row's, so a scan without ORDER BY returns the higher id first and exposes a
        // descending lock order. An update that leaves the indexed columns alone does not: PostgreSQL keeps
        // the old index entry, which still leads to the lower row first
        jdbc.update("UPDATE applications SET job_post_id = ? WHERE application_id = ?",
                otherPosting.getJobPostId(), lowApp.getApplicationId());
        jdbc.update("UPDATE applications SET job_post_id = ? WHERE application_id = ?",
                posting.getJobPostId(), lowApp.getApplicationId());

        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch holderHoldsLow = new CountDownLatch(1);
            CountDownLatch acceptIsBlocked = new CountDownLatch(1);
            AtomicInteger holderPid = new AtomicInteger();
            TransactionTemplate tx = new TransactionTemplate(transactionManager);
            Future<?> holder = pool.submit(() -> tx.executeWithoutResult(status -> {
                applicationRepository.findByIdForUpdate(lowApp.getApplicationId()).orElseThrow();
                holderPid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                holderHoldsLow.countDown();
                awaitUninterruptibly(acceptIsBlocked);
                applicationRepository.findByIdForUpdate(highApp.getApplicationId()).orElseThrow();
            }));
            holderHoldsLow.await();
            // With few rows the planner may reach the posting's applications through an index and return them in
            // id order whatever the row order on disk, which hides a descending lock order. SET LOCAL reaches only
            // this transaction, which acceptOffer joins, and forces the scan that follows the rows on disk
            Future<?> accept = pool.submit(() -> tx.executeWithoutResult(status -> {
                jdbc.execute("SET LOCAL enable_indexscan = off");
                jdbc.execute("SET LOCAL enable_bitmapscan = off");
                applicationService.acceptOffer(winnerApp.getApplicationId(), winner.getEmail(), 1);
            }));

            // Only now does the closing query hold what it is going to hold: on the fixed code nothing yet and it
            // waits for the lower row, on the old code the higher row and it waits for the lower one. The holder
            // then asks for the higher row: it is free on the fixed code and held on the old, a deadlock
            awaitBlockedBy(holderPid.get(), 1, accept);
            acceptIsBlocked.countDown();

            accept.get(30, TimeUnit.SECONDS);
            holder.get(30, TimeUnit.SECONDS);

            for (Application other : List.of(lowApp, highApp)) {
                Application reloaded = applicationRepository
                        .findWithDetailsByApplicationId(other.getApplicationId()).orElseThrow();
                assertEquals(ApplicationStatus.REJECTED, reloaded.getApplicationStatus());
            }
        } finally {
            pool.shutdownNow();
            applicationRepository.deleteAllById(List.of(
                    winnerApp.getApplicationId(), lowApp.getApplicationId(), highApp.getApplicationId()));
            jobPostingRepository.deleteAllById(List.of(posting.getJobPostId(), otherPosting.getJobPostId()));
            organizationRepository.deleteById(org.getOrganizationId());
            applicantRepository.deleteAllById(List.of(winner.getUserId(), low.getUserId(), high.getUserId()));
        }
    }

    // Both acceptances must queue on the posting lock before touching their own application. If an application is
    // locked first, each waits for the posting while holding the row the other's closing needs, and they deadlock
    // once the holder lets go. Starting them together and hoping they overlap would not show that every time
    @Test
    @Timeout(60)
    void concurrentAcceptancesQueueOnThePostingLockAndTheSecondIsRefused() throws Exception {
        assumeTrue(onPostgresql(), "needs pg_stat_activity and pg_blocking_pids");
        String suffix = String.valueOf(System.nanoTime());
        Organization org = organizationRepository.save(new Organization("Two Winners Org " + suffix));
        JobPosting posting = savePosting(org, "Two Winners Role " + suffix);
        Applicant first = saveApplicant("first-" + suffix + "@example.com");
        Applicant second = saveApplicant("second-" + suffix + "@example.com");
        Application firstApp = saveApplication(first, posting);
        Application secondApp = saveApplication(second, posting);

        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch release = new CountDownLatch(1);
        try {
            CountDownLatch holderHoldsPosting = new CountDownLatch(1);
            AtomicInteger holderPid = new AtomicInteger();
            TransactionTemplate tx = new TransactionTemplate(transactionManager);
            Future<?> holder = pool.submit(() -> tx.executeWithoutResult(status -> {
                jobPostingRepository.findByIdForUpdate(posting.getJobPostId()).orElseThrow();
                holderPid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                holderHoldsPosting.countDown();
                awaitUninterruptibly(release);
            }));
            holderHoldsPosting.await();
            Future<Boolean> acceptFirst = pool.submit(() -> accepts(firstApp, first));
            Future<Boolean> acceptSecond = pool.submit(() -> accepts(secondApp, second));

            awaitBlockedBy(holderPid.get(), 2, acceptFirst, acceptSecond);
            release.countDown();

            holder.get(30, TimeUnit.SECONDS);
            boolean firstAccepted = acceptFirst.get(30, TimeUnit.SECONDS);
            boolean secondAccepted = acceptSecond.get(30, TimeUnit.SECONDS);

            assertEquals(1, (firstAccepted ? 1 : 0) + (secondAccepted ? 1 : 0));
            Application winnerApp = applicationRepository
                    .findWithDetailsByApplicationId((firstAccepted ? firstApp : secondApp).getApplicationId())
                    .orElseThrow();
            Application loserApp = applicationRepository
                    .findWithDetailsByApplicationId((firstAccepted ? secondApp : firstApp).getApplicationId())
                    .orElseThrow();
            assertEquals(ApplicationStatus.HIRED, winnerApp.getApplicationStatus());
            assertEquals(ApplicationStatus.REJECTED, loserApp.getApplicationStatus());
            assertEquals(PostStatus.CLOSED,
                    jobPostingRepository.findById(posting.getJobPostId()).orElseThrow().getPostStatus());
        } finally {
            release.countDown();
            pool.shutdownNow();
            // Deleting while a call is still running can deadlock with it and hide the failure that stopped the test
            pool.awaitTermination(30, TimeUnit.SECONDS);
            applicationRepository.deleteAllById(List.of(firstApp.getApplicationId(), secondApp.getApplicationId()));
            jobPostingRepository.deleteById(posting.getJobPostId());
            organizationRepository.deleteById(org.getOrganizationId());
            applicantRepository.deleteAllById(List.of(first.getUserId(), second.getUserId()));
        }
    }

    // The recruiter's extendOffer must take the posting lock before its application, as acceptOffer does. With the
    // acceptance first in the queue behind the held posting, an extension that locked its application first would
    // hold the row the acceptance's closing wants while waiting for the posting, and they would deadlock
    @Test
    @Timeout(60)
    void anAcceptanceAndAnOfferExtensionOnOnePostingRunOneAfterTheOther() throws Exception {
        assumeTrue(onPostgresql(), "needs pg_stat_activity and pg_blocking_pids");
        String suffix = String.valueOf(System.nanoTime());
        Organization org = organizationRepository.save(new Organization("Extend Org " + suffix));
        JobPosting posting = savePosting(org, "Extend Role " + suffix);
        Applicant accepting = saveApplicant("accepting-" + suffix + "@example.com");
        Applicant interviewed = saveApplicant("interviewed-" + suffix + "@example.com");
        Application offerApp = saveApplication(accepting, posting);
        Application interviewApp = saveInterviewApplication(interviewed, posting);
        Recruiter recruiter = recruiterRepository.findByEmailIgnoreCase(RECRUITER).orElseThrow();
        // The recruiter acts for the first active membership by request date, so this one must come before theirs
        OrganizationMembership membership = membershipRepository.save(new OrganizationMembership(recruiter, org,
                MembershipStatus.ACTIVE, MembershipRequestType.NEW_RECRUITER_EXISTING_ORGANIZATION, Instant.EPOCH));
        OfferTerms terms = new OfferTerms(LocalDate.now().plusDays(30), new OfferTerms.Compensation(
                new BigDecimal("95000"), "USD", OfferTerms.Period.YEARLY), null, LocalDate.now().plusDays(7));

        ExecutorService pool = Executors.newFixedThreadPool(3);
        CountDownLatch release = new CountDownLatch(1);
        try {
            CountDownLatch holderHoldsPosting = new CountDownLatch(1);
            AtomicInteger holderPid = new AtomicInteger();
            TransactionTemplate tx = new TransactionTemplate(transactionManager);
            Future<?> holder = pool.submit(() -> tx.executeWithoutResult(status -> {
                jobPostingRepository.findByIdForUpdate(posting.getJobPostId()).orElseThrow();
                holderPid.set(jdbc.queryForObject("SELECT pg_backend_pid()", Integer.class));
                holderHoldsPosting.countDown();
                awaitUninterruptibly(release);
            }));
            holderHoldsPosting.await();
            Future<?> accept = pool.submit(() -> applicationService
                    .acceptOffer(offerApp.getApplicationId(), accepting.getEmail(), 1));
            // The acceptance joins the queue first, so it is the one that gets the posting when the holder lets go
            awaitBlockedBy(holderPid.get(), 1, accept);
            Future<?> extend = pool.submit(() -> extendsOffer(interviewApp, terms));
            awaitBlockedBy(holderPid.get(), 2, accept, extend);
            release.countDown();

            holder.get(30, TimeUnit.SECONDS);
            accept.get(30, TimeUnit.SECONDS);
            extend.get(30, TimeUnit.SECONDS);

            assertEquals(ApplicationStatus.HIRED, applicationRepository
                    .findWithDetailsByApplicationId(offerApp.getApplicationId()).orElseThrow().getApplicationStatus());
            assertEquals(ApplicationStatus.REJECTED, applicationRepository
                    .findWithDetailsByApplicationId(interviewApp.getApplicationId()).orElseThrow()
                    .getApplicationStatus());
            assertEquals(PostStatus.CLOSED,
                    jobPostingRepository.findById(posting.getJobPostId()).orElseThrow().getPostStatus());
        } finally {
            release.countDown();
            pool.shutdownNow();
            pool.awaitTermination(30, TimeUnit.SECONDS);
            membershipRepository.delete(membership);
            notificationRepository.deleteAll(notificationRepository.findByRecipientOrderByNotificationIdAsc(interviewed));
            auditEntryRepository.deleteAll(auditEntryRepository.findAll().stream()
                    .filter(entry -> interviewApp.getApplicationId().equals(entry.getTargetId())).toList());
            applicationRepository.deleteAllById(List.of(offerApp.getApplicationId(), interviewApp.getApplicationId()));
            jobPostingRepository.deleteById(posting.getJobPostId());
            organizationRepository.deleteById(org.getOrganizationId());
            applicantRepository.deleteAllById(List.of(accepting.getUserId(), interviewed.getUserId()));
        }
    }

    // After the acceptance has closed the posting the extension is refused, which is a clean end for it
    private void extendsOffer(Application application, OfferTerms terms) {
        try {
            recruiterOfferService.extendOffer(RECRUITER, application.getApplicationId(), terms);
        } catch (ApplicationActionRefusedException refused) {
            // expected once the posting is closed
        }
    }

    private Application saveInterviewApplication(Applicant applicant, JobPosting posting) {
        LocalDate today = LocalDate.now();
        Application application = new Application(
                applicant,
                posting,
                new ResumeSnapshot("cv.pdf", "application/pdf", 512L),
                today);
        application.setApplicationStatus(ApplicationStatus.INTERVIEW);
        application.getStatusHistory().add(new StatusHistoryEntry(ApplicationStatus.INTERVIEW, today));
        return applicationRepository.save(application);
    }

    private boolean accepts(Application application, Applicant applicant) {
        try {
            applicationService.acceptOffer(application.getApplicationId(), applicant.getEmail(), 1);
            return true;
        } catch (ApplicationActionRefusedException refused) {
            return false;
        }
    }

    private JobPosting savePosting(Organization org, String title) {
        JobPosting posting = new JobPosting();
        posting.setOrganization(org);
        posting.setTitle(title);
        posting.setLocation("Remote");
        posting.setEmploymentType("Full-time");
        posting.setNumberOfOpenings(1);
        posting.setDatePosted(LocalDate.now());
        posting.setApplicationDeadline(LocalDate.now().plusDays(14));
        posting.setPostStatus(PostStatus.PUBLISHED);
        return jobPostingRepository.save(posting);
    }

    private boolean onPostgresql() throws Exception {
        try (var connection = dataSource.getConnection()) {
            return connection.getMetaData().getDatabaseProductName().equals("PostgreSQL");
        }
    }

    private void awaitBlockedBy(int holderPid, int waiters, Future<?>... callers) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(20);
        while (System.nanoTime() < deadline) {
            // Callers queueing for one row lock do not all wait on the holder: the first waits on it and each
            // later one on the caller ahead, so the sessions are counted along the chain
            Integer blocked = jdbc.queryForObject(
                    "WITH RECURSIVE waiting(pid) AS ("
                            + " SELECT pid FROM pg_stat_activity WHERE ? = ANY (pg_blocking_pids(pid))"
                            + " UNION"
                            + " SELECT a.pid FROM pg_stat_activity a JOIN waiting w ON w.pid = ANY (pg_blocking_pids(a.pid)))"
                            + " SELECT count(*) FROM waiting",
                    Integer.class, holderPid);
            if (blocked != null && blocked >= waiters) {
                return;
            }
            for (Future<?> caller : callers) {
                if (caller.isDone()) {
                    caller.get();
                    fail("A call finished without waiting for the lock the holder keeps");
                }
            }
            Thread.sleep(20);
        }
        fail("Fewer than " + waiters + " calls waited for the lock the holder keeps");
    }

    private static void awaitUninterruptibly(CountDownLatch latch) {
        try {
            latch.await();
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    private Applicant saveApplicant(String email) {
        Applicant applicant = new Applicant();
        applicant.setFirstName("Lock");
        applicant.setLastName("Order");
        applicant.setEmail(email);
        applicant.setAccountStatus(AccountStatus.ACTIVE);
        return applicantRepository.save(applicant);
    }

    private Application saveApplication(Applicant applicant, JobPosting posting) {
        LocalDate today = LocalDate.now();
        Application application = new Application(
                applicant,
                posting,
                new ResumeSnapshot("cv.pdf", "application/pdf", 512L),
                today);
        application.setApplicationStatus(ApplicationStatus.OFFER);
        application.getStatusHistory().add(new StatusHistoryEntry(ApplicationStatus.OFFER, today));
        application.setOffer(new Offer(
                application,
                today,
                today.plusDays(30),
                "$70,000 USD per year",
                "Standard terms.",
                today.plusDays(7),
                null));
        return applicationRepository.save(application);
    }
}
