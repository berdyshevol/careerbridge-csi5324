package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.Interview;
import baylor.csi5324.careerbridge.model.InterviewOutcome;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.service.ApplicationActionRefusedException;
import baylor.csi5324.careerbridge.service.ApplicationNotFoundException;
import baylor.csi5324.careerbridge.service.ApplicationReview;
import baylor.csi5324.careerbridge.service.BatchAdvance;
import baylor.csi5324.careerbridge.service.InterviewDetails;
import baylor.csi5324.careerbridge.service.InterviewDetailsInvalidException;
import baylor.csi5324.careerbridge.service.InterviewNotFoundException;
import baylor.csi5324.careerbridge.service.PostingApplicants;
import baylor.csi5324.careerbridge.service.PostingNotFoundException;
import baylor.csi5324.careerbridge.service.RecruiterApplicationsService;
import baylor.csi5324.careerbridge.service.RejectionReasonInvalidException;
import baylor.csi5324.careerbridge.service.StageNoteTooLongException;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RecruiterApplicantsControllerTest {

    private static final String RECRUITER = "riley.chen@example.com";

    private final RecruiterApplicationsService service = mock(RecruiterApplicationsService.class);
    private final BatchAdvance batchAdvance = mock(BatchAdvance.class);
    private final MockMvc mockMvc = MockMvcBuilders
            .standaloneSetup(new RecruiterApplicantsController(service, batchAdvance))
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
                List.of(new StatusHistoryEntry(ApplicationStatus.APPLIED, LocalDate.of(2026, 10, 9),
                                java.time.Instant.parse("2026-10-09T15:04:05Z")),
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
                .andExpect(jsonPath("$.history[0].changedAt").value("2026-10-09T15:04:05Z"))
                .andExpect(jsonPath("$.history[1].stage").value("SCREENING"))
                // An entry made before the time was kept has none, and the screen shows its date alone
                .andExpect(jsonPath("$.history[1].changedAt").value(org.hamcrest.Matchers.nullValue()))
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
    void advancingSeveralIsA200ThatSaysForEachApplicationWhetherItMovedAndWhereItIs() throws Exception {
        when(batchAdvance.advance(RECRUITER, List.of(
                new BatchAdvance.Item(31L, ApplicationStatus.APPLIED),
                new BatchAdvance.Item(32L, ApplicationStatus.APPLIED)))).thenReturn(List.of(
                new BatchAdvance.Result(31L, true, ApplicationStatus.SCREENING, null),
                new BatchAdvance.Result(32L, false, ApplicationStatus.SCREENING,
                        "This application is no longer at the Applied stage. It is at Screening.")));

        mockMvc.perform(post("/api/recruiter/applications/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"items\":[{\"applicationId\":31,\"fromStage\":\"APPLIED\"},"
                                + "{\"applicationId\":32,\"fromStage\":\"APPLIED\"}]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.results[0].applicationId").value(31))
                .andExpect(jsonPath("$.results[0].moved").value(true))
                .andExpect(jsonPath("$.results[0].stage").value("SCREENING"))
                .andExpect(jsonPath("$.results[0].reason").doesNotExist())
                .andExpect(jsonPath("$.results[1].moved").value(false))
                .andExpect(jsonPath("$.results[1].stage").value("SCREENING"))
                .andExpect(jsonPath("$.results[1].reason")
                        .value("This application is no longer at the Applied stage. It is at Screening."));
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{}",
            "{\"items\":[]}",
            "{\"items\":[{\"applicationId\":31}]}",
            "{\"items\":[{\"fromStage\":\"APPLIED\"}]}",
            "{\"items\":[{\"applicationId\":31,\"fromStage\":\"APPLIED\"},"
                    + "{\"applicationId\":31,\"fromStage\":\"APPLIED\"}]}"})
    void advancingSeveralWithAnEmptyListAMissingStageOrIdOrADuplicateIsA400AndMovesNothing(String body)
            throws Exception {
        mockMvc.perform(post("/api/recruiter/applications/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());

        verify(batchAdvance, never()).advance(any(), any());
    }

    @Test
    void advancingMoreThanFiftyAtOnceIsA400AndMovesNothing() throws Exception {
        String items = IntStream.rangeClosed(1, 51)
                .mapToObj(id -> "{\"applicationId\":" + id + ",\"fromStage\":\"APPLIED\"}")
                .collect(Collectors.joining(","));

        mockMvc.perform(post("/api/recruiter/applications/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"items\":[" + items + "]}"))
                .andExpect(status().isBadRequest());

        verify(batchAdvance, never()).advance(any(), any());
    }

    @Test
    void advancingExactlyFiftyAtOnceIsAccepted() throws Exception {
        String items = IntStream.rangeClosed(1, 50)
                .mapToObj(id -> "{\"applicationId\":" + id + ",\"fromStage\":\"APPLIED\"}")
                .collect(Collectors.joining(","));

        mockMvc.perform(post("/api/recruiter/applications/advance").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"items\":[" + items + "]}"))
                .andExpect(status().isOk());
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

    private static final LocalDateTime WHEN = LocalDateTime.of(2026, 12, 3, 10, 0);

    @Test
    void recordingAnInterviewIsA200WithTheRoundAndItsInterviewers() throws Exception {
        Interview round = new Interview(null, 1, WHEN, "Video call", "meet.example.com/jl", "Sam Ortiz");
        ReflectionTestUtils.setField(round, "interviewId", 5L);
        when(service.recordInterview(RECRUITER, 31L,
                new InterviewDetails(WHEN, "Video call", "meet.example.com/jl", "Sam Ortiz")))
                .thenReturn(reviewWith(ApplicationStatus.INTERVIEW, round));

        mockMvc.perform(post("/api/recruiter/applications/31/interviews").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scheduledTime\":\"2026-12-03T10:00:00\",\"format\":\"Video call\","
                                + "\"location\":\"meet.example.com/jl\",\"interviewers\":\"Sam Ortiz\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.interviews[0].interviewId").value(5))
                .andExpect(jsonPath("$.interviews[0].roundNumber").value(1))
                .andExpect(jsonPath("$.interviews[0].scheduledTime").value("2026-12-03T10:00:00"))
                .andExpect(jsonPath("$.interviews[0].format").value("Video call"))
                .andExpect(jsonPath("$.interviews[0].location").value("meet.example.com/jl"))
                .andExpect(jsonPath("$.interviews[0].interviewers").value("Sam Ortiz"))
                .andExpect(jsonPath("$.interviews[0].outcome").doesNotExist());
    }

    private static final String NEW_ROUND = "{\"scheduledTime\":\"2026-12-03T10:00:00\",\"format\":\"Video call\","
            + "\"location\":\"meet.example.com/jl\"}";

    @Test
    void aRefusedInterviewIsA409WithTheCurrentStageAndTheExplanation() throws Exception {
        when(service.recordInterview(any(), any(), any(InterviewDetails.class))).thenThrow(
                new ApplicationActionRefusedException(ApplicationStatus.SCREENING, "It is at Screening."));

        mockMvc.perform(post("/api/recruiter/applications/31/interviews").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content(NEW_ROUND))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("SCREENING"))
                .andExpect(jsonPath("$.message").value("It is at Screening."));
    }

    @Test
    void anInterviewWithAMissingOrTooLongFieldIsA400() throws Exception {
        when(service.recordInterview(any(), any(), any(InterviewDetails.class)))
                .thenThrow(new InterviewDetailsInvalidException("Give the format of the interview."));

        mockMvc.perform(post("/api/recruiter/applications/31/interviews").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("Give the format of the interview."));
    }

    @Test
    void recordingAnInterviewOfAnApplicationNotFoundIsA404() throws Exception {
        when(service.recordInterview(any(), any(), any(InterviewDetails.class)))
                .thenThrow(new ApplicationNotFoundException(99L));

        mockMvc.perform(post("/api/recruiter/applications/99/interviews").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content(NEW_ROUND))
                .andExpect(status().isNotFound());
    }

    @Test
    void recordingAnOutcomeIsA200WithTheOutcomeAndTheNotes() throws Exception {
        Interview round = new Interview(null, 1, WHEN, "Video call", "meet.example.com/jl", "Sam Ortiz");
        ReflectionTestUtils.setField(round, "interviewId", 5L);
        round.setOutcome(InterviewOutcome.PASSED);
        round.setNotes("Strong SQL test.");
        when(service.recordInterview(RECRUITER, 31L, 5L, InterviewOutcome.PASSED, "Strong SQL test."))
                .thenReturn(reviewWith(ApplicationStatus.INTERVIEW, round));

        mockMvc.perform(put("/api/recruiter/applications/31/interviews/5/outcome").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"outcome\":\"PASSED\",\"notes\":\"Strong SQL test.\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.interviews[0].outcome").value("PASSED"))
                .andExpect(jsonPath("$.interviews[0].notes").value("Strong SQL test."));
    }

    @Test
    void aRefusedOutcomeIsA409AndAnUnknownInterviewIsA404() throws Exception {
        when(service.recordInterview(any(), any(), eq(5L), any(), any())).thenThrow(
                new ApplicationActionRefusedException(ApplicationStatus.INTERVIEW, "It is recorded."));
        when(service.recordInterview(any(), any(), eq(6L), any(), any()))
                .thenThrow(new InterviewNotFoundException(6L));

        mockMvc.perform(put("/api/recruiter/applications/31/interviews/5/outcome").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"outcome\":\"PASSED\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("INTERVIEW"));
        mockMvc.perform(put("/api/recruiter/applications/31/interviews/6/outcome").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"outcome\":\"PASSED\"}"))
                .andExpect(status().isNotFound());
    }

    @Test
    void anOutcomeThatIsNotOneOfTheThreeIsA400() throws Exception {
        mockMvc.perform(put("/api/recruiter/applications/31/interviews/5/outcome").principal(() -> RECRUITER)
                        .contentType(MediaType.APPLICATION_JSON).content("{\"outcome\":\"MAYBE\"}"))
                .andExpect(status().isBadRequest());

        verify(service, never()).recordInterview(any(), any(), any(), any(), any());
    }

    private static ApplicationReview reviewWith(ApplicationStatus stage, Interview... rounds) {
        Applicant jordan = new Applicant();
        jordan.setFirstName("Jordan");
        jordan.setLastName("Lee");
        return new ApplicationReview(31L, 7L, "Data Analyst", "Jordan Lee", stage, jordan,
                new ResumeSnapshot("cv.pdf", "application/pdf", 1L),
                List.of(new StatusHistoryEntry(ApplicationStatus.APPLIED, LocalDate.of(2026, 10, 9))),
                List.of(rounds));
    }
}
