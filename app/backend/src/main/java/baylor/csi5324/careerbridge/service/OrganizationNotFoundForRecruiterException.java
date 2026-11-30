package baylor.csi5324.careerbridge.service;

// BR-15: the same answer whether the organization does not exist or the recruiter is not an Active member
public class OrganizationNotFoundForRecruiterException extends RuntimeException {

    public OrganizationNotFoundForRecruiterException(Long organizationId) {
        super("No organization with the id " + organizationId + " was found for you.");
    }
}
