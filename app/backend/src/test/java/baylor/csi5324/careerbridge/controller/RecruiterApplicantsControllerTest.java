package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.service.ApplicationActionRefusedException;
import baylor.csi5324.careerbridge.service.ApplicationNotFoundException;
import baylor.csi5324.careerbridge.service.ApplicationReview;
import baylor.csi5324.careerbridge.service.PostingApplicants;
import baylor.csi5324.careerbridge.service.PostingNotFoundException;
import baylor.csi5324.careerbridge.service.RecruiterApplicationsService;
import baylor.csi5324.careerbridge.service.RejectionReasonInvalidException;
import baylor.csi5324.careerbridge.service.StageNoteTooLongException;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RecruiterApplicantsControllerTest {

    private static final String RECRUITER = "riley.chen@example.com";

    private final RecruiterApplicationsService service = mock(RecruiterApplicationsService.class);
    private final MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new RecruiterApplicantsController(service))
            .setControllerAdvice(new ServiceExceptionHandlers()).build();

    @Test
    void returnsThePostingWithItsApplicantsAndTheirStages() throws Exception {
        JobPosting posting = new JobPosting();
        posting.setJobPostId(7L);
        posting.setTitle("Data Analyst");
        when(service.viewPosting(RECRUITER, 7L)).thenReturn(new PostingApplicants(posting, List.of(
                new PostingApplicants.Applicant(31L, "Chris Alvarez", ApplicationStatus.APPLIED),
                new PostingApplicants.Applicant(32L, "Omar Haddad", ApplicationStatus.INTERVIEW))));

        mockMvc.perform(get("/api/recruiter/postings/7").principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$.postingId").value(7))
                .andExpect(jsonPath("$.title").value("Data Analyst"))
                .andExpect(jsonPath("$.applicants[0].applicationId").value(31))
                .andExpect(jsonPath("$.applicants[0].name").value("Chris Alvarez"))
                .andExpect(jsonPath("$.applicants[0].stage").value("APPLIED"))
                .andExpect(jsonPath("$.applicants[1].stage").value("INTERVIEW"));
    }

    @Test
    void aPostingNotFoundIsA404() throws Exception {
        when(service.viewPosting(RECRUITER, 9L)).thenThrow(new PostingNotFoundException(9L));

        mockMvc.perform(get("/api/recruiter/postings/9").principal(() -> RECRUITER))
                .andExpect(status().isNotFound());
    }

    @Test
    void returnsTheReviewWithoutAnythingAboutOtherApplications() throws Exception {
        Applicant jordan = new Applicant();
        jordan.setFirstName("Jordan");
        jordan.setLastName("Lee");
        jordan.setEmail("jordan.lee@example.com");
        jordan.setPhone("(512) 555-0193");
        jordan.setLocation("Austin, TX");
        jordan.setHeadline("Analyst moving from retail to healthcare");
        when(service.reviewApplication(RECRUITER, 31L)).thenReturn(new ApplicationReview(31L, 7L, "Data Analyst",
                "Jordan Lee", ApplicationStatus.SCREENING, jordan,
                new ResumeSnapshot("jordan-lee.pdf", "application/pdf", 2048L),
                List.of(new StatusHistoryEntry(ApplicationStatus.APPLIED, LocalDate.of(2026, 10, 9)),
                        new StatusHistoryEntry(ApplicationStatus.SCREENING, LocalDate.of(2026, 10, 14))), List.of()));

        mockMvc.perform(get("/api/recruiter/applications/31").principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applicationId").value(31))
                .andExpect(jsonPath("$.postingId").value(7))
                .andExpect(jsonPath("$.postingTitle").value("Data Analyst"))
                .andExpect(jsonPath("$.applicantName").value("Jordan Lee"))
                .andExpect(jsonPath("$.stage").value("SCREENING"))
                .andExpect(jsonPath("$.resume.fileName").value("jordan-lee.pdf"))
                .andExpect(jsonPath("$.resume.fileSize").value(2048))
                .andExpect(jsonPath("$.profile.email").value("jordan.lee@example.com"))
                .andExpect(jsonPath("$.profile.phone").value("(512) 555-0193"))
                .andExpect(jsonPath("$.profile.location").value("Austin, TX"))
                .andExpect(jsonPath("$.profile.headline").value("Analyst moving from retail to healthcare"))
                .andExpect(jsonPath("$.history[0].stage").value("APPLIED"))
                .andExpect(jsonPath("$.history[0].date").value("2026-10-09"))
                .andExpect(jsonPath("$.history[1].stage").value("SCREENING"))
                .andExpect(jsonPath("$.applications").doesNotExist())
                .andExpect(jsonPath("$.profile.skills").doesNotExist());
    }

    @Test
    void aReviewWithNoResumeContentStillShowsTheCopyAsNotDownloadable() throws Exception {
        Applicant jordan = new Applicant();
        jordan.setFirstName("Jordan");
        jordan.setLastName("Lee");
        // Snapshots taken before uploads existed have a name and a size but no file
        when(service.reviewApplication(RECRUITER, 31L)).thenReturn(new ApplicationReview(31L, 7L, "Data Analyst",
                "Jordan Lee", ApplicationStatus.APPLIED, jordan,
                new ResumeSnapshot("old.pdf", "application/pdf", 10L), List.of(), List.of()));

        mockMvc.perform(get("/api/recruiter/applications/31").principal(() -> RECRUITER))
                .andExpect(jsonPath("$.resume.fileName").value("old.pdf"))
                .andExpect(jsonPath("$.resume.downloadable").value(false));
    }

    @Test
    void anApplicationNotFoundIsA404() throws Exception {
        when(service.reviewApplication(RECRUITER, 99L)).thenThrow(new ApplicationNotFoundException(99L));

        mockMvc.perform(get("/api/recruiter/applications/99").principal(() -> RECRUITER))
                .andExpect(status().isNotFound());
    }

    @Test
    void downloadsTheResumeCopyAsAnAttachment() throws Exception {
        ResumeSnapshot snapshot = ResumeSnapshot.of(new baylor.csi5324.careerbridge.model.Resume(
                "jordan-lee.pdf", "application/pdf", 3L, new byte[]{1, 2, 3}, java.time.LocalDateTime.now()));
        when(service.resumeOf(RECRUITER, 31L)).thenReturn(snapshot);

        mockMvc.perform(get("/api/recruiter/applications/31/resume").principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf"))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"jordan-lee.pdf\""))
                .andExpect(content().bytes(new byte[]{1, 2, 3}));
    }

    @Test
    void aResumeCopyWithNoFileIsA404() throws Exception {
        when(service.resumeOf(RECRUITER, 31L)).thenReturn(new ResumeSnapshot("old.pdf", "application/pdf", 10L));

        mockMvc.perform(get("/api/recruiter/applications/31/resume").principal(() -> RECRUITER))
                .andExpect(status().isNotFound());
    }

    @Test
    void advancingReturnsTheReviewWithTheRecruiterAndNoteOfTheNewEntry() throws Exception {
        Applicant jordan = new Applicant();
        jordan.setFirstName("Jordan");
        jordan.setLastName("Lee");
        baylor.csi5324.careerbridge.model.Recruiter riley = new baylor.csi5324.careerbridge.model.Recruiter();
        riley.setFirstName("Riley");
        riley.setLastName("Chen");
        when(service.advanceApplication(RECRUITER, 31L, ApplicationStatus.APPLIED, "Strong SQL test."))
                .thenReturn(new ApplicationReview(31L, 7L, "Data Analyst", "Jordan Lee",
                        ApplicationStatus.SCREENING, jordan, new ResumeSnapshot("cv.pdf", "application/pdf", 1L),
                        List.of(new StatusHistoryEntry(ApplicationStatus.APPLIED, LocalDate.of(2026, 10, 9)),
                                StatusHistoryEntry.advancedBy(ApplicationStatus.SCREENING,
                                        LocalDate.of(2026, 10, 14), riley, "Strong SQL test.")), List.of()));

        mockMvc.perform(post("/api/recruiter/applications/31/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromStage\":\"APPLIED\",\"note\":\"Strong SQL test.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("SCREENING"))
                .andExpect(jsonPath("$.history[0].recruiter").doesNotExist())
                .andExpect(jsonPath("$.history[1].recruiter").value("Riley Chen"))
                .andExpect(jsonPath("$.history[1].note").value("Strong SQL test."));
    }

    @Test
    void aRefusedAdvanceIsA409WithTheCurrentStageAndTheExplanation() throws Exception {
        when(service.advanceApplication(any(), any(), any(), any())).thenThrow(
                new ApplicationActionRefusedException(ApplicationStatus.INTERVIEW, "The pipeline is fixed."));

        mockMvc.perform(post("/api/recruiter/applications/31/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"fromStage\":\"INTERVIEW\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("INTERVIEW"))
                .andExpect(jsonPath("$.message").value("The pipeline is fixed."));
    }

    @Test
    void advancingAnApplicationNotFoundIsA404() throws Exception {
        when(service.advanceApplication(any(), any(), any(), any())).thenThrow(new ApplicationNotFoundException(99L));

        mockMvc.perform(post("/api/recruiter/applications/99/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"fromStage\":\"APPLIED\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void advancingWithoutTheStageTheRecruiterSawIsA400AndMovesNothing() throws Exception {
        mockMvc.perform(post("/api/recruiter/applications/31/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"x\"}"))
                .andExpect(status().isBadRequest());

        verify(service, never()).advanceApplication(any(), any(), any(), any());
    }

    @Test
    void rejectingAnApplicationIsA200WithTheRejectedStageAndTheRecordedReason() throws Exception {
        baylor.csi5324.careerbridge.model.Applicant jordan = new baylor.csi5324.careerbridge.model.Applicant();
        jordan.setFirstName("Jordan");
        jordan.setLastName("Lee");
        baylor.csi5324.careerbridge.model.Recruiter riley = new baylor.csi5324.careerbridge.model.Recruiter();
        riley.setFirstName("Riley");
        riley.setLastName("Chen");
        when(service.rejectApplication(RECRUITER, 31L, ApplicationStatus.APPLIED, "Other", "Thank you."))
                .thenReturn(new ApplicationReview(31L, 7L, "Data Analyst", "Jordan Lee",
                        ApplicationStatus.REJECTED, jordan, new ResumeSnapshot("cv.pdf", "application/pdf", 1L),
                        List.of(new StatusHistoryEntry(ApplicationStatus.APPLIED, LocalDate.of(2026, 10, 9)),
                                StatusHistoryEntry.advancedBy(ApplicationStatus.REJECTED,
                                        LocalDate.of(2026, 10, 14), riley, "Thank you.")), List.of()));

        mockMvc.perform(post("/api/recruiter/applications/31/reject").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromStage\":\"APPLIED\",\"reason\":\"Other\",\"comment\":\"Thank you.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stage").value("REJECTED"))
                .andExpect(jsonPath("$.history[1].recruiter").value("Riley Chen"));
    }

    @Test
    void aRefusedRejectionIsA409WithTheCurrentStageAndTheExplanation() throws Exception {
        when(service.rejectApplication(any(), any(), any(), any(), any())).thenThrow(
                new ApplicationActionRefusedException(ApplicationStatus.SCREENING, "It is at Screening."));

        mockMvc.perform(post("/api/recruiter/applications/31/reject").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromStage\":\"APPLIED\",\"reason\":\"Other\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("SCREENING"))
                .andExpect(jsonPath("$.message").value("It is at Screening."));
    }

    @Test
    void rejectingAnApplicationNotFoundIsA404() throws Exception {
        when(service.rejectApplication(any(), any(), any(), any(), any()))
                .thenThrow(new ApplicationNotFoundException(99L));

        mockMvc.perform(post("/api/recruiter/applications/99/reject").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromStage\":\"APPLIED\",\"reason\":\"Other\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void aReasonOutsideTheListOrACommentThatIsTooLongIsA400() throws Exception {
        when(service.rejectApplication(any(), any(), any(), eq("Posting closed"), any()))
                .thenThrow(new RejectionReasonInvalidException());
        when(service.rejectApplication(any(), any(), any(), eq("Other"), eq("long")))
                .thenThrow(new StageNoteTooLongException("comment", 1000));

        mockMvc.perform(post("/api/recruiter/applications/31/reject").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromStage\":\"APPLIED\",\"reason\":\"Posting closed\"}"))
                .andExpect(status().isBadRequest());
        mockMvc.perform(post("/api/recruiter/applications/31/reject").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fromStage\":\"APPLIED\",\"reason\":\"Other\",\"comment\":\"long\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("The comment is longer than 1000 characters."));
    }

    @Test
    void rejectingWithoutTheStageTheRecruiterSawIsA400AndRejectsNothing() throws Exception {
        mockMvc.perform(post("/api/recruiter/applications/31/reject").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"reason\":\"Other\"}"))
                .andExpect(status().isBadRequest());

        verify(service, never()).rejectApplication(any(), any(), any(), any(), any());
    }
}
