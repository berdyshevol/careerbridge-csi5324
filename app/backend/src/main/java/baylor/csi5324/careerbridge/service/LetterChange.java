package baylor.csi5324.careerbridge.service;

// What a recruiter does with the Offer Letter when extending or revising an offer (UC-15 step 3, FR-UC15.7)
public record LetterChange(Action action, String fileName, String contentType, byte[] content) {

    public enum Action {
        KEEP, ATTACH, REMOVE
    }

    public static LetterChange keep() {
        return new LetterChange(Action.KEEP, null, null, null);
    }

    public static LetterChange attach(String fileName, String contentType, byte[] content) {
        return new LetterChange(Action.ATTACH, fileName, contentType, content);
    }

    public static LetterChange remove() {
        return new LetterChange(Action.REMOVE, null, null, null);
    }
}
