package baylor.csi5324.careerbridge.model;

// CO-14.4: what a recruiter records once an interview has taken place; never shown to the applicant (A12)
public enum InterviewOutcome {
    PASSED("Passed"),
    NOT_PASSED("Not passed"),
    NO_SHOW("No-show");

    private final String label;

    InterviewOutcome(String label) {
        this.label = label;
    }

    public String getLabel() {
        return label;
    }
}
