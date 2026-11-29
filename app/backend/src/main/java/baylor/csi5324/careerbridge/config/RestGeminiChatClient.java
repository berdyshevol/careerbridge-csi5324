package baylor.csi5324.careerbridge.config;

import baylor.csi5324.careerbridge.service.GeminiChatClient;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

// ADR-0016: HTTP adapter for Gemini generateContent; lives in config so services stay free of HTTP dependencies
@Component
public class RestGeminiChatClient implements GeminiChatClient {

    private static final Logger log = LoggerFactory.getLogger(RestGeminiChatClient.class);
    private static final String BASE_URL = "https://generativelanguage.googleapis.com";

    private final RestClient restClient;
    private final String apiKey;
    private final String model;

    public RestGeminiChatClient(
            @Value("${careerbridge.assistant.gemini-api-key:}") String apiKey,
            @Value("${careerbridge.assistant.gemini-model:gemini-2.5-flash}") String model) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(Duration.ofSeconds(5));
        requestFactory.setReadTimeout(Duration.ofSeconds(15));
        this.restClient = RestClient.builder()
                .baseUrl(BASE_URL)
                .requestFactory(requestFactory)
                .build();
        this.apiKey = apiKey == null ? "" : apiKey.trim();
        this.model = model == null || model.isBlank() ? "gemini-2.5-flash" : model.trim();
    }

    @Override
    public boolean isConfigured() {
        return !apiKey.isEmpty();
    }

    @Override
    public Optional<String> generateReply(String systemInstruction, List<Turn> history, String userMessage) {
        if (!isConfigured()) {
            return Optional.empty();
        }
        List<Content> contents = new ArrayList<>();
        for (Turn turn : history) {
            String geminiRole = "assistant".equals(turn.role()) ? "model" : "user";
            contents.add(new Content(geminiRole, List.of(new Part(turn.content()))));
        }
        contents.add(new Content("user", List.of(new Part(userMessage))));

        GenerateRequest payload = new GenerateRequest(
                new SystemInstruction(List.of(new Part(systemInstruction))),
                contents,
                new GenerationConfig(0.4, 450));

        try {
            GenerateResponse response = restClient.post()
                    .uri("/v1beta/models/{model}:generateContent", model)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-goog-api-key", apiKey)
                    .body(payload)
                    .retrieve()
                    .body(GenerateResponse.class);
            if (response == null || response.candidates() == null || response.candidates().isEmpty()) {
                return Optional.empty();
            }
            Candidate first = response.candidates().get(0);
            if (first.content() == null || first.content().parts() == null || first.content().parts().isEmpty()) {
                return Optional.empty();
            }
            String text = first.content().parts().get(0).text();
            return text == null || text.isBlank() ? Optional.empty() : Optional.of(text.trim());
        } catch (RestClientException ex) {
            log.warn("Gemini API call failed; falling back to built-in applicant assistant: {}", ex.getMessage());
            return Optional.empty();
        }
    }

    record Part(String text) {
    }

    record SystemInstruction(List<Part> parts) {
    }

    record Content(String role, List<Part> parts) {
    }

    record GenerationConfig(double temperature, int maxOutputTokens) {
    }

    record GenerateRequest(SystemInstruction systemInstruction, List<Content> contents,
                           GenerationConfig generationConfig) {
    }

    record Candidate(Content content) {
    }

    record GenerateResponse(List<Candidate> candidates) {
    }
}

