package baylor.csi5324.careerbridge.controller.dto;

import baylor.csi5324.careerbridge.service.OfferTerms;

import java.math.BigDecimal;
import java.time.LocalDate;

// The body of the extension and of the revision; only the revision reads expectedRevision. A missing field
// stays null so that the service, not the JSON binding, words the refusal (extension 5a).
public record OfferTermsRequest(LocalDate startDate, Compensation compensation, String otherTerms,
                                LocalDate responseDeadline, Integer expectedRevision) {

    public record Compensation(BigDecimal amount, String currency, OfferTerms.Period period) {
    }

    public OfferTerms terms() {
        return new OfferTerms(startDate, compensation == null ? null
                : new OfferTerms.Compensation(compensation.amount(), compensation.currency(), compensation.period()),
                otherTerms, responseDeadline);
    }
}
