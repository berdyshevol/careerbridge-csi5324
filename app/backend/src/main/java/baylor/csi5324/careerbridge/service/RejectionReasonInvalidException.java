package baylor.csi5324.careerbridge.service;

public class RejectionReasonInvalidException extends RuntimeException {

    public RejectionReasonInvalidException() {
        super("Choose one of the listed reasons for the rejection.");
    }
}
