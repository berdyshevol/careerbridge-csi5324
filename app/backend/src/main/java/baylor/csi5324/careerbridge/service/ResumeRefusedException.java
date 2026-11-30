package baylor.csi5324.careerbridge.service;

// UC-03 extension 6a; the message is for the applicant
public class ResumeRefusedException extends RuntimeException {

    public ResumeRefusedException(String reason) {
        super(reason);
    }
}
