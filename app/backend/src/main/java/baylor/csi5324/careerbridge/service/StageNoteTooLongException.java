package baylor.csi5324.careerbridge.service;

public class StageNoteTooLongException extends RuntimeException {

    public StageNoteTooLongException(String what, int limit) {
        super("The " + what + " is longer than " + limit + " characters.");
    }
}
