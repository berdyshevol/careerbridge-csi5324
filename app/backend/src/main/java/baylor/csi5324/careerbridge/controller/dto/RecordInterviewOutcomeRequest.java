package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.InterviewOutcome;

public record RecordInterviewOutcomeRequest(InterviewOutcome outcome, String notes) {
}
