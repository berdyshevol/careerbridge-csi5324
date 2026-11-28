package baylor.csi5324.careerbridge.service;

public class StageNoteTooLongException extends RuntimeException {

    public StageNoteTooLongException(int limit) {
        this("note", limit);
    }

    public StageNoteTooLongException(String what, int limit) {
        super("The " + what + " is longer than " + limit + " characters.");
    }
}
