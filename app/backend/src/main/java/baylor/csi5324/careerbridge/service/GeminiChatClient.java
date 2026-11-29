package baylor.csi5324.careerbridge.service;

import java.util.List;
import java.util.Optional;

// ADR-0016: abstraction over the Gemini API so tests and no-key environments run without external network calls
public interface GeminiChatClient {

    record Turn(String role, String content) {
    }

    boolean isConfigured();

    Optional<String> generateReply(String systemInstruction, List<Turn> history, String userMessage);
}

