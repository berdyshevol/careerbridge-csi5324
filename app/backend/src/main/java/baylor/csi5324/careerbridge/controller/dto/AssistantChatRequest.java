package baylor.csi5324.careerbridge.controller.dto;

import java.util.List;

public record AssistantChatRequest(String message, List<AssistantTurnDto> history) {

    public record AssistantTurnDto(String role, String content) {
    }
}

