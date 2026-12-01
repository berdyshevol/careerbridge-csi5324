package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.model.OfferLetter;
import baylor.csi5324.careerbridge.service.ApplicationNotFoundException;
import baylor.csi5324.careerbridge.service.OfferLetterService;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.nio.charset.StandardCharsets;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class RecruiterOfferLetterControllerTest {

    private static final String RECRUITER = "riley.chen@example.com";
    private static final String URL = "/api/recruiter/applications/31/offer/letter";

    private final OfferLetterService service = mock(OfferLetterService.class);
    private final MockMvc mockMvc = MockMvcBuilders.standaloneSetup(new RecruiterOfferLetterController(service))
            .setControllerAdvice(new ServiceExceptionHandlers()).build();

    @Test
    void theOfferLetterIsServedAsAPdfAttachment() throws Exception {
        byte[] pdf = "%PDF-1.4\nan offer letter".getBytes(StandardCharsets.ISO_8859_1);
        when(service.forRecruiter(RECRUITER, 31L)).thenReturn(new OfferLetter(null, "offer.pdf", pdf));

        mockMvc.perform(get(URL).principal(() -> RECRUITER))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(header().string("Content-Disposition", "attachment; filename=\"offer.pdf\""))
                .andExpect(content().bytes(pdf));
    }

    @Test
    void anApplicationThatIsNotTheirsOrHasNoLetterIsNotFound() throws Exception {
        when(service.forRecruiter(RECRUITER, 31L)).thenThrow(new ApplicationNotFoundException(31L));

        mockMvc.perform(get(URL).principal(() -> RECRUITER)).andExpect(status().isNotFound());
    }
}
