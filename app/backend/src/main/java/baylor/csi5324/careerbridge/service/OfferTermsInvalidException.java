package baylor.csi5324.careerbridge.service;

// UC-15 extension 5a: a field is missing or invalid
public class OfferTermsInvalidException extends RuntimeException {

    public OfferTermsInvalidException(String message) {
        super(message);
    }
}
