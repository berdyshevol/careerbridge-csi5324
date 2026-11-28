package baylor.csi5324.careerbridge.service;

public class StageNoteTooLongException extends RuntimeException {

    public StageNoteTooLongException(int limit) {
        super("The note is longer than " + limit + " characters.");
    }
}
