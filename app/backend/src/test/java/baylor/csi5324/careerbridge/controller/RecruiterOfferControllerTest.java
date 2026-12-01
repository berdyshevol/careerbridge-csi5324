package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.model.Applicant;
import baylor.csi5324.careerbridge.model.Application;
import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.model.JobPosting;
import baylor.csi5324.careerbridge.model.Offer;
import baylor.csi5324.careerbridge.model.ResumeSnapshot;
import baylor.csi5324.careerbridge.model.StatusHistoryEntry;
import baylor.csi5324.careerbridge.service.ApplicationActionRefusedException;
import baylor.csi5324.careerbridge.service.ApplicationNotFoundException;
import baylor.csi5324.careerbridge.service.ApplicationReview;
import baylor.csi5324.careerbridge.service.LetterChange;
import baylor.csi5324.careerbridge.service.OfferStart;
import baylor.csi5324.careerbridge.service.OfferTerms;
import baylor.csi5324.careerbridge.service.OfferTermsInvalidException;
import baylor.csi5324.careerbridge.service.OfferedApplication;
import baylor.csi5324.careerbridge.service.RecruiterOfferService;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertArrayEquals;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RecruiterOfferControllerTest {

    private static final String RECRUITER = "riley.chen@example.com";
    private static final String URL = "/api/recruiter/applications/31/offer";
    private static final String BODY = "{\"startDate\":\"2027-01-11\",\"compensation\":{\"amount\":95000,"
            + "\"currency\":\"USD\",\"period\":\"YEARLY\"},\"otherTerms\":\"Remote\",\"responseDeadline\":\"2026-12-06\"}";

    private static final String REVISION = BODY.replaceFirst("}$", ",\"expectedRevision\":1}");

    private final RecruiterOfferService service = mock(RecruiterOfferService.class);
    private final MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new RecruiterOfferController(service))
            .setControllerAdvice(new ServiceExceptionHandlers()).build();

    @Test
    void theStartOfAnExtensionShowsTheWarningsAndNoCurrentTerms() throws Exception {
        when(service.startOffer(RECRUITER, 31L)).thenReturn(new OfferStart(31L, OfferStart.Mode.EXTEND,
                "Backend Engineer", "Brazos Analytics", 2, 1, 1,
                List.of(OfferStart.Warning.NO_PASSED_INTERVIEW, OfferStart.Warning.POSTING_WOULD_FILL), null,
                LocalDate.of(2026, 12, 6)));

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applicationId").value(31))
                .andExpect(jsonPath("$.mode").value("EXTEND"))
                .andExpect(jsonPath("$.jobTitle").value("Backend Engineer"))
                .andExpect(jsonPath("$.organizationName").value("Brazos Analytics"))
                .andExpect(jsonPath("$.openings").value(2))
                .andExpect(jsonPath("$.acceptedOffers").value(1))
                .andExpect(jsonPath("$.outstandingOffers").value(1))
                .andExpect(jsonPath("$.warnings[0]").value("NO_PASSED_INTERVIEW"))
                .andExpect(jsonPath("$.warnings[1]").value("POSTING_WOULD_FILL"))
                .andExpect(jsonPath("$.currentTerms").value((Object) null))
                .andExpect(jsonPath("$.defaultResponseDeadline").value("2026-12-06"));
    }

    @Test
    void theStartOfARevisionCarriesTheCurrentTermsWithTheCompensationAsText() throws Exception {
        when(service.startOffer(RECRUITER, 31L)).thenReturn(new OfferStart(31L, OfferStart.Mode.REVISE,
                "Backend Engineer", "Brazos Analytics", 2, 0, 1, List.of(),
                new OfferStart.CurrentTerms(LocalDate.of(2027, 1, 11),
                "95000 USD / year", "Remote", LocalDate.of(2026, 12, 6), 2,
                new OfferStart.CurrentLetter("Offer.pdf", 2048)), LocalDate.of(2026, 12, 6)));

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("REVISE"))
                .andExpect(jsonPath("$.currentTerms.compensation.amount").value(95000))
                .andExpect(jsonPath("$.currentTerms.compensation.currency").value("USD"))
                .andExpect(jsonPath("$.currentTerms.compensation.period").value("YEARLY"))
                .andExpect(jsonPath("$.currentTerms.compensationText").value("95000 USD / year"))
                .andExpect(jsonPath("$.currentTerms.startDate").value("2027-01-11"))
                .andExpect(jsonPath("$.currentTerms.otherTerms").value("Remote"))
                .andExpect(jsonPath("$.currentTerms.responseDeadline").value("2026-12-06"))
                .andExpect(jsonPath("$.currentTerms.revision").value(2))
                .andExpect(jsonPath("$.currentTerms.letter.fileName").value("Offer.pdf"))
                .andExpect(jsonPath("$.currentTerms.letter.fileSize").value(2048));
    }

    @Test
    void aStoredCompensationInAnotherFormHasNoObjectButKeepsItsText() throws Exception {
        when(service.startOffer(RECRUITER, 31L)).thenReturn(new OfferStart(31L, OfferStart.Mode.REVISE, "T", "Org", 1, 0, 1,
                List.of(), new OfferStart.CurrentTerms(LocalDate.of(2027, 1, 11), "$65,000 USD per year", null,
                LocalDate.of(2026, 12, 6), 1, null), LocalDate.of(2026, 12, 6)));

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(jsonPath("$.currentTerms.letter").value((Object) null))
                .andExpect(jsonPath("$.currentTerms.compensation").value((Object) null))
                .andExpect(jsonPath("$.currentTerms.compensationText").value("$65,000 USD per year"));
    }

    @Test
    void startingAnOfferOutsideTheInterviewStageIsA409AndOfAnotherOrganizationA404() throws Exception {
        when(service.startOffer(RECRUITER, 31L)).thenThrow(
                new ApplicationActionRefusedException(ApplicationStatus.SCREENING, "Not at Interview."));
        when(service.startOffer(RECRUITER, 99L)).thenThrow(new ApplicationNotFoundException(99L));

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("SCREENING"))
                .andExpect(jsonPath("$.message").value("Not at Interview."));
        mockMvc.perform(get("/api/recruiter/applications/99/offer").principal(() -> RECRUITER))
                .andExpect(status().isNotFound());
    }

    @Test
    void extendingAnOfferIsA200WithTheReviewAndTheWrittenTerms() throws Exception {
        when(service.extendOffer(any(), any(), any())).thenReturn(offered(1));

        mockMvc.perform(post(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.application.applicationId").value(31))
                .andExpect(jsonPath("$.application.stage").value("OFFER"))
                .andExpect(jsonPath("$.application.history[1].stage").value("OFFER"))
                .andExpect(jsonPath("$.offer.status").value("PENDING"))
                .andExpect(jsonPath("$.offer.dateExtended").value("2026-11-29"))
                .andExpect(jsonPath("$.offer.terms.compensation.period").value("YEARLY"))
                .andExpect(jsonPath("$.offer.terms.compensationText").value("95000 USD / year"))
                .andExpect(jsonPath("$.offer.terms.startDate").value("2027-01-11"))
                .andExpect(jsonPath("$.offer.terms.otherTerms").value("Remote"))
                .andExpect(jsonPath("$.offer.terms.responseDeadline").value("2026-12-06"))
                .andExpect(jsonPath("$.offer.terms.revision").value(1));

        ArgumentCaptor<OfferTerms> terms = ArgumentCaptor.forClass(OfferTerms.class);
        verify(service).extendOffer(any(), any(), terms.capture());
        assertEquals(new OfferTerms(LocalDate.of(2027, 1, 11), new OfferTerms.Compensation(
                new BigDecimal("95000"), "USD", OfferTerms.Period.YEARLY), "Remote", LocalDate.of(2026, 12, 6)),
                terms.getValue());
    }

    @Test
    void invalidTermsAreA400WithThePlainTextMessage() throws Exception {
        when(service.extendOffer(any(), any(), any()))
                .thenThrow(new OfferTermsInvalidException("The response deadline must be a future date."));

        mockMvc.perform(post(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("The response deadline must be a future date."));
    }

    @Test
    void aPeriodOutsideTheThreeIsA400AndReachesNoService() throws Exception {
        mockMvc.perform(post(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replace("YEARLY", "WEEKLY")))
                .andExpect(status().isBadRequest());
    }

    @Test
    void extendingForAnotherOrganizationIsA404AndAStaleStageA409() throws Exception {
        when(service.extendOffer(any(), any(), any())).thenThrow(new ApplicationNotFoundException(31L))
                .thenThrow(new ApplicationActionRefusedException(ApplicationStatus.REJECTED, "Stage moved on."));

        mockMvc.perform(post(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isNotFound());
        mockMvc.perform(post(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("REJECTED"))
                .andExpect(jsonPath("$.message").value("Stage moved on."));
    }

    @Test
    void revisingAnOfferPassesTheExpectedRevisionAndAnswersWithTheNewRevision() throws Exception {
        when(service.reviseOffer(any(), any(), any(), any())).thenReturn(offered(2));

        mockMvc.perform(put(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replaceFirst("}$", ",\"expectedRevision\":1}")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.offer.terms.revision").value(2));

        verify(service).reviseOffer(RECRUITER, 31L, new OfferTerms(LocalDate.of(2027, 1, 11),
                new OfferTerms.Compensation(new BigDecimal("95000"), "USD", OfferTerms.Period.YEARLY), "Remote",
                LocalDate.of(2026, 12, 6)), 1);
    }

    @Test
    void aStaleRevisionIsA409AndInvalidTermsA400() throws Exception {
        when(service.reviseOffer(any(), any(), any(), any()))
                .thenThrow(new ApplicationActionRefusedException(ApplicationStatus.OFFER, "Offer was revised."))
                .thenThrow(new OfferTermsInvalidException("Give the start date."))
                .thenThrow(new ApplicationNotFoundException(31L));
        String body = BODY.replaceFirst("}$", ",\"expectedRevision\":1}");

        mockMvc.perform(put(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.currentStage").value("OFFER"))
                .andExpect(jsonPath("$.message").value("Offer was revised."));
        mockMvc.perform(put(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("Give the start date."));
        mockMvc.perform(put(URL).principal(() -> RECRUITER).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNotFound());
    }

    // ---- the multipart variant: the terms as JSON and the letter as a file

    @Test
    void extendingWithALetterHandsTheFileToTheService() throws Exception {
        when(service.extendOffer(any(), any(), any(), any())).thenReturn(offered(1));
        byte[] pdf = "%PDF-1.4\nan offer letter".getBytes(StandardCharsets.ISO_8859_1);

        mockMvc.perform(multipart(URL).file(terms(BODY))
                        .file(new MockMultipartFile("letter", "offer.pdf", "application/pdf", pdf))
                        .principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.offer.terms.revision").value(1));

        ArgumentCaptor<LetterChange> letter = ArgumentCaptor.forClass(LetterChange.class);
        verify(service).extendOffer(any(), any(), any(), letter.capture());
        assertEquals(LetterChange.Action.ATTACH, letter.getValue().action());
        assertEquals("offer.pdf", letter.getValue().fileName());
        assertEquals("application/pdf", letter.getValue().contentType());
        assertArrayEquals(pdf, letter.getValue().content());
    }

    @Test
    void extendingWithoutALetterKeepsTheLetterAsItIs() throws Exception {
        when(service.extendOffer(any(), any(), any(), any())).thenReturn(offered(1));

        mockMvc.perform(multipart(URL).file(terms(BODY)).principal(() -> RECRUITER)).andExpect(status().isOk());

        ArgumentCaptor<LetterChange> letter = ArgumentCaptor.forClass(LetterChange.class);
        verify(service).extendOffer(any(), any(), any(), letter.capture());
        assertEquals(LetterChange.Action.KEEP, letter.getValue().action());
    }

    @Test
    void removingTheLetterOfAnExtensionIsA400WithThePlainTextMessageAndReachesNoService() throws Exception {
        mockMvc.perform(multipart(URL).file(terms(BODY)).param("removeLetter", "true").principal(() -> RECRUITER))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("There is no letter to remove from an offer that is being extended."));

        verifyNoInteractions(service);
    }

    @Test
    void revisingWithALetterHandsTheFileAndTheExpectedRevisionToTheService() throws Exception {
        when(service.reviseOffer(any(), any(), any(), any(), any())).thenReturn(offered(2));
        byte[] pdf = "%PDF-1.4\nthe revised letter".getBytes(StandardCharsets.ISO_8859_1);

        mockMvc.perform(multipart(HttpMethod.PUT, URL).file(terms(REVISION))
                        .file(new MockMultipartFile("letter", "revised.pdf", "application/pdf", pdf))
                        .principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.offer.terms.revision").value(2));

        ArgumentCaptor<LetterChange> letter = ArgumentCaptor.forClass(LetterChange.class);
        verify(service).reviseOffer(any(), any(), any(), eq(1), letter.capture());
        assertEquals(LetterChange.Action.ATTACH, letter.getValue().action());
        assertEquals("revised.pdf", letter.getValue().fileName());
        assertArrayEquals(pdf, letter.getValue().content());
    }

    @Test
    void revisingWithRemoveLetterAsksTheServiceToRemoveTheLetter() throws Exception {
        when(service.reviseOffer(any(), any(), any(), any(), any())).thenReturn(offered(2));

        mockMvc.perform(multipart(HttpMethod.PUT, URL).file(terms(REVISION)).param("removeLetter", "true")
                        .principal(() -> RECRUITER))
                .andExpect(status().isOk());

        ArgumentCaptor<LetterChange> letter = ArgumentCaptor.forClass(LetterChange.class);
        verify(service).reviseOffer(any(), any(), any(), eq(1), letter.capture());
        assertEquals(LetterChange.Action.REMOVE, letter.getValue().action());
    }

    @Test
    void revisingWithAnotherLetterAndRemoveLetterTogetherIsA400AndReachesNoService() throws Exception {
        mockMvc.perform(multipart(HttpMethod.PUT, URL).file(terms(REVISION))
                        .file(new MockMultipartFile("letter", "revised.pdf", "application/pdf", new byte[]{1}))
                        .param("removeLetter", "true").principal(() -> RECRUITER))
                .andExpect(status().isBadRequest())
                .andExpect(content().string("Attach a new letter or remove the current one, not both."));

        verifyNoInteractions(service);
    }

    @Test
    void revisingWithoutALetterKeepsTheLetterAsItIs() throws Exception {
        when(service.reviseOffer(any(), any(), any(), any(), any())).thenReturn(offered(2));

        mockMvc.perform(multipart(HttpMethod.PUT, URL).file(terms(REVISION)).principal(() -> RECRUITER))
                .andExpect(status().isOk());

        ArgumentCaptor<LetterChange> letter = ArgumentCaptor.forClass(LetterChange.class);
        verify(service).reviseOffer(any(), any(), any(), eq(1), letter.capture());
        assertEquals(LetterChange.Action.KEEP, letter.getValue().action());
    }

    private static MockMultipartFile terms(String json) {
        return new MockMultipartFile("terms", "", "application/json", json.getBytes(StandardCharsets.UTF_8));
    }

    private static OfferedApplication offered(int revision) {
        Applicant jordan = new Applicant();
        jordan.setFirstName("Jordan");
        jordan.setLastName("Lee");
        ApplicationReview review = new ApplicationReview(31L, 7L, "Backend Engineer", "Jordan Lee",
                ApplicationStatus.OFFER, jordan, new ResumeSnapshot("cv.pdf", "application/pdf", 1L),
                List.of(new StatusHistoryEntry(ApplicationStatus.APPLIED, LocalDate.of(2026, 10, 9)),
                        new StatusHistoryEntry(ApplicationStatus.OFFER, LocalDate.of(2026, 11, 29))), List.of());
        Offer offer = new Offer(new Application(jordan, new JobPosting(), new ResumeSnapshot("cv.pdf",
                "application/pdf", 1L), LocalDate.of(2026, 10, 9)), LocalDate.of(2026, 11, 29),
                LocalDate.of(2027, 1, 11), "95000 USD / year", "Remote", LocalDate.of(2026, 12, 6));
        offer.setRevision(revision);
        return new OfferedApplication(review, offer);
    }
}
