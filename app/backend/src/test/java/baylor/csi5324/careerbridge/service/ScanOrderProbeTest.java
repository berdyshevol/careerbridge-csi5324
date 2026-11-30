package baylor.csi5324.careerbridge.service;

import baylor.csi5324.careerbridge.model.AccountStatus;
import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.Organization;
import baylor.csi5324.careerbridge.model.PostStatus;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.repository.ApplicantRepository;
import baylor.csi5324.careerbridge.repository.ApplicationRepository;
import baylor.csi5324.careerbridge.repository.JobPostingRepository;
import baylor.csi5324.careerbridge.repository.OrganizationRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.LocalDate;

// [DEBUG-5c1e] throwaway probe for SCRUM-287: what order does the old closing query see on PostgreSQL?
@SpringBootTest
class ScanOrderProbeTest {

    @Autowired private OrganizationRepository organizationRepository;
    @Autowired private JobPostingRepository jobPostingRepository;
    @Autowired private ApplicantRepository applicantRepository;
    @Autowired private ApplicationRepository applicationRepository;
    @Autowired private JdbcTemplate jdbc;

    @Test
    void probe() {
        String suffix = String.valueOf(System.nanoTime());
        Organization org = organizationRepository.save(new Organization("Probe Org " + suffix));
        JobPosting posting = savePosting(org, "Probe " + suffix);
        JobPosting other = savePosting(org, "Probe other " + suffix);
        Application low = saveApplication(posting, "low-" + suffix);
        Application high = saveApplication(posting, "high-" + suffix);
        safe("database", () -> jdbc.queryForObject("select version()", String.class));
        report("fresh", posting, low, high);

        jdbc.update("UPDATE applications SET date_applied = date_applied WHERE application_id = ?", low.getApplicationId());
        report("after date_applied rewrite", posting, low, high);

        jdbc.update("UPDATE applications SET job_post_id = ? WHERE application_id = ?", other.getJobPostId(), low.getApplicationId());
        jdbc.update("UPDATE applications SET job_post_id = ? WHERE application_id = ?", posting.getJobPostId(), low.getApplicationId());
        report("after move away and back", posting, low, high);
    }

    private void report(String label, JobPosting posting, Application low, Application high) {
        System.out.println("[DEBUG-5c1e] " + label + " low=" + low.getApplicationId() + " high=" + high.getApplicationId());
        safe(label + " plain select (ctid, id)", () -> jdbc.queryForList(
                "SELECT ctid::text AS ctid, application_id FROM applications WHERE job_post_id = ?", posting.getJobPostId()));
        safe(label + " repository order", () -> applicationRepository
                .findByJobPostingAndApplicationStatusIn(posting, ApplicationStatus.ACTIVE)
                .stream().map(Application::getApplicationId).toList());
        safe(label + " plan", () -> jdbc.queryForList(
                "EXPLAIN SELECT a.application_id FROM applications a LEFT JOIN applicants ap ON ap.user_id = a.applicant_id "
                        + "WHERE a.job_post_id = " + posting.getJobPostId(), String.class));
    }

    private static void safe(String label, java.util.function.Supplier<Object> query) {
        try {
            System.out.println("[DEBUG-5c1e] " + label + ": " + query.get());
        } catch (RuntimeException e) {
            System.out.println("[DEBUG-5c1e] " + label + " failed: " + e.getMessage());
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

    private Application saveApplication(JobPosting posting, String name) {
        Applicant applicant = new Applicant();
        applicant.setFirstName("Probe");
        applicant.setLastName("Order");
        applicant.setEmail(name + "@example.com");
        applicant.setAccountStatus(AccountStatus.ACTIVE);
        applicant = applicantRepository.save(applicant);
        Application application = new Application(applicant, posting, new ResumeSnapshot("cv.pdf", "application/pdf", 512L), LocalDate.now());
        application.setApplicationStatus(ApplicationStatus.INTERVIEW);
        return applicationRepository.save(application);
    }
}
