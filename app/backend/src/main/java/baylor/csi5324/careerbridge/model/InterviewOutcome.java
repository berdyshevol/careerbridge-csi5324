package baylor.csi5324.careerbridge.model;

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
