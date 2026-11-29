package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.controller.dto.AssistantChatRequest;
import baylor.csi5324.careerbridge.controller.dto.AssistantChatResponse;
import baylor.csi5324.careerbridge.service.ApplicantAssistantService;
import baylor.csi5324.careerbridge.service.AssistantRefusedException;
import baylor.csi5324.careerbridge.service.GeminiChatClient;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.security.Principal;
import java.util.List;

// ADR-0016: read-only applicant help assistant powered by Gemini API with built-in CareerBridge fallback
@RestController
@RequestMapping("/api/applicant/assistant")
public class ApplicantAssistantController {

    private final ApplicantAssistantService assistantService;

    public ApplicantAssistantController(ApplicantAssistantService assistantService) {
        this.assistantService = assistantService;
    }

    @PostMapping("/chat")
    public ResponseEntity<?> chat(@RequestBody(required = false) AssistantChatRequest request,
                                  Principal applicant) {
        String message = request == null ? null : request.message();
        List<GeminiChatClient.Turn> history = request == null || request.history() == null
                ? List.of()
                : request.history().stream()
                        .map(t -> new GeminiChatClient.Turn(t.role(), t.content()))
                        .toList();
        try {
            return ResponseEntity.ok(AssistantChatResponse.from(
                    assistantService.chat(applicant.getName(), message, history)));
        } catch (AssistantRefusedException refused) {
            return ResponseEntity.badRequest()
                    .contentType(MediaType.TEXT_PLAIN)
                    .body(refused.getMessage());
        }
    }
}

