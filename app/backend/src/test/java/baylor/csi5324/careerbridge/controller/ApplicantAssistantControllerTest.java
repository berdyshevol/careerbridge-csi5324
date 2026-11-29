package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.service.ApplicantAssistantService;
import baylor.csi5324.careerbridge.service.AssistantRefusedException;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.List;

import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class ApplicantAssistantControllerTest {

    private final ApplicantAssistantService assistantService = mock(ApplicantAssistantService.class);
    private final MockMvc mockMvc = MockMvcBuilders.standaloneSetup(
            new ApplicantAssistantController(assistantService)).build();

    @Test
    void returnsAssistantReplyModeAndLinks() throws Exception {
        when(assistantService.chat(eq("jordan.lee@example.com"), eq("Summarize my applications"), anyList()))
                .thenReturn(new ApplicantAssistantService.AssistantReply(
                        "You have 3 of 5 active slots used.",
                        "gemini",
                        List.of(new ApplicantAssistantService.AssistantLink("View applications", "/applications"))));

        mockMvc.perform(post("/api/applicant/assistant/chat")
                        .principal(() -> "jordan.lee@example.com")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Summarize my applications\",\"history\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reply").value("You have 3 of 5 active slots used."))
                .andExpect(jsonPath("$.mode").value("gemini"))
                .andExpect(jsonPath("$.links[0].href").value("/applications"));
    }

    @Test
    void returnsBadRequestWhenMessageIsBlank() throws Exception {
        when(assistantService.chat(eq("jordan.lee@example.com"), eq("   "), anyList()))
                .thenThrow(new AssistantRefusedException("Enter a question for the assistant."));

        mockMvc.perform(post("/api/applicant/assistant/chat")
                        .principal(() -> "jordan.lee@example.com")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"   \"}"))
                .andExpect(status().isBadRequest());
    }
}

