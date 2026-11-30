package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.ApplicationStatus;

import java.util.List;

// CO-14.2 for several applications (FR-UC14.8): each item names the stage the recruiter saw, as the single advance does
public record AdvanceApplicationsRequest(List<Item> items) {

    public record Item(Long applicationId, ApplicationStatus fromStage) {
    }
}
