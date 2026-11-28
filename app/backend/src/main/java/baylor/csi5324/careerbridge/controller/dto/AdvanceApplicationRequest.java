package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.ApplicationStatus;

// fromStage is the stage the recruiter saw, so a screen that has gone stale cannot move the application twice
public record AdvanceApplicationRequest(ApplicationStatus fromStage, String note) {
}
