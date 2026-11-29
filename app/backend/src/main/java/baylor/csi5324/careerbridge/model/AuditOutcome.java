package baylor.csi5324.careerbridge.model;

public enum AuditOutcome {
    DONE,
    // FR-UC14.9: the posting or application is not one of the organization the recruiter acts for, or does not exist
    NOT_FOUND,
    // FR-UC14.10: the application is no longer at the stage the recruiter saw
    STALE_STAGE
}
