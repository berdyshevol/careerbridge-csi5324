package baylor.csi5324.careerbridge.controller;

import baylor.csi5324.careerbridge.controller.dto.ActingOrganizationRequest;
import baylor.csi5324.careerbridge.controller.dto.ActingOrganizationResponse;
import baylor.csi5324.careerbridge.controller.dto.OrganizationResponse;
import baylor.csi5324.careerbridge.service.RecruiterOrganization;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

// FR-UC14.11: the organization switcher in the recruiter header (/api/recruiter/** in SecurityConfig)
@RestController
@RequestMapping("/api/recruiter/acting-organization")
public class RecruiterActingOrganizationController {

    private final RecruiterOrganization recruiterOrganization;

    public RecruiterActingOrganizationController(RecruiterOrganization recruiterOrganization) {
        this.recruiterOrganization = recruiterOrganization;
    }

    @GetMapping
    public ActingOrganizationResponse viewActingOrganization(Authentication recruiter) {
        return response(recruiter.getName());
    }

    @PutMapping
    public ActingOrganizationResponse switchOrganization(@RequestBody ActingOrganizationRequest request,
                                                         Authentication recruiter) {
        recruiterOrganization.switchTo(recruiter.getName(), request.organizationId());
        return response(recruiter.getName());
    }

    private ActingOrganizationResponse response(String recruiterEmail) {
        return new ActingOrganizationResponse(
                recruiterOrganization.activeOrganizationOf(recruiterEmail).map(OrganizationResponse::from).orElse(null),
                recruiterOrganization.activeOrganizationsOf(recruiterEmail).stream().map(OrganizationResponse::from).toList());
    }
}
