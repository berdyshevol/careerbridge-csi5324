package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.model.ApplicationStatus;
import baylor.csi5324.careerbridge.service.BatchAdvance;
import com.fasterxml.jackson.annotation.JsonInclude;

import java.util.List;

public record AdvanceApplicationsResponse(List<Result> results) {

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Result(Long applicationId, boolean moved, ApplicationStatus stage, String reason) {
    }

    public static AdvanceApplicationsResponse from(List<BatchAdvance.Result> results) {
        return new AdvanceApplicationsResponse(results.stream()
                .map(result -> new Result(result.applicationId(), result.moved(), result.stage(), result.reason()))
                .toList());
    }
}
