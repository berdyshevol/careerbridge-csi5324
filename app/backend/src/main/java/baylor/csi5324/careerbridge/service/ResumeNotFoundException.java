package baylor.csi5324.careerbridge.service;

public class ResumeNotFoundException extends RuntimeException {

    public ResumeNotFoundException() {
        super("No resume file is on file.");
    }
}
