package baylor.csi5324.careerbridge.service;

public class InterviewNotFoundException extends RuntimeException {

    public InterviewNotFoundException(Long interviewId) {
        super("Interview " + interviewId + " was not found.");
    }
}
