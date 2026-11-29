package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.service.ApplicantAssistantService;

import java.util.List;

public record AssistantChatResponse(String reply, String mode, List<AssistantLinkDto> links) {

    public record AssistantLinkDto(String label, String href) {
    }

    public static AssistantChatResponse from(ApplicantAssistantService.AssistantReply reply) {
        return new AssistantChatResponse(
                reply.reply(),
                reply.mode(),
                reply.links().stream()
                        .map(link -> new AssistantLinkDto(link.label(), link.href()))
                        .toList());
    }
}

