package baylor.csi5324.careerbridge.service;

// ADR-0016: dedicated refusal exception for invalid applicant assistant requests (spec/design.md §6)
public class AssistantRefusedException extends RuntimeException {

    public AssistantRefusedException(String message) {
        super(message);
    }
}
