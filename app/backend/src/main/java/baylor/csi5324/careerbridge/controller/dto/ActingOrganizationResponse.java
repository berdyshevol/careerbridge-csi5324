package baylor.csi5324.careerbridge.controller.dto;

import java.util.List;

// FR-UC14.11: the organization the recruiter acts for now (null without an Active membership) and the ones they can switch to
public record ActingOrganizationResponse(OrganizationResponse acting, List<OrganizationResponse> organizations) {
}
