package baylor.csi5324.careerbridge.service;

import java.time.LocalDate;
import java.util.List;

// UC-15 steps 1-3: what the offer form shows. Holds no entity, so it can be written after the session ends.
public record OfferStart(Long applicationId, Mode mode, String jobTitle, String organizationName,
                         int openings, long acceptedOffers,
                         long outstandingOffers, List<Warning> warnings, CurrentTerms currentTerms,
                         LocalDate defaultResponseDeadline) {

    // EXTEND: a new offer (step 4); REVISE: the unanswered offer is changed (extension 1b)
    public enum Mode {
        EXTEND, REVISE
    }

    // 2a: no interview round passed; 2b: this offer would take the last opening
    public enum Warning {
        NO_PASSED_INTERVIEW, POSTING_WOULD_FILL
    }

    // The compensation is the text kept in Offer.salary, for example "95000 USD / year"
    public record CurrentTerms(LocalDate startDate, String compensation, String otherTerms,
                               LocalDate responseDeadline, int revision, CurrentLetter letter) {
    }

    // The letter the offer holds now, null when it has none; the file itself is fetched from the letter endpoint
    public record CurrentLetter(String fileName, long fileSize) {
    }
}
