package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.ApplicationStatus;

public record RejectApplicationRequest(ApplicationStatus fromStage, String reason, String comment) {
}
